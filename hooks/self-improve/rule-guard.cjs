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
    for (const f of files) {
      let rule;
      try { rule = JSON.parse(fs.readFileSync(path.join(RULES_DIR, f), 'utf8')); } catch (_) { continue; }
      if (!rule || !rule.regex || rule.enabled === false) continue;

      const tools = rule.tools || [];
      if (tools.length && !tools.includes(tool)) continue;

      const field = rule.field || 'command';
      const val = String(input[field] != null ? input[field] : JSON.stringify(input));

      let re;
      try { re = new RegExp(rule.regex, rule.flags || 'i'); } catch (_) { continue; }
      if (re.test(val)) {
        logHit(rule.id || f, tool);
        return block(
          `[HARD RULE BLOCKED: ${rule.id || f}] ${rule.message || 'Tool call blocked by a user HARD rule.'}\n` +
          `Rule file: ${path.join(RULES_DIR, f)}`
        );
      }
    }
    pass();
  } catch (_) {
    pass(); // fail-open
  }
});
