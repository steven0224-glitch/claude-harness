#!/usr/bin/env node
// T1 — UserPromptSubmit hook.
// Captures the user's correction/frustration signals from a prompt and appends
// one record per matched prompt to signals/feedback.jsonl. Silent (no context).
// Never blocks: any error -> emit {} and exit 0.

const fs = require('fs');
const path = require('path');

const CLAUDE_DIR = path.resolve(__dirname, '..', '..');
const SIGNALS_DIR = path.join(CLAUDE_DIR, 'signals');
const LOG = path.join(SIGNALS_DIR, 'feedback.jsonl');

// Phrase-level patterns (not bare common words) to keep false positives low.
const PATTERNS = [
  // Korean — correction / repeated-mistake / frustration
  /그게\s*아니/, /아니\s*그게/, /하지\s*말/, /또\s*(틀|그래|이래|같은|똑같)/,
  /왜\s*(자꾸|또|안\s*되|이렇게|안\s*했|그래)/, /잘못\s*(했|됐|이해|짚|들)/,
  /틀렸|틀림/, /말했잖|말했는데|얘기했잖|시켰잖/, /시키지\s*도?\s*않/,
  /몇\s*번(을|이나)?\s*(말|얘기)/, /자꾸\s*(틀|같|그|왜|빼|지워)/,
  /다시\s*(하지|해라|똑바로)/, /빼지\s*마|지우지\s*마|삭제하지\s*마/,
  // English — correction / repeated-mistake / frustration
  /\bthat'?s not (what|right|correct|it)\b/i, /\bi (said|told you|asked)\b/i,
  /\bnot what i (wanted|asked|meant|said)\b/i, /\byou keep (doing|making|getting|ignoring|deleting)\b/i,
  /\b(revert|undo) (that|this|it)\b/i, /\bwhy (are you|did you|do you keep)\b/i,
  /\bstop (doing|making|trying|deleting)\b/i, /\bagain,? you\b/i, /\bdon'?t (delete|remove|change|touch)\b/i
];

function out(obj) { try { process.stdout.write(JSON.stringify(obj)); } catch (_) {} }

let buf = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', (c) => (buf += c));
process.stdin.on('end', () => {
  try {
    const ev = JSON.parse(buf || '{}');
    const prompt = String(ev.prompt || '');
    if (!prompt.trim()) return out({});
    // System-injected pseudo-prompts (task notifications, slash-command echoes)
    // are not user speech — quoted agent reports inside them false-match PATTERNS.
    if (/^\s*</.test(prompt)) return out({});
    const matched = PATTERNS.filter((re) => re.test(prompt)).map((re) => re.source);
    if (matched.length === 0) return out({});
    fs.mkdirSync(SIGNALS_DIR, { recursive: true });
    const rec = {
      ts: new Date().toISOString(),
      session_id: ev.session_id || null,
      cwd: ev.cwd || null,
      matched,
      snippet: prompt.slice(0, 300)
    };
    fs.appendFileSync(LOG, JSON.stringify(rec) + '\n', 'utf8');
    out({}); // silent capture — no context injected on T1
  } catch (_) {
    out({});
  }
});
