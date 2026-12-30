#!/usr/bin/env node
// fablize observation gate — shared library (Windows .cjs port of fivetaku/fablize
// scripts/gate + hooks). Judges task completion from OBSERVED tool results, never
// from the model's claim text, so it is language-agnostic. Fail-open everywhere.
//
// Ledger lifecycle: gate-prompt (reset+classify) -> gate-posttool (record evidence)
// -> gate-stop (decide). State keyed by session_id+cwd under FABLIZE_DATA or
// ~/.claude/.cache/fablize-gate/ledgers/.

'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const CLAUDE_DIR = path.resolve(__dirname, '..', '..'); // ~/.claude
const MAX_STOP_BLOCKS = 2;

// ---------------------------------------------------------------- IO helpers
function readStdinJson(cb) {
  let buf = '';
  process.stdin.setEncoding('utf8');
  process.stdin.on('data', (c) => (buf += c));
  process.stdin.on('end', () => {
    if (!buf.trim()) return cb({});
    try {
      const d = JSON.parse(buf);
      cb(d && typeof d === 'object' && !Array.isArray(d) ? d : { _input: d });
    } catch (_) {
      cb({ _parse_error: 'invalid stdin json' });
    }
  });
  // If stdin never ends (no piped input), don't hang forever.
  process.stdin.resume();
}

function emit(payload) {
  try { process.stdout.write(JSON.stringify(payload || {}) + '\n'); } catch (_) {}
}

// ---------------------------------------------------------------- ledger store
function dataRoot() {
  const env = process.env.FABLIZE_DATA;
  const base = env ? env : path.join(CLAUDE_DIR, '.cache', 'fablize-gate');
  return path.resolve(base);
}

function ledgerKey(input) {
  const cwd = input.cwd || process.cwd();
  const sid = input.session_id || 'no-session';
  return crypto.createHash('sha256').update(`${sid}|${cwd}`, 'utf8').digest('hex').slice(0, 24);
}

function ledgerPath(input) {
  return path.join(dataRoot(), 'ledgers', `${ledgerKey(input)}.json`);
}

function defaultLedger() {
  return {
    task_mode: 'quick',
    risk_flags: [],
    changed_files_seen: false,
    change_kinds: [],
    verification_commands: [],
    verification_results: [],
    failures: [],
    stop_blocks: 0,
    last_updated: '',
  };
}

function loadLedger(input) {
  const p = ledgerPath(input);
  if (!fs.existsSync(p)) return defaultLedger();
  let data;
  try { data = JSON.parse(fs.readFileSync(p, 'utf8')); }
  catch (_) {
    const d = defaultLedger();
    d.failures.push({ kind: 'ledger', summary: 'Ledger could not be read; continuing fresh.' });
    return d;
  }
  const led = defaultLedger();
  if (data && typeof data === 'object') {
    for (const k of Object.keys(led)) if (k in data) led[k] = data[k];
  }
  for (const k of ['risk_flags', 'change_kinds', 'verification_commands', 'verification_results', 'failures']) {
    if (!Array.isArray(led[k])) led[k] = [];
  }
  return led;
}

function saveLedger(input, ledger) {
  const p = ledgerPath(input);
  fs.mkdirSync(path.dirname(p), { recursive: true });
  ledger.last_updated = utcNow();
  const tmp = p + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(ledger, null, 2), 'utf8');
  fs.renameSync(tmp, p);
  return p;
}

function updateLedger(input, updater) {
  const led = loadLedger(input);
  updater(led);
  trimLedger(led);
  saveLedger(input, led);
  return led;
}

function trimLedger(led) {
  for (const k of ['risk_flags', 'change_kinds']) {
    const out = [];
    for (const v of led[k] || []) if (!out.includes(v)) out.push(v);
    led[k] = out.slice(0, 20);
  }
  for (const k of ['verification_commands', 'verification_results', 'failures']) {
    led[k] = (led[k] || []).slice(-40);
  }
}

function addUnique(led, key, values) {
  const existing = Array.isArray(led[key]) ? led[key].slice() : [];
  for (const v of values) if (v && !existing.includes(v)) existing.push(v);
  led[key] = existing;
}

// ---------------------------------------------------------------- text utils
function utcNow() { return new Date().toISOString().replace(/\.\d{3}Z$/, 'Z'); }

const SECRET_PATTERNS = [
  /(api[_-]?key|token|secret|password)\s*[:=]\s*['"]?[^'"\s]+/gi,
  /sk-[A-Za-z0-9_-]{12,}/g,
  /gh[pousr]_[A-Za-z0-9_]{12,}/g,
  /xox[baprs]-[A-Za-z0-9-]{12,}/g,
];

function redact(text, limit) {
  limit = limit || 500;
  let v = text == null ? '' : String(text);
  v = v.replace(/\r/g, ' ').replace(/\n/g, ' ').trim();
  for (const re of SECRET_PATTERNS) v = v.replace(re, '[REDACTED]');
  if (v.length > limit) return v.slice(0, limit - 3) + '...';
  return v;
}

const CODE_EXTS = new Set(['.c', '.cc', '.cpp', '.cs', '.css', '.go', '.java', '.js', '.jsx', '.kt', '.mjs', '.php', '.py', '.rb', '.rs', '.scss', '.sh', '.sql', '.swift', '.ts', '.tsx']);
const DOC_EXTS = new Set(['.md', '.mdx', '.rst', '.txt', '.adoc']);
const CONFIG_EXTS = new Set(['.json', '.jsonc', '.toml', '.yaml', '.yml', '.ini', '.cfg', '.conf', '.lock']);
const ASSET_EXTS = new Set(['.png', '.jpg', '.jpeg', '.gif', '.svg', '.webp', '.ico', '.pdf', '.mp3', '.mp4']);

function classifyPathKind(pathValue) {
  const name = path.basename(pathValue).toLowerCase();
  const suffix = path.extname(name).toLowerCase();
  const parts = new Set(pathValue.split(/[\\/]/).map((s) => s.toLowerCase()));
  if (DOC_EXTS.has(suffix) || ['readme', 'readme.md', 'agents.md'].includes(name) || parts.has('docs')) return 'docs';
  if (CODE_EXTS.has(suffix)) return 'code';
  if (CONFIG_EXTS.has(suffix) || name.startsWith('.env')) return 'config';
  if (ASSET_EXTS.has(suffix)) return 'assets';
  return 'other';
}

// ---------------------------------------------------------------- task classify
const QUICK_RE = /\b(quick|brief|briefly|simple|simply|just explain|explain only|review only|direction|check only|no edits|do not edit)\b|간단히|빠르게|설명만|검토만|방향|확인만/i;
const DEEP_RE = /\b(deep|thorough|thoroughly|exhaustive|end-to-end|production-ready|deploy|deployment|migration|database|auth|security|refactor|large|complex|implement the plan)\b|끝까지|철저|전부|전체|배포|마이그레이션|인증|보안|리팩터/i;
// 2026-10-08: widened with plain change verbs (rename/add/remove/…, 추가/바꿔/…) that fell through to the default `quick`.
// normal never blocks; it adds a one-line verification nudge to the prompt context. Korean stems have no word boundary,
// so ambiguous ones (정리 = tidy or summarize, 넣어/빼 = insert or "except") stay out (review 2026-10-08 a2).
const NORMAL_RE = /\b(implement|fix|debug|change|edit|create|build|test|lint|review|update|rename|add|remove|delete|move|rewrite|replace|clean|sort|format|write)\b|구현|수정|고쳐|디버그|작성|생성|테스트|검증|추가|삭제|제거|바꿔|바꾸|교체|옮겨|이동|정렬/i;

function classifyPrompt(prompt) {
  const text = prompt || '';
  const lowered = text.toLowerCase();
  const risks = [];
  if (lowered.includes('production') || text.includes('배포')) risks.push('production');
  if (/\b(db|database|migration|migrate|schema)\b|데이터베이스|마이그레이션/i.test(text)) risks.push('database');
  if (/\b(auth|secret|token|api[_ -]?key|password)\b|인증|비밀|토큰/i.test(text)) risks.push('secret-or-auth');
  if (/\b(git\s+push|release|publish)\b|릴리즈|배포/i.test(text)) risks.push('remote-write');

  if (DEEP_RE.test(text) || ['production', 'database', 'remote-write'].some((f) => risks.includes(f))) return { mode: 'deep', risks };
  if (QUICK_RE.test(text) && risks.length === 0) return { mode: 'quick', risks };
  if (NORMAL_RE.test(text)) return { mode: 'normal', risks };
  return { mode: 'quick', risks };
}

function contextForMode(mode, riskFlags) {
  const lines = [`fablize gate — task mode: ${mode}.`];
  // 2026-12-16 사용자 지시: 설치한 스킬을 이름 없이도 자동으로 쓰게. 매 턴 "concise" 압력이 스킬 호출을 눌러서(자연 질문 5개 중 2개만 호출) 같은 자리에 둔다.
  // 같은 날 강화: 지식·조언 질문(어떤 검정·도구, X vs Y)은 기준선 5개 중 1개만 호출.
  lines.push('If a listed skill\'s description covers this request\'s library, file format, method, analysis or domain, call the Skill tool for it before answering. Knowledge and advice questions count ("which test, model or tool", "how do I", "X or Y", "when to use X"). "Concise" shapes the reply, not whether to load the skill.');
  if (riskFlags && riskFlags.length) lines.push('Risk flags: ' + riskFlags.join(', ') + '.');
  if (mode === 'quick') lines.push('Keep it concise; no forced verification.');
  else if (mode === 'normal') lines.push('If files change, run one relevant verification command or state why none applies.');
  else if (mode === 'deep') lines.push('Define the exit proof before completion and verify changed behavior before final. If you verified a change or your claims rest on tool results, state the evidence (and any gaps) in one line; if nothing changed and there is nothing to verify, skip the verification note.');
  lines.push('Never claim verification that was not actually observed in a tool result.');
  return lines.slice(0, 10).join('\n');
}

// ---------------------------------------------------------------- tool-result parse
// Not referenced by the gate: verification is judged by isVerificationCommand() below (2026-11-20).
const VERIFY_RE = /\b(pytest|unittest|go\s+test|cargo\s+test|npm\s+test|pnpm\s+test|yarn\s+test|bun\s+test|mvn\s+test|gradle\s+test|rspec|vitest|jest|playwright|cypress|lint|eslint|ruff|flake8|mypy|pyright|tsc|typecheck|build|check|validate|verify|json\.tool|py_compile|curl)\b/i;
// Last-resort scan, used ONLY when the tool envelope yields no verdict (see
// envelopeStatus). Bare `failed`/`failure` are deliberately NOT here: they occur
// constantly inside successful output — log tails, JSON like {"failed":2},
// `failures: 0`, `failed_count` — and matched as substrings they turned every
// report-printing command into a phantom failure. Only verdict-shaped forms count.
const FAILURE_RE = new RegExp([
  'command not found',
  'no such file or directory',
  'traceback \\(most recent call last\\)',
  '\\bsyntaxerror\\b',
  '\\berror:(?!\\s*(?:0|none|null|false)\\b)',
  '\\b[1-9][0-9]*\\s+errors?\\b',
  '\\bexit(?:ed with)? code [1-9]',
  '\\b[1-9][0-9]*\\s+(?:\\w+\\s+)?failed\\b', // "2 failed", "3 tests failed" — never "0 failed"
  '\\b(?:build|lint|tests?|compilation|assertion|check|validation)\\s+failed\\b',
  '\\bfailed to\\s+\\w+',
  '\\bfailure:(?!\\s*(?:0|none|null)\\b)',
].join('|'), 'i');
const SUCCESS_RE = /\b(passed|success|succeeded|0 failed|build completed|done|valid)\b/i;
const MUTATING_BASH_RE = /\b(apply_patch|python\s+.*\s+-m\s+compileall|chmod|mkdir|mv|cp|rm|touch|npm\s+run\s+build|pnpm\s+build|yarn\s+build)\b/i;

// In-place edits through Bash (sed -i, perl -pi, git apply). Quoted text is blanked first, so a
// script body or a grep pattern that merely contains "sed -i" does not count.
// shortcut: an edit nested in quotes (bash -c "sed -i ...") is missed, and a docs-only sed -i
// counts as 'other'; parse the file arguments if either starts to matter.
function editsInPlace(command) {
  const bare = String(command || '').replace(/'[^']*'|"(?:\\.|[^"\\])*"/g, "''");
  return bare.split(/[;&|\n]/).some((part) => {
    if (/(?:^|[\s/])g?sed\s(?:.*\s)?(?:-[a-zA-Z]*i|--in-place)/.test(part)) return true;
    if (/(?:^|[\s/])perl\s(?:.*\s)?-(?![MmIeE])[0-9a-zA-Z]*i/.test(part)) return true;
    return /(?:^|[\s/])git\s(?:-[Cc]\s+\S+\s+)*apply\b/.test(part)
      && (!/\s--(?:check|stat|numstat|summary)\b/.test(part) || /\s--apply\b/.test(part));
  });
}

function responseText(value, limit) {
  limit = limit || 4000;
  const parts = [];
  function walk(item) {
    if (parts.join(' ').length > limit) return;
    if (typeof item === 'string') parts.push(item);
    else if (item && typeof item === 'object' && !Array.isArray(item)) {
      let hit = false;
      for (const k of ['stdout', 'stderr', 'output', 'message', 'text', 'content', 'error', 'summary']) {
        if (k in item) { walk(item[k]); hit = true; }
      }
      if (!parts.length && !hit) for (const v of Object.values(item)) walk(v);
      else if (!parts.length) for (const v of Object.values(item)) walk(v);
    } else if (Array.isArray(item)) {
      for (const c of item.slice(0, 20)) walk(c);
    }
  }
  walk(value);
  return redact(parts.join(' '), limit);
}

function commandFromInput(input) {
  const ti = input.tool_input;
  if (ti && typeof ti === 'object') return String(ti.command || ti.description || '');
  if (typeof ti === 'string') return ti;
  return '';
}

// Claude Code encodes a Bash outcome in the SHAPE of tool_response, not in prose
// (verified 2026-07-31 against a live transcript):
//   exit 0    -> object {stdout, stderr, interrupted, isImage, noOutputExpected}
//   non-zero  -> string "Error: Exit code N\n<stdout>\n<stderr>"
// So the exit status is fully recoverable without reading the program's output.
// Returns true/false when the envelope is conclusive, null when it is not.
function envelopeStatus(input) {
  if (input._codex_status_unavailable === true) return null;
  for (const c of [input, input.tool_response]) {
    if (c && typeof c === 'object') {
      if (c.interrupted === true || c.is_error === true || c.isError === true) return false;
      for (const k of ['success', 'ok']) if (typeof c[k] === 'boolean') return c[k];
      for (const k of ['exit_code', 'exitCode', 'returncode', 'status']) {
        const v = c[k];
        if (Number.isInteger(v)) return v === 0;
        if (typeof v === 'string' && /^-?\d+$/.test(v)) return parseInt(v, 10) === 0;
      }
    }
  }
  const r = input.tool_response;
  if (String(input.tool_name || '') === 'Bash') {
    // Narrow to Bash: this is a Claude-Code-specific envelope fact, not a general one.
    if (typeof r === 'string') {
      if (/^\s*Error\b/i.test(r)) return false;
      const status = r.match(/^(?:(?:Chunk ID|Wall time):[^\n]*\n)*(?:Process exited with code|Exit code:)\s*(-?\d+)(?:\s*\n|$)/);
      if (status) return Number(status[1]) === 0;
      return null;
    }
    if (r && typeof r === 'object' && r.session_id != null) return null;
    if (r && typeof r === 'object' && ('stdout' in r || 'stderr' in r)) return true;
  }
  return null;
}

function exitSuccess(input, text) {
  const envelope = envelopeStatus(input);
  if (envelope !== null) return envelope;
  if (FAILURE_RE.test(text)) return false;
  if (SUCCESS_RE.test(text)) return true;
  return null;
}

function isVerificationCommand(command) {
  // shortcut: recognize standalone test commands; shell wrappers need an explicit test script.
  const cmd = String(command || '').trim();
  if (!cmd || /[\n;&|<>`]/.test(cmd)) return false;
  if (/(?:^|\s)(?:--help|--version|--collect-only|--listTests|-h|-V)(?:\s|$)/.test(cmd)) return false;
  return /^(?:\S*\/)?(?:pytest|ruff|eslint|mypy|pyright|tsc|vitest|jest)\b/.test(cmd)
    || /^(?:\S*\/)?python[\d.]*\s+-m\s+(?:pytest|unittest|py_compile|json\.tool)\b/.test(cmd)
    || /^(?:go|cargo|npm|pnpm|yarn|bun|mvn|gradle)\s+(?:run\s+)?(?:test|check|lint|typecheck|build)\b/.test(cmd)
    || /^(?:\S*\/)?(?:node|python[\d.]*)\s+[^\s;]+(?:selftest|test|check|validate|verify)[^\s;]*\.(?:cjs|mjs|js|py)(?:\s|$)/.test(cmd)
    // flag form (2026-11-20): `node hooks/x.cjs --selftest` was not counted, so a verified turn got blocked.
    || /^(?:\S*\/)?(?:node|python[\d.]*)\s+[^\s;]+\.(?:cjs|mjs|js|py)\s+--(?:selftest|self-test|check|verify)(?:\s|$)/.test(cmd);
}

// Response text must come from the tool's OUTPUT, never its INPUT arguments.
// When tool_response is absent, fall back to the payload MINUS tool_input so an
// authored file body (Write/Edit content full of words like "failure"/"error:")
// is never mistaken for a tool failure.
function responseSource(input) {
  if (input.tool_response != null) return input.tool_response;
  const rest = Object.assign({}, input);
  delete rest.tool_input;
  return rest;
}

function detectFailure(input) {
  const toolName = String(input.tool_name || '');
  const isFileEdit = ['Edit', 'Write', 'NotebookEdit', 'MultiEdit'].includes(toolName);
  // For file-editing tools a real failure surfaces as a status field (success/
  // ok/exit_code), not as content keywords — so don't keyword-scan their bodies.
  const text = isFileEdit ? '' : responseText(responseSource(input));
  const success = input._codex_status_unavailable ? envelopeStatus(input) : exitSuccess(input, text);
  // Only `false`. `null` means nothing observable said failure — and exitSuccess has
  // already run FAILURE_RE, so re-testing it here would just be dead code.
  if (success === false) {
    return { kind: 'tool-result', summary: redact(text || commandFromInput(input), 240) };
  }
  return null;
}

function changedPaths(input) {
  const toolName = String(input.tool_name || '');
  const ti = input.tool_input;
  const paths = [];
  if (!['Edit', 'Write', 'NotebookEdit', 'MultiEdit'].includes(toolName)) return paths;
  if (envelopeStatus(input) === false) return paths;
  if (ti && typeof ti === 'object' && ti.file_path) paths.push(String(ti.file_path));
  if (ti && typeof ti === 'object' && Array.isArray(ti.file_paths)) paths.push(...ti.file_paths.map(String));
  if (['Edit', 'Write', 'NotebookEdit', 'MultiEdit'].includes(toolName)) return paths.length ? paths : ['edit'];
  return paths;
}

function changedKinds(input) {
  const paths = changedPaths(input);
  if (paths.length) {
    const set = new Set(paths.map((p) => classifyPathKind(p.trim())));
    return Array.from(set).sort();
  }
  const toolName = String(input.tool_name || '');
  const command = commandFromInput(input);
  if (toolName === 'Bash' && (MUTATING_BASH_RE.test(command) || editsInPlace(command))) return ['other'];
  return [];
}

function verificationRecord(input) {
  if (input.tool_name !== 'Bash') return null;
  const command = commandFromInput(input);
  if (!command || !isVerificationCommand(command)) return null;
  const text = responseText(responseSource(input), 1000);
  // A passing phrase in output is not a process completion signal.
  const success = envelopeStatus(input);
  return {
    command: redact(command, 220),
    success: success === null ? null : Boolean(success),
    summary: redact(text, 220),
  };
}

function failureSignature(summary) {
  let s = (summary || '').toLowerCase();
  s = s.replace(/[/\\]\S+/g, ' path ');
  s = s.replace(/\d+/g, '#');
  s = s.replace(/\s+/g, ' ').trim();
  return s.slice(0, 80);
}

function repeatedFailure(failures, threshold) {
  threshold = threshold || 2;
  if (!failures || !failures.length) return null;
  const sig = failureSignature(failures[failures.length - 1].summary || '');
  if (!sig) return null;
  const count = failures.filter((f) => failureSignature(f.summary || '') === sig).length;
  return count >= threshold ? [sig, count] : null;
}

// ---------------------------------------------------------------- stop decision
function hasSuccessfulVerification(led) {
  const results = led.verification_results || [];
  return results.length > 0 && results[results.length - 1].success === true;
}

function docsOnly(led) {
  const kinds = new Set(led.change_kinds || []);
  return Boolean(led.changed_files_seen) && kinds.size > 0 && Array.from(kinds).every((k) => k === 'docs');
}

function shouldBlockStop(led) {
  const mode = led.task_mode || 'quick';
  const stopBlocks = parseInt(led.stop_blocks || 0, 10) || 0;
  const changed = Boolean(led.changed_files_seen);
  const verified = hasSuccessfulVerification(led);

  if (stopBlocks >= MAX_STOP_BLOCKS) return { block: false, reason: '' };
  if (mode === 'quick') return { block: false, reason: '' };
  if (docsOnly(led)) return { block: false, reason: '' };
  if (mode === 'deep' && changed && !verified) {
    return { block: true, reason: 'fablize gate: run the narrowest verification command for the changed behavior before final response, or record why none applies.' };
  }
  return { block: false, reason: '' };
}

function warningAfterMaxBlocks(led) {
  if ((parseInt(led.stop_blocks || 0, 10) || 0) >= MAX_STOP_BLOCKS && !hasSuccessfulVerification(led)) {
    return 'fablize gate: verification evidence is still missing — include that gap in the final report.';
  }
  return '';
}

function isOff() { return process.env.FABLIZE_GATE_OFF === '1'; }

module.exports = {
  MAX_STOP_BLOCKS,
  readStdinJson, emit, isOff,
  loadLedger, saveLedger, updateLedger, defaultLedger, addUnique,
  classifyPrompt, contextForMode,
  changedKinds, detectFailure, verificationRecord, commandFromInput, repeatedFailure,
  envelopeStatus, exitSuccess,
  shouldBlockStop, warningAfterMaxBlocks, hasSuccessfulVerification, docsOnly,
  classifyPathKind, redact, failureSignature,
};
