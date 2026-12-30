#!/usr/bin/env node
// T2 — SessionStart hook.
// (a) Surfaces correction signals captured since the last harvest as additionalContext,
//     then advances a line cursor so each signal is surfaced exactly once (queue-ack).
//     The raw signals/feedback.jsonl is never modified, so nothing is lost.
// (b) Audits HARD rules against signals/rule-hits.jsonl telemetry (written by
//     rule-guard.cjs): flags over-firing rules (too broad, or a mistake keeps
//     recurring) and dead rules (never fired — disable or keep as insurance).
//     Quiet unless something is actionable; dead-rule nags are throttled.
// Never blocks: any error -> null. Exports run() for session-start-runner.cjs; standalone via cli().

const fs = require('fs');
const path = require('path');
const { cli } = require('../_hooklib.cjs');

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

// (c) Hook-string lint: strings hooks inject are prompt surface; flag numeric caps, position
//     directives and pressure words (lessons/2026-09-10-prompt-audit-...). Throttled like (b).
const HOOKS_DIR = path.join(CLAUDE_DIR, 'hooks');
const LINT_STATE = path.join(SIGNALS_DIR, '.hook-lint');
const LINT_DIRS = ['', 'fablize-gate', 'self-improve', 'cross-pc-guard'];
const LINT_PATTERNS = [
  ['numeric-cap', /\d+\s*[~-]?\s*\d*\s*(?:줄|문장|단어|(?:lines?|sentences?|words?)(?![A-Za-z]))|한두 줄|두세 줄|세 줄/],
  ['position-directive', /서두에|맨 앞에|첫 줄에|at the top of|begin your (?:reply|response)/],
  ['pressure-word', /반드시|절대|무조건|\b(?:MUST|ALWAYS|NEVER|CRITICAL|IMPORTANT)\b/],
];

// Tokenize JS: yields string literals (quote types ' " `) with start line; skips comments and regex-ish noise.
function* stringLiterals(src) {
  let i = 0, line = 1;
  const n = src.length;
  while (i < n) {
    const c = src[i], d = src[i + 1];
    if (c === '\n') { line++; i++; }
    else if (c === '/' && d === '/') { while (i < n && src[i] !== '\n') i++; }
    else if (c === '/' && d === '*') {
      const e = src.indexOf('*/', i + 2); const end = e < 0 ? n : e + 2;
      for (let k = i; k < end; k++) if (src[k] === '\n') line++;
      i = end;
    } else if (c === "'" || c === '"' || c === '`') {
      const start = line; let j = i + 1, text = '';
      while (j < n && src[j] !== c) {
        if (src[j] === '\n' && c !== '`') break; // unterminated: was a regex/apostrophe, resync
        if (src[j] === '\\') { text += src[j++]; }
        if (src[j] === '\n') line++;
        text += src[j++];
      }
      yield { text, line: start };
      i = j + 1;
    } else i++;
  }
}

function lintSource(src, file) {
  const lines = src.split('\n');
  const out = [];
  for (const lit of stringLiterals(src)) {
    const t = lit.text;
    if (t.length < 20) continue;
    if (!/[가-힣]/.test(t) && t.split(/\s+/).filter((w) => /^[A-Za-z]{2,}/.test(w)).length < 4) continue;
    t.split('\n').forEach((seg, k) => {
      const ln = lit.line + k;
      if (/\/\/\s*lint-ok\s*$/.test(lines[ln - 1] || '')) return;
      for (const [name, re] of LINT_PATTERNS) {
        const m = re.exec(seg);
        if (m) out.push(`${file}:${ln}: "${seg.trim().slice(Math.max(0, m.index - 15), m.index + 35)}" [${name}]`);
      }
    });
  }
  return out;
}

function lintHookStrings() {
  const out = [];
  for (const d of LINT_DIRS) {
    const dir = path.join(HOOKS_DIR, d);
    let files = [];
    try { files = fs.readdirSync(dir).filter((f) => f.endsWith('.cjs')).sort(); } catch (_) {}
    for (const f of files) {
      try { out.push(...lintSource(fs.readFileSync(path.join(dir, f), 'utf8'), path.join('hooks', d, f))); } catch (_) {}
    }
  }
  return out;
}

function hookLint(now) {
  let last = 0;
  try { last = Date.parse(JSON.parse(fs.readFileSync(LINT_STATE, 'utf8')).ts) || 0; } catch (_) {}
  if (now - last < RENAG) return null;
  const found = lintHookStrings();
  if (found.length === 0) return null;
  try { fs.writeFileSync(LINT_STATE, JSON.stringify({ ts: new Date(now).toISOString() }), 'utf8'); } catch (_) {}
  const shown = found.slice(0, 12).map((f) => `  - ${f}`);
  if (found.length > 12) shown.push(`  - ... +${found.length - 12} more (node hooks/self-improve/harvest-signals.cjs --lint)`);
  return `[hook-lint] hook-injected strings with prompt-surface risk (numeric caps / position directives / pressure words); fix or mark // lint-ok:\n${shown.join('\n')}`;
}

function selftest() {
  const fx = [
    'const a = "Summarize in 2~3줄 for the user please";', // lint-ok
    'const b = "Put the status at the top of your answer now";', // lint-ok
    'const c = "당신은 반드시 이 규칙을 따라야 합니다 지금";', // lint-ok
    'const d = "Summarize the result in plain words for the user";',
  ];
  const got = fx.map((s) => lintSource(s.replace(/ \/\/ lint-ok$/, ''), 'fx').length > 0);
  const ok = got.join() === 'true,true,true,false';
  console.log(ok ? 'selftest PASS (3 flagged, 1 clean)' : `selftest FAIL ${got}`);
  return ok;
}

function run() {
  let feedback = null;
  let audit = null;
  try { feedback = harvestFeedback(); } catch (_) {}
  try { audit = ruleAudit(Date.now()); } catch (_) {}
  let lint = null;
  try { lint = hookLint(Date.now()); } catch (_) {}
  const ctx = [feedback, audit, lint].filter(Boolean).join('\n\n');
  return ctx || null;
}

module.exports = { run, lintHookStrings };
if (require.main === module) {
  const a = process.argv;
  if (a.includes('--selftest')) process.exit(selftest() ? 0 : 1);
  else if (a.includes('--lint')) { const f = lintHookStrings(); f.forEach((x) => console.log(x)); process.exit(f.length ? 1 : 0); }
  else cli(run);
}
