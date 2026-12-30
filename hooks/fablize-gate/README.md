# fablize-gate (observation gate)

Windows `.cjs` port of the completion-discipline gate from
[fivetaku/fablize](https://github.com/fivetaku/fablize) `scripts/gate` + `hooks`.
I ported it on 2026-07-23 instead of installing the plugin, because fablize's own
hooks call `python3` + `router.sh` (bash) and neither runs cleanly on this Win10 box.

## What it does

The gate judges task completion from observed tool results and never from the
model's claim text, so it is language-agnostic. Three hooks share a per-turn ledger
(keyed by `session_id`+`cwd`):

1. **gate-prompt.cjs** (`UserPromptSubmit`) classifies the turn `quick|normal|deep`
   (KO/EN) and resets the ledger, so Stop judges only this turn.
2. **gate-posttool.cjs** (`PostToolUse` on Bash|Edit|Write|NotebookEdit|MultiEdit)
   records whether files changed (and their kind: code/docs/config/…) and whether a
   verification command (`pytest`, `tsc`, `eslint`, `npm run build`, …) observably
   passed or failed. It reports a repeating failure class (≥2) instead of letting the
   model retry silently.
3. **gate-stop.cjs** (`Stop`) blocks completion only when a `deep` task changed files
   but has no observed successful verification. Everything else (quick/normal,
   no-change, docs-only) passes. It blocks at most `MAX_STOP_BLOCKS = 2` times, then
   allows with a warning.

I ported only the gate because it deterministically enforces the CLAUDE.md rules I
kept writing by hand ("말만 하고 턴 끝내지 마", "근거 없는 완료 주장 금지"). It also
complements the regex-only `self-improve` HARD-rule loop, which by design can't judge
behavioral evidence. Blocking only deep turns and failing open keep false-positive
nags low.

## Classifier stays regex (measured 2026-10-08)

I timed a Haiku 5.5 classifier via `claude -p --model haiku` as a UserPromptSubmit replacement.
It took 13.9 s / $0.13 per prompt by default (63k cache-write tokens of system prompt + skills) and
5.6 s / $0.015 with `--setting-sources ""` (still 6.5k tokens of base system prompt). `--bare` loses
auth ("Not logged in"). A direct API call would be ~0.5 s but needs `ANTHROPIC_API_KEY`, which this
setup doesn't carry. So `classifyPrompt` stays regex. To adjust it, widen `NORMAL_RE`/`DEEP_RE` and
pin cases in `selftest.cjs` CORPUS. Revisit only if an API key appears. The numbers are in
refs/anthropic-docs/AUDIT-2026-10-08.md.

## Off switch

- **Kill for one command/session:** set `FABLIZE_GATE_OFF=1`. Every hook then emits
  `{}` immediately (no block, no ledger write).
- **Remove entirely:** delete the three `"fablize-gate/..."` command entries from
  `claude-shared/settings.json` (`UserPromptSubmit`, `PostToolUse`, `Stop`) and this
  folder. Backup of settings before wiring: `settings.json.bak-20260723-pre-fablize-gate`.

## State

Ledgers are in `~/.claude/.cache/fablize-gate/ledgers/*.json` (override the directory
with `FABLIZE_DATA`). `.cache/` is already excluded by `.graphifyignore`.

## Test

```bash
node selftest.cjs
```
89 assertions: unit (block decision, KO/EN classify, evidence parse, Bash envelope
+ false-positive/real-failure corpus) + 4 end-to-end (pipes JSON through the real
hook scripts: block, allow-when-verified, kill-switch).

## How a failure is detected (2026-07-31)

Claude Code reports a Bash outcome through the shape of `tool_response`:

| Bash outcome | `tool_response` |
|---|---|
| exit 0 | object `{stdout, stderr, interrupted, isImage, noOutputExpected}` |
| non-zero | string `"Error: Exit code N\n<stdout>\n<stderr>"` |

`envelopeStatus()` reads that shape first, so the gate never infers failure from a
command's own output. Before this change, any command that printed a log, a JSON blob
(`{"failed":2}`) or a test report was judged a failure. `FAILURE_RE` remains only as a
fallback for tools with no usable envelope. It no longer matches bare
`failed`/`failure` and matches only verdict-shaped forms
(`2 failed`, `build failed`, `failed to open`, `exit code 3`, …).

## Not ported (deliberate)

- `router.sh`: routes prompts to fablize prose "packs". It is specific to fablize and
  not part of the gate.
- `finish-the-work.sh`: Stop guard against promising without acting. The harness
  system-prompt discipline + CLAUDE.md already cover this. Add it later if
  intent-without-action becomes a real miss.
- shadow A/B measurement subsystem: experiment instrumentation, not needed here.
