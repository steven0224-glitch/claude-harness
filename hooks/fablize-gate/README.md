# fablize-gate (observation gate)

Windows `.cjs` port of the completion-discipline gate from
[fivetaku/fablize](https://github.com/fivetaku/fablize) `scripts/gate` + `hooks`.
Ported 2026-07-23 instead of installing the plugin, because fablize's own hooks
call `python3` + `router.sh` (bash) — neither runs cleanly on this Win10 box.

## What it does

Judges task completion from **observed tool results**, never from the model's
claim text — so it is language-agnostic. A per-turn ledger (keyed by
`session_id`+`cwd`) threads through three hooks:

1. **gate-prompt.cjs** (`UserPromptSubmit`) — classifies the turn `quick|normal|deep`
   (KO/EN) and **resets** the ledger, so Stop judges only this turn.
2. **gate-posttool.cjs** (`PostToolUse` on Bash|Edit|Write|NotebookEdit|MultiEdit) —
   records: did files change (and their kind: code/docs/config/…), did a
   verification command (`pytest`, `tsc`, `eslint`, `build`, `curl`, …) observably
   pass or fail. Discloses a **repeating** failure class (≥2) instead of silent retry.
3. **gate-stop.cjs** (`Stop`) — blocks completion **only** when a `deep` task
   changed files but has **no observed successful verification**. Everything else
   (quick/normal, no-change, docs-only) passes. Capped at `MAX_STOP_BLOCKS = 2`,
   then allows with a warning.

Why this and not the whole plugin: it enforces the exact CLAUDE.md rules you keep
hand-writing ("말만 하고 턴 끝내지 마", "근거 없는 완료 주장 금지") deterministically,
and complements the regex-only `self-improve` HARD-rule loop (which by design can't
judge behavioral evidence). Deep-only + fail-open keeps false-positive nags low.

## Classifier stays regex (measured 2026-10-08)

A Haiku 5.5 classifier via `claude -p --model haiku` was timed as a UserPromptSubmit replacement:
13.9 s / $0.13 per prompt by default (63k cache-write tokens of system prompt + skills), 5.6 s /
$0.015 with `--setting-sources ""` (still 6.5k tokens of base system prompt). `--bare` loses auth
("Not logged in"). A direct API call would be ~0.5 s but needs `ANTHROPIC_API_KEY`, which this
setup doesn't carry. So `classifyPrompt` stays regex; widen `NORMAL_RE`/`DEEP_RE` and pin cases in
`selftest.cjs` CORPUS instead. Revisit only if an API key appears. Numbers: refs/anthropic-docs/AUDIT-2026-10-08.md.

## Off switch

- **Kill for one command/session:** set `FABLIZE_GATE_OFF=1` — every hook emits `{}`
  immediately (no block, no ledger write).
- **Remove entirely:** delete the three `"fablize-gate/..."` command entries from
  `claude-shared/settings.json` (`UserPromptSubmit`, `PostToolUse`, `Stop`) and this
  folder. Backup of settings before wiring: `settings.json.bak-20260723-pre-fablize-gate`.

## State

Ledgers: `~/.claude/.cache/fablize-gate/ledgers/*.json` (override dir with
`FABLIZE_DATA`). Under `.cache/`, already excluded by `.graphifyignore`.

## Test

```bash
node selftest.cjs
```
38 assertions: unit (block decision, KO/EN classify, evidence parse, Bash envelope
+ false-positive/real-failure corpus) + 4 end-to-end (pipes JSON through the real
hook scripts: block, allow-when-verified, kill-switch).

## How a failure is detected (2026-07-31)

Claude Code puts a Bash outcome in the **shape** of `tool_response`, not in prose:

| Bash outcome | `tool_response` |
|---|---|
| exit 0 | object `{stdout, stderr, interrupted, isImage, noOutputExpected}` |
| non-zero | string `"Error: Exit code N\n<stdout>\n<stderr>"` |

`envelopeStatus()` reads that shape first, so the gate never infers failure from a
command's own output. This killed a false-positive class where any command printing
a log, a JSON blob (`{"failed":2}`) or a test report was judged a failure.
`FAILURE_RE` survives only as a fallback for tools with no usable envelope, and no
longer matches bare `failed`/`failure` — only verdict-shaped forms
(`2 failed`, `build failed`, `failed to open`, `exit code 3`, …).

## Not ported (deliberate)

- `router.sh` — routes prompts to fablize prose "packs"; fablize-specific, not the gate.
- `finish-the-work.sh` — promise-without-acting Stop guard; already covered by the
  harness system-prompt discipline + CLAUDE.md. Add later if intent-without-action
  becomes a real miss.
- shadow A/B measurement subsystem — experiment instrumentation, not needed here.
