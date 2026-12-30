#!/usr/bin/env node
// SessionEnd hook: append one JSON line per session (tokens per model + est. USD) to
// ~/.claude/logs/session-cost.jsonl. `--report [N]` prints last N sessions; `--selftest` self-checks.
// Fail-open: any error -> `{}` on stdout, exit 0.
// Transcript shape: assistant lines carry message.{id,model,usage}; one API message is streamed as several
// lines with the same message.id (usage repeated, output_tokens grows) -> keep the last per id.
// Subagents live in <transcript minus .jsonl>/subagents/agent-*.jsonl (isSidechain:true, own message ids).
const fs = require('fs');
const os = require('os');
const path = require('path');
const readline = require('readline');
const { readStdin, parseInput } = require('./_hooklib.cjs');

// USD per MTok. Source: refs/anthropic-docs/en/models/<id>/overview.md (2026-10-08; fable-5-2 + gen-5 rows 2026-11-20; opus/sonnet-5-6 rows 2026-12-22 from the bundled claude-api skill).
// Key order matters: priceOf takes the first key the model id starts with, so `claude-opus-5` must come after `claude-opus-5-5`.
// cr = cache read as fraction of input; 5m write = input x1.25, 1h write = input x2 (doc rates: e.g. Fable 12.5/20 vs 10).
// Haiku 5.5 is "from $0.10/$0.50" (prompts <=100k); larger prompts cost more, so its usd is a lower bound.
const PRICES = {
  'claude-fable-5-2': { in: 8, out: 40, cr: 0.025 },
  'claude-fable-5-1': { in: 10, out: 50, cr: 0.025 },
  'claude-opus-5-6': { in: 4, out: 20, cr: 0.05 },
  'claude-opus-5-5': { in: 4, out: 20, cr: 0.05 },
  'claude-sonnet-5-6': { in: 2, out: 10, cr: 0.05 },
  'claude-sonnet-5-5': { in: 2, out: 10, cr: 0.05 },
  'claude-haiku-5-5': { in: 0.1, out: 0.5, cr: 0.1 },
  'claude-fable-5': { in: 10, out: 50, cr: 0.1 },
  'claude-opus-5': { in: 5, out: 25, cr: 0.1 },
  'claude-sonnet-5': { in: 2, out: 10, cr: 0.1 },
};
const LOG = path.join(os.homedir(), '.claude', 'logs', 'session-cost.jsonl');

function priceOf(model) {
  const k = Object.keys(PRICES).find((k) => model === k || model.startsWith(k + '-'));
  return k ? PRICES[k] : null;
}

async function scan(file, acc) {
  const rl = readline.createInterface({ input: fs.createReadStream(file, { encoding: 'utf8' }), crlfDelay: Infinity });
  for await (const line of rl) {
    if (!acc.sub) { // wall time from main transcript only
      const t = /"timestamp":"([^"]+)"/.exec(line);
      if (t) { const ms = Date.parse(t[1]); if (ms) { acc.t0 = Math.min(acc.t0, ms); acc.t1 = Math.max(acc.t1, ms); } }
    }
    if (!line.includes('"usage"')) continue;
    let o; try { o = JSON.parse(line); } catch (_) { continue; }
    const m = o.message;
    if (!m || !m.usage || !m.model || m.model === '<synthetic>') continue;
    acc.msgs.set(m.id || o.uuid, { model: m.model, u: m.usage });
    if (Array.isArray(m.content)) for (const b of m.content) if (b && b.type === 'tool_use') acc.tools.add(b.id);
  }
}

async function parse(tp) {
  const acc = { msgs: new Map(), tools: new Set(), t0: Infinity, t1: 0, sub: false };
  await scan(tp, acc);
  const dir = tp.replace(/\.jsonl$/, '') + path.sep + 'subagents';
  let subs = [];
  try { subs = fs.readdirSync(dir).filter((f) => f.endsWith('.jsonl')); } catch (_) {}
  acc.sub = true;
  for (const f of subs) { try { await scan(path.join(dir, f), acc); } catch (_) {} }
  const models = {};
  let total = 0, anyUsd = false;
  for (const { model, u } of acc.msgs.values()) {
    const r = models[model] || (models[model] = { in: 0, out: 0, cache_read: 0, cache_write: 0, w1h: 0, usd: null });
    r.in += u.input_tokens || 0;
    r.out += u.output_tokens || 0;
    r.cache_read += u.cache_read_input_tokens || 0;
    const cw = u.cache_creation_input_tokens || 0;
    r.cache_write += cw;
    r.w1h += Math.min(cw, (u.cache_creation && u.cache_creation.ephemeral_1h_input_tokens) || 0);
  }
  for (const [model, r] of Object.entries(models)) {
    const p = priceOf(model);
    if (p) {
      r.usd = +((r.in * p.in + r.out * p.out + r.cache_read * p.in * p.cr +
        (r.cache_write - r.w1h) * p.in * 1.25 + r.w1h * p.in * 2) / 1e6).toFixed(4);
      total += r.usd; anyUsd = true;
    }
    delete r.w1h;
  }
  return {
    duration_s: acc.t1 > acc.t0 ? Math.round((acc.t1 - acc.t0) / 1000) : 0,
    turns: acc.msgs.size, tool_uses: acc.tools.size, models, usd_total: anyUsd ? +total.toFixed(4) : null,
  };
}

async function hook() {
  const input = parseInput(readStdin());
  if (!input.transcript_path) return;
  const r = await parse(input.transcript_path);
  const rec = { ts: new Date().toISOString(), session_id: input.session_id || null,
    cwd: path.basename(input.cwd || ''), reason: input.reason || null, ...r };
  fs.mkdirSync(path.dirname(LOG), { recursive: true });
  fs.appendFileSync(LOG, JSON.stringify(rec) + '\n');
}

function report(n) {
  // A resumed session logs again at each SessionEnd with its cumulative totals: keep only its last row.
  const last = new Map();
  for (const l of fs.readFileSync(LOG, 'utf8').split('\n').filter(Boolean)) {
    const r = JSON.parse(l); const id = r.session_id || `${r.ts}`;
    last.delete(id); last.set(id, r);
  }
  const rows = [...last.values()].slice(-n);
  const k = (x) => (x >= 1e6 ? (x / 1e6).toFixed(1) + 'M' : x >= 1e3 ? Math.round(x / 1e3) + 'k' : String(x));
  const tot = {};
  console.log('date        cwd                  dur(m) turns  usd      models (in/out/cr/cw)');
  for (const r of rows) {
    const ms = Object.entries(r.models).map(([m, v]) => {
      const t = tot[m] || (tot[m] = { in: 0, out: 0, cache_read: 0, cache_write: 0, usd: 0 });
      for (const f of ['in', 'out', 'cache_read', 'cache_write']) t[f] += v[f];
      // Rows logged before a model was priced have usd null: estimate from tokens (1h cache split unknown -> 5m write rate).
      const p = v.usd == null && priceOf(m);
      t.usd += v.usd != null ? v.usd : p ? (v.in * p.in + v.out * p.out + v.cache_read * p.in * p.cr + v.cache_write * p.in * 1.25) / 1e6 : 0;
      return `${m.replace('claude-', '')} ${k(v.in)}/${k(v.out)}/${k(v.cache_read)}/${k(v.cache_write)}`;
    }).join('; ');
    console.log(`${r.ts.slice(0, 10)}  ${(r.cwd || '').slice(0, 20).padEnd(20)} ${String((r.duration_s / 60).toFixed(1)).padStart(6)} ${String(r.turns).padStart(5)}  ${r.usd_total == null ? 'n/a' : '$' + r.usd_total.toFixed(2)}`.padEnd(68) + ms);
  }
  for (const [m, t] of Object.entries(tot))
    console.log(`TOTAL ${m.replace('claude-', '')}: in ${k(t.in)} out ${k(t.out)} cr ${k(t.cache_read)} cw ${k(t.cache_write)} $${t.usd.toFixed(2)}`);
}

async function selftest() {
  const assert = require('assert');
  const f = path.join(os.tmpdir(), `session-cost-selftest-${process.pid}.jsonl`);
  const a = (id, model, usage, extra = {}, ts = '2026-01-01T00:00:00Z') =>
    JSON.stringify({ timestamp: ts, message: { id, model, usage, content: extra.content || [] } });
  const tu = [{ type: 'tool_use', id: 'tu1' }];
  fs.writeFileSync(f, [
    JSON.stringify({ type: 'user', timestamp: '2026-01-01T00:00:00Z' }),
    a('m1', 'claude-sonnet-5-5', { input_tokens: 10, output_tokens: 1 }), // streamed chunk, superseded
    a('m1', 'claude-sonnet-5-5', { input_tokens: 10, output_tokens: 20, cache_read_input_tokens: 100, cache_creation_input_tokens: 50 }, { content: tu }),
    a('m2', 'claude-sonnet-5-5', { input_tokens: 5, output_tokens: 5 }),
    a('m3', 'mystery-model', { input_tokens: 7, output_tokens: 3 }),
    a('m4', 'mystery-model', { input_tokens: 1, output_tokens: 1 }, {}, '2026-01-01T00:01:00Z'),
  ].join('\n') + '\n');
  const r = await parse(f);
  fs.unlinkSync(f);
  const s = r.models['claude-sonnet-5-5'], x = r.models['mystery-model'];
  assert.deepStrictEqual([s.in, s.out, s.cache_read, s.cache_write], [15, 25, 100, 50]);
  assert.deepStrictEqual([x.in, x.out], [8, 4]);
  assert.ok(Number.isFinite(s.usd) && s.usd > 0);
  assert.strictEqual(x.usd, null);
  assert.deepStrictEqual([r.turns, r.tool_uses, r.duration_s], [4, 1, 60]);
  console.log('session-cost selftest: PASS');
}

(async () => {
  const [, , flag, arg] = process.argv;
  try {
    if (flag === '--selftest') return await selftest();
    if (flag === '--report') return report(parseInt(arg, 10) || 30);
    await hook();
  } catch (e) {
    if (flag === '--selftest' || flag === '--report') { console.error(e.message); process.exitCode = 1; return; }
  }
  process.stdout.write('{}');
})();
