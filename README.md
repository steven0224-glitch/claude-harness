> 한국어: [README.ko.md](README.ko.md)

# claude-harness

This is a sanitized snapshot of one person's Claude Code configuration layer: hooks, subagent definitions, an output style, HARD rules, and the routing document (`CLAUDE.md`) that ties them together. It is published as part of a Claude Campus Ambassador application by Chaneui Jung, an undergraduate in Chemical and Biological Engineering at Sogang University (GitHub: `steven0224-glitch`). Sibling repos built on top of this harness: `achird`, `ustrade-showcase`, `review-paper-workflow`, `lab-research-workflow`.

Everything here is config and scripts, not a product. It is meant to be read, not installed wholesale: take the pieces that fit your own setup and skip the rest.

It is a copy of a private, actively-used config directory, not a from-scratch demo. Usernames are replaced with `<you>`, a VM host/IP with `<vm-host>` / `<vm-tailscale-ip>`, an email with `<email>`. Snapshot last refreshed 2026-12-30. The setup moved from two Windows PCs to a Mac in September 2026, so newer files are macOS-first or OS-neutral, while the Windows-only pieces are kept for reference. Some of them still point at the old OneDrive junction layout (`C:\Users\Public\claude-shared`). Readers running a single machine can ignore that layer or adapt the paths to their own setup.

## Why a harness

A skill or a CLAUDE.md instruction is stateless: it has no memory of the last time it fired, and it cannot tell whether the model actually did the thing it said it did. Models forget between sessions unless something on disk carries the state forward. And a model's own "done" claim is not evidence: it can be confidently wrong about whether a test passed or a file changed. This repo is the answer to those three gaps: hooks that write and read state files (`wip/`, `lessons/`), a domain-memory convention for judgment that shouldn't be re-derived every time, and a completion gate that only believes tool output, never prose.

## Map

| Directory | What it is | Entry file |
|---|---|---|
| `CLAUDE.md` | The routing contract: layer ownership, effort/model routing, memory routing, lesson law | `CLAUDE.md` |
| `agents/` | Four subagent tier definitions (model + role) plus one read-only reviewer | `agents/deep-reasoner.md`, `default-worker.md`, `task-worker.md`, `verifier.md`, `silent-failure-hunter.md` |
| `hooks/` | The enforcement layer: 7 hook subfolders + 20 loose files | `settings.hooks.example.json` (Windows wiring), `settings.hooks.macos.example.json` (macOS wiring) |
| `hooks/fablize-gate/` | Completion-claim gate (UserPromptSubmit + PostToolUse + Stop) | `hooks/fablize-gate/README.md` |
| `hooks/self-improve/` | HARD-rule enforcement (PreToolUse) + correction-signal capture | `hooks/self-improve/rule-guard.cjs` |
| `hooks/pwsh-redirect/` | Rewrites every PowerShell tool call to pwsh 7 for UTF-8/Korean-path support | `hooks/pwsh-redirect/pwsh-redirect.cjs` |
| `hooks/cross-pc-guard/` | Two-PC heartbeat conflict warning | `hooks/cross-pc-guard/cross-pc-guard.cjs` |
| `hooks/transcript-mirror/` | Two-PC conversation mirror for the memory-bank MCP | `hooks/transcript-mirror/transcript-mirror.cjs` |
| `hooks/watermark-clean/` | Strips invisible Unicode from files just written | `hooks/watermark-clean/clean-posttool.py` |
| `hooks/notes-recall/` | BM25 search over lessons, wip and refs, run on each prompt | `hooks/notes-recall/notes-recall.py` |
| `lessons/` | 144 dated tool/environment traps, one file = one lesson | filename index, injected by `hooks/lessons-index.cjs` |
| `output-styles/` | Response-shape override (structure, not vocabulary or code) | `output-styles/ADHD Action-First.md` |
| `refs/` | Progressive-disclosure detail docs that `CLAUDE.md` links out to | `refs/*.md` |
| `rules/hard/` | 6 deterministic regex gates enforced on tool calls | `rules/hard/README.md` + the 6 `*.json` files |
| `scripts/` | Skill-scoping tool plus a handful of standalone utilities | `scripts/scope-skill.mjs` |
| `wip/` | Cross-session task state, one file per open workstream | `wip/README.md` |
| `settings.hooks.example.json` | The Windows `hooks` block to merge into your own `settings.json` | itself |
| `settings.hooks.macos.example.json` | The macOS `hooks` block in use since September 2026 | itself |
| `LICENSE` | MIT | itself |

## The seven pieces

### 1. Layer contract

`CLAUDE.md`'s opening lines assign one axis of the response to each layer: response **structure** belongs to the output style, **what gets built** belongs to the `ponytail` plugin, and **procedure** (which skill, in what order) belongs to `superpowers`. List length is decided by the output style, and a skill announcement is one line folded into the first line of the reply. A fourth layer, vocabulary compression by the `caveman` plugin, was switched off on 2026-12-22: Opus 5.6 follows a "drop grammar" style rule literally, and the replies became hard to read.

Splitting ownership this way means two layers never argue about the same real estate. Without the split, every plugin update risks silently overriding a rule that a different plugin was supposed to own.

If `CLAUDE.md` and the output style ever disagree outright, `output-styles/ADHD Action-First.md` states its own tiebreaker: `CLAUDE.md` wins. That one sentence is what keeps the contract from becoming two documents quietly fighting for the same authority.

Files to look at: `CLAUDE.md` (top), `output-styles/ADHD Action-First.md` (the "계층 계약" section).

### 2. Hooks

`settings.hooks.example.json` (Windows) and `settings.hooks.macos.example.json` (macOS) are the wiring references: copy the relevant blocks into your own `settings.json`. In the Windows file, replace `$USERPROFILE` with your own home path.

- **`fablize-gate`** (`UserPromptSubmit` + `PostToolUse` on `Bash|Edit|Write|NotebookEdit|MultiEdit` + `Stop`): classifies each turn quick/normal/deep, tracks whether files changed and whether a verification command (`pytest`, `tsc`, `eslint`, `build`, `curl`, …) observably passed, then at `Stop` blocks an unverified "done" claim on a `deep` turn that changed files but has no observed successful verification.
  - Capped at 2 blocks per session, then allows with a warning. Fail-open. Kill switch: `FABLIZE_GATE_OFF=1`.
  - It never parses the model's own claim text for evidence. It reads the shape of the tool's `tool_response`: an object on Bash exit 0, a string starting `Error: Exit code N` otherwise. That way a command that merely prints the word "failed" in its own log output is not mistaken for a real failure.
  - Ported by hand from `fivetaku/fablize`'s `scripts/gate`, because that project's own hooks call `python3` and a bash `router.sh`, neither of which runs cleanly on this Windows box. `router.sh` (prose routing) and a shadow A/B measurement subsystem were deliberately left un-ported.
- **`self-improve/rule-guard`** (`PreToolUse` on `Bash|Edit|Write|MultiEdit`): loads `rules/hard/*.json`, blocks a matching tool call (exit 2), and feeds the rule's `message` back to the model to self-correct. Fail-open.
  - `harvest-signals.cjs` (SessionStart) and `feedback-signal.cjs` (UserPromptSubmit) capture correction signals that can later be promoted into a new HARD rule (the manual, auditable version of a soft-to-hard promotion loop).
  - Rules can carry `block` / `pass` examples; `node hooks/self-improve/rule-guard.cjs --selftest` replays them.
  - The 6 rules shipped here: ask before any recursive delete (`rm -r` in all its spellings, `find -delete`); block dependency installs inside a OneDrive folder; block `git commit`/`push --no-verify`; block Bash `ssh`/`scp`/`sftp` to a specific VM, because Git-Bash's SSH mishandles a non-ASCII home directory on this machine; block `detached: true` written into a new `.js`/`.cjs`/`.mjs` file, a Windows console-popup trap; block an "output your raw reasoning" instruction from being written into a skill/agent/command file, since that phrasing triggers a safety-classifier fallback on this model family.
- **`pwsh-redirect`** (`PreToolUse` on PowerShell): rewrites every PowerShell tool call into `pwsh -NoLogo -EncodedCommand <base64>`, so PowerShell 7 syntax, UTF-8, and Korean paths work regardless of the system default codepage.
  - It also runs a small deny-list of destructive-command patterns before the rewrite: `Remove-Item -Recurse`, `rm`/`del -Recurse`, `rd /s`, `git push --force`, `git reset --hard`, `git clean -f`, deleting a scheduled task, formatting a volume, changing the execution policy.
  - The deny-list has to live here, not in a permission rule, because the rewritten command (base64) no longer matches a plain-text permission pattern once `pwsh-redirect` has already transformed it.
- **`wip-status`** (`SessionStart`): reads `wip/*.md` and injects open multi-session work items, so a session never needs the user to say "continue."
- **`lessons-index`** (`SessionStart`): injects the filename index of `lessons/` so past traps are visible before similar work starts.
- **`session-start-runner`** (`SessionStart`): runs the cheap SessionStart hooks in one node process. At app launch about 15 hook processes started at once, and a 190 ms script could take longer than its 5 s timeout.
- **`notes-recall`** (`UserPromptSubmit`): BM25 over the full text of `lessons/`, `wip/` and `refs/`, injecting up to three paths. On a 20-prompt benchmark it found the right note 15 times, against 4 for node-label search over a knowledge graph. It is not in the macOS example, because that setup now runs a different recall script that is not part of this repo.
- **`harness-selftest`** and **`docs-drift`** (`SessionStart`, weekly, detached): run the hook selftests and compare the mirrored Anthropic docs with the live ones; they speak only when something failed or changed.
- **`dataless-guard`** (`SessionStart`, macOS): warns when OneDrive has evicted files that hooks need, because reading a cloud-only file blocks instead of failing.
- **`session-cost`** (`SessionEnd`): appends tokens per model and an estimated cost for the session to a local log.
- **`memory-bank-refresh`** (`Stop`): re-indexes the conversation at most every 15 minutes.
- **`cross-pc-guard`**: writes a per-PC heartbeat file and warns if the other PC touched shared state in the last 30 minutes, to catch two-PC edit collisions early.
- **`transcript-mirror`**: mirrors this PC's own conversation transcripts one-way into shared storage and registers the other PC's mirrored folder as an extra source, so the memory-bank MCP can recall conversations from either machine.
- **`daily-pulse`** (`SessionStart`, once per day): a one-screen health check of the automated pieces (logs, backfills) so their state is visible without opening files.
- **`notify-turn`**: beeps only after a long turn or when input is awaited; short turns stay silent.
- **`skill-update-notice`** (`SessionStart`): surfaces a pending skill-auto-update notice once, then consumes it.
- **`gptaku-update-check`** (`SessionStart`): checks a git-submodule plugin marketplace remote for updates, cached 24h.
- **`memory-bank-sync-invisible.vbs` / `memory-bank-sync-multi.mjs` / `memory-bank-worker-invisible.vbs` / `memory-bank-summary-backfill.mjs`**: a no-console-window launcher pattern (Windows `wscript` GUI-subsystem trick) plus the sync/backfill scripts that keep the memory-bank MCP's conversation index current across both PCs, working around gaps in the upstream plugin's own sync CLI.
- **`watermark-clean`** (`PostToolUse` on `Edit|Write|NotebookEdit|MultiEdit`): strips invisible Unicode (zero-width characters, bidi overrides, tag characters) from files right after they are written.

### 3. Skills management

`scripts/scope-skill.mjs` moves a globally-registered skill into a project-scoped slot via a junction, backed by a synced map file so the other PC can rebuild its own junctions with `--rebuild-links`.

The reason to do this at all: every skill registered globally contributes its `description` to a session's skill-listing budget (`skillListingBudgetFraction`, default 1% of the model's context window). A project-only skill sitting in that global list crowds out skills the current session actually needs, and past the budget the least-used skills degrade to name-only and stop auto-triggering. `CLAUDE.md` §5 has the operational detail: budget size, truncation order, `_archive/` as unregister-without-delete.

### 4. Memory routing

`CLAUDE.md` §6-8 splits memory into five kinds that never overlap:

- **auto memory**: preferences and policy the user stated explicitly, permanent.
- **memory-bank MCP**: full conversation recall, a separate SQLite index not covered by this repo.
- **`lessons/`**: tool/environment traps.
- **`wip/`**: cross-session task state.
- **domain desks/playbooks**: accumulated judgment in a specific project (trading and paper-writing repos, not included here).

The author-≠-reviewer rule sits on top of all five: the `verifier` agent (`agents/verifier.md`) checks a completion claim in a fresh context, with no access to the implementer's reasoning, and defaults to assuming the claim is broken until a tool output proves otherwise. It is reserved for external-impact or destructive actions; everyday coding completion is checked by `fablize-gate` instead. Detail: `refs/memory-bank.md`.

### 5. Model-tier routing

`CLAUDE.md` §2 plus `agents/` define four tiers: `deep-reasoner` (Opus 5.6) for architecture and hard debugging, `default-worker` (Sonnet 5.6) for normal implementation work, `task-worker` (Haiku 5.5) for bulk extraction and mechanical chores, and `verifier` (Sonnet, fresh context) for completion checks. Each agent file declares its own tool allowlist: `deep-reasoner` and `default-worker`/`task-worker` get `Read, Write, Edit, Bash, Glob, Grep`; `verifier` gets `Read, Bash, Glob, Grep` and deliberately no `Write`/`Edit`: it judges, it does not fix. Default effort is high; delegation happens only where work genuinely forks into independent subtasks, not for sequential-dependency chains, and a standing orchestrator role was tried and withdrawn (see `CLAUDE.md` §2's 2026-08-05 note) in favor of the main thread acting directly unless it explicitly dispatches.

### 6. Learning law

`CLAUDE.md` §3: after solving a non-obvious problem, write one lesson file. A fix without a note is unfinished.

Each file in `lessons/` is named `YYYY-MM-DD-<one-line-lesson>.md`, so the filename alone tells you whether a relevant lesson already exists. `hooks/lessons-index.cjs` injects that name list at every session start, so a lesson gets checked before similar work starts, not after the same mistake repeats.

This repo carries 144 lesson files, a curated subset limited to reusable tool/environment traps: project-internal lessons were left out of the snapshot. A few representative titles: `2026-07-09-hook-stdin-test-escaping.md`, `2026-07-28-node-isdirectory-misses-junctions.md`, `2026-08-15-subagent-concurrency-cap-20.md`, `2026-09-02-gitbash-sed-i-silently-converts-crlf-to-lf.md`.

### 7. Prompting rules per model generation

`CLAUDE.md` §10 (detail: `refs/fable-51-prompting.md`) adapts Anthropic's prompting guidance to this environment. It started with Fable 5.1 and now also covers Fable 5.2 and Opus/Sonnet 5.6, skipping anything the harness already injects by default. A sample of the rules actually kept:

- **Prose**: no mannered/metaphorical writing. Say the literal thing.
- **Citation**: search results get restated in the model's own words; a direct quote needs quotation marks and a source, at most one short quote per response.
- **Scope**: bugs or behavior noticed but not asked about get reported as a follow-up, not fixed inline.
- **Search**: fast-moving names (AI models, dev tools) get looked up at least once instead of answered from memory.
- **Editing**: a surgical edit beats a full file rewrite when the result is the same.
- **Long output**: for a finished document, table, or code file, the drafting happens once (not once in reasoning and again in the final answer).
- **Safeguard false positives**: ask "is there a bug" rather than "does this compile", since the latter phrasing trips safety classifiers on some inputs more often.
- **Batching**: independent tool calls go in the same turn; only genuinely sequential-dependency calls get split across turns.
- **Test integrity**: no hardcoding a test to pass, no deleting or rewriting an existing test to make it pass. If a test looks wrong, that gets reported, not silently fixed.

## Adopting pieces

Two independent things worth lifting into your own `~/.claude`: the `fablize-gate` hook and the `scope-skill.mjs` script.

1. Copy `hooks/fablize-gate/` (5 files) into `~/.claude/hooks/fablize-gate/`.
2. From `settings.hooks.example.json`, copy the three `fablize-gate/gate-*.cjs` entries into your own `settings.json`: `gate-prompt.cjs` under `UserPromptSubmit`, `gate-posttool.cjs` under `PostToolUse` (matcher `Bash|Edit|Write|NotebookEdit|MultiEdit`), `gate-stop.cjs` under `Stop`.
3. Replace every `$USERPROFILE` with your platform's equivalent. This repo assumes Windows, where `$USERPROFILE` expands inside the hook command string as written; on macOS/Linux, use `$HOME` instead.
4. Run `node hooks/fablize-gate/selftest.cjs` (expect 89 assertions to pass) before wiring it live.
5. Confirm `~/.claude/.cache/fablize-gate/ledgers/` is writable, or set `FABLIZE_DATA` to point elsewhere.
6. `scope-skill.mjs` derives its roots from its own location: it expects `<root>/scripts/scope-skill.mjs`, `<root>/skills/`, and a `skill_sources.json` manifest one level above `<root>`. Check the path constants near the top against your own layout.
7. With that manifest in place, run `node scripts/scope-skill.mjs --selftest` before scoping a real skill, and `--dry-run` before the first real move.
8. Windows-only pieces to skip elsewhere: `pwsh-redirect` (PowerShell-specific), the `.vbs` invisible launchers (`*-invisible.vbs`, Windows Script Host only), and any remaining `$USERPROFILE` literal in `settings.hooks.example.json`.

## What is not here

- **Third-party plugins**: `memory-bank` (MCP server), `superpowers`, `ponytail`, `gptaku`. This repo references them by name and wires hooks around their gaps, but does not vendor their code.
- **MCP servers**: the memory-bank conversation index (SQLite + embeddings) is external.
- **Project-specific lessons and domain desks/playbooks**: only the reusable subset of `lessons/` made it into this snapshot; the trading and paper-writing project memories are in their own private repos.
- **Personal memory**: auto-memory `.md` files (preferences, project context) are per-user state, not shared config.

## License

MIT. See `LICENSE`.
