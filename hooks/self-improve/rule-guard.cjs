#!/usr/bin/env node
// T3 — PreToolUse HARD gate.
// Loads rules/hard/*.json and blocks a tool call (exit 2 + stderr) when the call
// matches a rule's regex. exit 2 feeds the message back to Claude to self-correct.
// Fail-open: any hook error -> pass (never block on a bug in this guard).

const fs = require('fs');
const path = require('path');

const CLAUDE_DIR = path.resolve(__dirname, '..', '..');
const RULES_DIR = path.join(CLAUDE_DIR, 'rules', 'hard');
const SIGNALS_DIR = path.join(CLAUDE_DIR, 'signals');
const HITS = path.join(SIGNALS_DIR, 'rule-hits.jsonl');

function pass() { try { process.stdout.write('{}'); } catch (_) {} process.exit(0); }
function block(msg) { try { process.stderr.write(msg); } catch (_) {} process.exit(2); }

// Telemetry for the harvest-signals rule audit (dead / over-firing rules).
// A logging failure must never affect the block/pass decision.
function logHit(id, tool) {
  try {
    if (!fs.existsSync(SIGNALS_DIR)) fs.mkdirSync(SIGNALS_DIR, { recursive: true });
    fs.appendFileSync(HITS, JSON.stringify({ ts: new Date().toISOString(), rule: id, tool }) + '\n', 'utf8');
  } catch (_) {}
}

// `node rule-guard.cjs --selftest` — regex-only regression over each rule's "examples": {block:[], pass:[]}.
// Does not apply platforms/cwdRegex/unlessRegex; those stay manual. Exit 1 on any miss or false hit (2026-10-08).
if (process.argv.includes('--selftest')) {
  let bad = 0, n = 0;
  for (const f of fs.readdirSync(RULES_DIR).filter((x) => x.endsWith('.json'))) {
    const r = JSON.parse(fs.readFileSync(path.join(RULES_DIR, f), 'utf8'));
    const re = new RegExp(r.regex, r.flags || 'i');
    const ex = r.examples || {};
    for (const s of ex.block || []) { n++; if (!re.test(s)) { bad++; console.log('MISS     ', f, JSON.stringify(s)); } }
    for (const s of ex.pass || []) { n++; if (re.test(s)) { bad++; console.log('FALSE-HIT', f, JSON.stringify(s)); } }
    if (!ex.block && !ex.pass) console.log('NO-EXAMPLES', f);
  }
  console.log(`rule-guard selftest: ${n} examples, ${bad} bad`);
  process.exit(bad ? 1 : 0);
}

let buf = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', (c) => (buf += c));
process.stdin.on('end', () => {
  try {
    const ev = JSON.parse(buf || '{}');
    const tool = ev.tool_name || '';
    const input = ev.tool_input || {};
    if (!fs.existsSync(RULES_DIR)) return pass();

    const files = fs.readdirSync(RULES_DIR).filter((f) => f.endsWith('.json'));
    let asked = '';
    for (const f of files) {
      let rule;
      try { rule = JSON.parse(fs.readFileSync(path.join(RULES_DIR, f), 'utf8')); } catch (_) { continue; }
      if (!rule || !rule.regex || rule.enabled === false) continue;
      // optional "platforms": ["win32", ...] — rule applies only on those process.platform values (2026-09-25)
      if (Array.isArray(rule.platforms) && rule.platforms.length && !rule.platforms.includes(process.platform)) continue;

      const tools = rule.tools || [];
      if (tools.length && !tools.includes(tool)) continue;

      const field = rule.field || 'command';
      const val = String(input[field] != null ? input[field] : JSON.stringify(input));
      // Literal-only display commands cannot create dependency directories.
      if (rule.id === 'no-deps-install-in-onedrive' && /^\s*(?:echo|printf)\s/.test(val) && !/[;&|\n`$<>]/.test(val)) continue;

      let re;
      try { re = new RegExp(rule.regex, rule.flags || 'i'); } catch (_) { continue; }
      // optional "unlessRegex": command text that exempts the call (e.g. an explicit target outside OneDrive) (2026-09-30)
      if (rule.unlessRegex && new RegExp(rule.unlessRegex, rule.flags || 'i').test(val)) continue;
      // optional "cwdRegex": rule applies only when the call runs in a matching location.
      // A command with its own `cd` is judged by its text; otherwise by the hook payload's cwd (2026-09-30).
      // ponytail: `cd` detection is textual, pushd/subshell tricks slip through; fine for a guard that fails open.
      // Native Codex omits the command workdir. Only a literal absolute cd with
      // && establishes a destination; otherwise request an explicit path.
      const explicitCd = /^\s*cd\s+(?:--\s+)?(?:\/[^\s;&|`$<>]+|~\/[^\s;&|`$<>]+|"\/[^"`$\n]+"|'\/[^'\n]+')\s*&&/.test(val);
      const unknownCwd = rule.id === 'no-deps-install-in-onedrive' && ev._codex_cwd_unknown === true && !explicitCd;
      if (rule.cwdRegex && !unknownCwd) {
        const loc = /(^\s*|[;&|(]\s*)cd\s/.test(val) ? val : String(ev.cwd || '') + '\n' + val;
        if (!new RegExp(rule.cwdRegex, rule.flags || 'i').test(loc)) continue;
      }
      // A global install with a custom prefix can still write inside OneDrive.
      const globalPrefix = rule.id === 'no-deps-install-in-onedrive'
        && /\b(?:npm|pnpm|bun)\s+(?:i|install|ci|add)\b/.test(val)
        && /\s(?:-g|--global)\b/.test(val) && /--prefix(?:=|\s)/.test(val);
      if (re.test(val) || globalPrefix) {
        logHit(rule.id || f, tool);
        // optional "decision": "ask" — prompt the user instead of blocking; any blocking rule still wins (2026-10-12)
        if (rule.decision === 'ask') { asked = asked || `[ASK: ${rule.id || f}] ${rule.message || ''}`; continue; }
        return block(
          `[HARD RULE BLOCKED: ${rule.id || f}] ${unknownCwd ? 'Codex did not supply the command working directory. Use an explicit absolute cd outside OneDrive followed by &&, or an explicit permitted destination; the chat folder is not proof of the install location.' : rule.message || 'Tool call blocked by a user HARD rule.'}\n` +
          `Rule file: ${path.join(RULES_DIR, f)}`
        );
      }
    }
    if (asked) {
      process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'ask', permissionDecisionReason: asked } }));
      return process.exit(0);
    }
    pass();
  } catch (_) {
    pass(); // fail-open
  }
});
