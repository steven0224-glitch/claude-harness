#!/usr/bin/env python3
"""Minimal skill-trigger eval (replacement for skill-creator run_eval whose partial-message
detection returns 0 on Claude Code 2.1.280). Detection = a completed assistant message with a
Skill tool_use whose `skill` contains the command name, or a Read of the command file.
Usage: trigger_eval.py <eval.json> <skill-name> <description-file-or-'-'> <project-root> [workers] [model]
"""
import json, os, subprocess, sys, uuid, concurrent.futures as cf, time

eval_path, skill_name, desc_src, root = sys.argv[1:5]
workers = int(sys.argv[5]) if len(sys.argv) > 5 else 3
model = sys.argv[6] if len(sys.argv) > 6 else 'fable'
desc = sys.stdin.read() if desc_src == '-' else open(desc_src, encoding='utf-8').read()
cmds = os.path.join(root, '.claude', 'commands'); os.makedirs(cmds, exist_ok=True)
env = {k: v for k, v in os.environ.items() if k != 'CLAUDECODE'}
env.update({'FABLIZE_GATE_OFF': '1', 'DOCS_DRIFT_OFF': '1'})

def probe(q):
    name = f"{skill_name}-skill-{uuid.uuid4().hex[:8]}"
    f = os.path.join(cmds, name + '.md')
    open(f, 'w', encoding='utf-8').write('---\ndescription: |\n  ' + desc.strip().replace('\n', '\n  ') + f'\n---\n\n# {skill_name}\n\nThis skill handles: {desc.strip()}\n')
    t0 = time.time(); hit = False; cost = 0.0; err = ''
    try:
        p = subprocess.run(['claude', '-p', q, '--model', model, '--no-session-persistence', '--setting-sources', 'project',
                            '--output-format', 'stream-json', '--verbose', '--max-turns', '2'],
                           cwd=root, env=env, capture_output=True, text=True, timeout=240, stdin=subprocess.DEVNULL)
        for l in p.stdout.splitlines():
            try: e = json.loads(l)
            except Exception: continue
            if e.get('type') == 'assistant':
                for c in e.get('message', {}).get('content', []):
                    if c.get('type') == 'tool_use':
                        inp = c.get('input') or {}
                        if c.get('name') == 'Skill' and name in str(inp.get('skill', '')): hit = True
                        if c.get('name') == 'Read' and name in str(inp.get('file_path', '')): hit = True
            if e.get('type') == 'result':
                cost = e.get('total_cost_usd') or 0.0
                r = str(e.get('result') or '')
                if 'session limit' in r or e.get('is_error'): err = r[:80]
    except Exception as ex:
        err = str(ex)[:80]
    finally:
        try: os.remove(f)
        except Exception: pass
    return hit, cost, round(time.time() - t0, 1), err

items = json.load(open(eval_path, encoding='utf-8'))
with cf.ThreadPoolExecutor(workers) as ex:
    res = list(ex.map(lambda it: probe(it['query']), items))
rows = []; passed = 0; total_cost = 0
for it, (hit, cost, dt, err) in zip(items, res):
    ok = (hit == it['should_trigger']); passed += ok; total_cost += cost
    rows.append({'query': it['query'], 'should_trigger': it['should_trigger'], 'triggered': hit, 'passed': ok, 'usd': cost, 'sec': dt, 'err': err})
    print(('PASS' if ok else 'FAIL'), 'want', it['should_trigger'], 'got', hit, f'${cost:.2f}', f'{dt}s', err, '::', it['query'][:60], flush=True)
print(json.dumps({'skill': skill_name, 'model': model, 'total': len(items), 'passed': passed, 'usd': round(total_cost, 2)}, ensure_ascii=False))
json.dump(rows, open(os.path.join(root, f'{skill_name}-result.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
