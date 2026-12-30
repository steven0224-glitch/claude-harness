# HARD rules (T3 enforcement) — 전체 문서

`claude-shared/rules/hard/README.md`에서 분리(2026-07-26). 이 디렉토리의 README가 매 세션 글로벌 지시로 통째 로드되고 있었으므로, 스키마·운영 문서는 여기로 옮기고 README는 3줄 포인터만 남겼다.

Each `*.json` in `claude-shared/rules/hard/` is a deterministic gate enforced by
`hooks/self-improve/rule-guard.cjs` on `PreToolUse`. A matching tool call is
**blocked** (exit 2); the `message` is fed back to Claude to self-correct.

Only put **grep-checkable** rules here. Behavioral rules that can't be matched by
a regex belong in auto-memory `feedback` (SOFT) instead — a hook cannot verify them.

## Schema

```json
{
  "id": "short-kebab-id",
  "description": "human note",
  "enabled": true,
  "tools": ["Bash"],          // which tool_name(s) this applies to; [] = all
  "field": "command",          // tool_input field to test (Bash: command, Edit/Write: file_path or content)
  "regex": "pattern",          // JS RegExp source; matched against the field's string value
  "flags": "i",                // optional RegExp flags (default "i")
  "message": "why blocked + how to fix"
}
```

- `enabled: false` disables a rule without deleting it.
- Optional `cwdRegex` (2026-09-30): the rule applies only when the call runs in a matching
  location. A command containing its own `cd` is judged by its text; otherwise by the hook
  payload's `cwd` (Codex: `mac-dispatch.py` copies the shell tool's `workdir` into `cwd`).
- Optional `unlessRegex` (2026-09-30): command text that exempts the call, e.g. an explicit
  target outside OneDrive. Example rule: `no-deps-install-in-onedrive.json`.
- Optional `"decision": "ask"` (2026-10-12): prompt the user (`permissionDecision: "ask"`, `message` shown as the reason) instead of blocking. A matching blocking rule still wins. Use when the user wants to confirm, not forbid — e.g. `ask-recursive-delete.json`, which covers the recursive-delete variants that `permissions.ask` prefix rules (`Bash(rm -rf:*)`) miss.
- If `field` is absent on the tool_input, the whole `tool_input` JSON is tested.
- The guard is **fail-open**: any error in the hook lets the call through, so a
  broken rule never bricks your tools.
- Optional `examples` (2026-10-08): `{"block": [...], "pass": [...]}` — regex-only regression corpus. `node hooks/self-improve/rule-guard.cjs --selftest` fails on any miss or false hit; it does not apply `platforms`/`cwdRegex`/`unlessRegex`. Write examples via a script file, not inline in a Bash command — the guard matches the command text itself (self-trigger, 2026-10-08). End-to-end payload tests (piping hook JSON into the guard) log real hits and skew the OVER-FIRING audit; run them on a copy — `cp` the guard to `<tmp>/hooks/self-improve/` and the rules to `<tmp>/rules/hard/`, since `CLAUDE_DIR` resolves from `__dirname` (2026-10-12; rewriting the log afterwards is refused as audit tampering).

## SOFT -> HARD promotion (the loop)

1. T1 (`feedback-signal.cjs`) captures your corrections to `signals/feedback.jsonl`.
2. T2 (`harvest-signals.cjs`) surfaces recurring ones at SessionStart.
3. You promote a recurring, regex-expressible mistake into a rule here.

That is the manual, auditable version of Hugh Kim's `soft-to-hard-promoter.sh` —
no black box, no grep-eval theater.

## Telemetry & rule audit (the loop above the loop)

Every block is logged by `rule-guard.cjs` to `signals/rule-hits.jsonl`
(`{ts, rule, tool}`, append-only; logging failures never affect the
block/pass decision). `harvest-signals.cjs` audits it at SessionStart and
stays silent unless something is actionable:

- **OVER-FIRING** — ≥5 hits on one rule within 7 days: the regex is too broad
  (refine it) or a mistake genuinely recurs (fix the behavior at its root).
- **DEAD** — 0 hits ever, once telemetry is ≥30 days old: disable the rule or
  keep it as cheap insurance. Nagged at most every 14 days
  (state: `signals/.rule-audit`).

The first audit run writes a `telemetry-start` marker line so dead-rule age
has a floor. Rationale: an enforcement loop with no independent watcher decays
into rules nobody can vouch for (Goodhart / measurement decay — see the
loop-engineering skill's "When loops multiply" section).
