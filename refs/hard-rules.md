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
- If `field` is absent on the tool_input, the whole `tool_input` JSON is tested.
- The guard is **fail-open**: any error in the hook lets the call through, so a
  broken rule never bricks your tools.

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
