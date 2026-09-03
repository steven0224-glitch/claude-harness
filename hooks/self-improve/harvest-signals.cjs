#!/usr/bin/env node
// T2 — SessionStart hook.
// (a) Surfaces correction signals captured since the last harvest as additionalContext,
//     then advances a line cursor so each signal is surfaced exactly once (queue-ack).
//     The raw signals/feedback.jsonl is never modified, so nothing is lost.
// (b) Audits HARD rules against signals/rule-hits.jsonl telemetry (written by
//     rule-guard.cjs): flags over-firing rules (too broad, or a mistake keeps
//     recurring) and dead rules (never fired — disable or keep as insurance).
//     Quiet unless something is actionable; dead-rule nags are throttled.
// Never blocks: any error -> emit {} and exit 0.

const fs = require('fs');
const path = require('path');

const CLAUDE_DIR = path.resolve(__dirname, '..', '..');
const SIGNALS_DIR = path.join(CLAUDE_DIR, 'signals');
const LOG = path.join(SIGNALS_DIR, 'feedback.jsonl');
const CURSOR = path.join(SIGNALS_DIR, '.harvested');
const RULES_DIR = path.join(CLAUDE_DIR, 'rules', 'hard');
const HITS = path.join(SIGNALS_DIR, 'rule-hits.jsonl');
const AUDIT_STATE = path.join(SIGNALS_DIR, '.rule-audit');

const DAY = 24 * 60 * 60 * 1000;
const OVERFIRE_N = 5;            // >= this many hits ...
const OVERFIRE_WINDOW = 7 * DAY; // ... within this window -> flag
const DEAD_AGE = 30 * DAY;       // telemetry must be at least this old to call a rule dead
const RENAG = 14 * DAY;          // repeat a dead-rule nag at most this often

function emit(ctx) {
  const obj = ctx
    ? { hookSpecificOutput: { hookEventName: 'SessionStart', additionalContext: ctx } }
    : {};
  try { process.stdout.write(JSON.stringify(obj)); } catch (_) {}
}

function harvestFeedback() {
  if (!fs.existsSync(LOG)) return null;
  const lines = fs.readFileSync(LOG, 'utf8').split('\n').filter(Boolean);
  let cursor = 0;
  try { cursor = parseInt(fs.readFileSync(CURSOR, 'utf8').trim(), 10) || 0; } catch (_) {}
  if (cursor > lines.length) cursor = 0; // log rotated/truncated -> resurface
  const fresh = lines.slice(cursor);
  if (fresh.length === 0) return null;

  const recs = fresh
    .map((l) => { try { return JSON.parse(l); } catch (_) { return null; } })
    .filter(Boolean);
  const recent = recs.slice(-8);
  const bullets = recent
    .map((r) => `  - [${String(r.ts || '').slice(0, 16)}] ${String(r.snippet || '').replace(/\s+/g, ' ').slice(0, 120)}`)
    .join('\n');

  const ctx =
`[self-improve] ${recs.length} new correction signal(s) auto-captured from your prompts since last session.
Recent:
${bullets}

Review these for a RECURRING pattern (not one-offs). If a real behavioral mistake recurs, promote it to a persistent auto-memory \`feedback\` rule (write a memory file + add its MEMORY.md line). For a deterministic, grep-checkable rule, also add a HARD gate under rules/hard/. This is background context — act only on genuine recurring corrections; ignore noise.`;

  // queue-ack: advance cursor to end so these surface only once
  fs.writeFileSync(CURSOR, String(lines.length), 'utf8');
  return ctx;
}

function ruleAudit(now) {
  if (!fs.existsSync(RULES_DIR)) return null;

  // First run: drop a telemetry-start marker so dead-rule age has a floor.
  if (!fs.existsSync(HITS)) {
    if (!fs.existsSync(SIGNALS_DIR)) fs.mkdirSync(SIGNALS_DIR, { recursive: true });
    fs.writeFileSync(HITS, JSON.stringify({ type: 'telemetry-start', ts: new Date(now).toISOString() }) + '\n', 'utf8');
    return null;
  }

  const recs = fs.readFileSync(HITS, 'utf8').split('\n').filter(Boolean)
    .map((l) => { try { return JSON.parse(l); } catch (_) { return null; } })
    .filter(Boolean);
  if (recs.length === 0) return null;
  const startTs = Date.parse(recs[0].ts) || now;
  const hits = recs.filter((r) => r.rule);

  const ruleIds = fs.readdirSync(RULES_DIR).filter((f) => f.endsWith('.json'))
    .map((f) => {
      try {
        const r = JSON.parse(fs.readFileSync(path.join(RULES_DIR, f), 'utf8'));
        return r && r.regex && r.enabled !== false ? (r.id || f) : null;
      } catch (_) { return null; }
    })
    .filter(Boolean);
  if (ruleIds.length === 0) return null;

  let nag = {};
  try { nag = JSON.parse(fs.readFileSync(AUDIT_STATE, 'utf8')) || {}; } catch (_) {}
  let nagDirty = false;

  const flags = [];
  for (const id of ruleIds) {
    const mine = hits.filter((h) => h.rule === id);
    const recent = mine.filter((h) => now - (Date.parse(h.ts) || 0) <= OVERFIRE_WINDOW).length;
    if (recent >= OVERFIRE_N) {
      flags.push(`  - OVER-FIRING: "${id}" blocked ${recent} calls in the last 7d — either the regex is too broad (refine it) or a mistake keeps recurring (fix the behavior at its root).`);
      continue;
    }
    if (mine.length === 0 && now - startTs >= DEAD_AGE) {
      const lastNag = Date.parse(nag[id] || '') || 0;
      if (now - lastNag >= RENAG) {
        flags.push(`  - DEAD: "${id}" has 0 hits in ${Math.floor((now - startTs) / DAY)}d of telemetry — disable it (enabled: false), or keep it as cheap insurance. Your call.`);
        nag[id] = new Date(now).toISOString();
        nagDirty = true;
      }
    }
  }
  if (flags.length === 0) return null;
  if (nagDirty) { try { fs.writeFileSync(AUDIT_STATE, JSON.stringify(nag), 'utf8'); } catch (_) {} }
  return `[rule-audit] HARD-rule telemetry flagged:\n${flags.join('\n')}`;
}

let buf = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', (c) => (buf += c));
process.stdin.on('end', () => {
  let feedback = null;
  let audit = null;
  try { feedback = harvestFeedback(); } catch (_) {}
  try { audit = ruleAudit(Date.now()); } catch (_) {}
  const ctx = [feedback, audit].filter(Boolean).join('\n\n');
  emit(ctx || null);
});
