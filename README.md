> 한국어: [README.ko.md](README.ko.md)

# claude-harness

This is a sanitized snapshot of my Claude Code configuration: hooks, subagent definitions, an output style, HARD rules, and the routing document (`CLAUDE.md`) that ties them together. I am Chaneui Jung, an undergraduate in Chemical and Biological Engineering at Sogang University (GitHub: `steven0224-glitch`), and I published it as part of my Claude Campus Ambassador application. Other repos built on this harness are `achird`, `ustrade-showcase`, `review-paper-workflow`, and `lab-research-workflow`.

The repo is a set of config files and scripts. It is not a product and is not meant to be installed wholesale, so read it and take the pieces that fit your own setup.

The files are copied from the private config directory I actively use. Usernames are replaced with `<you>` (`<desktop-user>` / `<laptop-user>` where two PCs appear together), PC names with `<pc-name>`, `<desktop-pc>` or `<laptop-pc>`, a VM address with `<vm-tailscale-ip>`, and some project names with `<project>`. The snapshot was last refreshed on 2026-12-30. The setup moved from two Windows PCs to a Mac in September 2026, so newer files are macOS-first or OS-neutral, while the Windows-only pieces are kept for reference. Some of them still point at the old OneDrive junction layout (`C:\Users\Public\claude-shared`). If you run a single machine, you can ignore that layer or adapt the paths to your own setup.

## Why a harness

Skills and CLAUDE.md instructions are stateless. They have no memory of the last time they fired, and they cannot tell whether the model did the thing it said it did. The model also forgets between sessions unless something on disk carries the state forward, and when it says "done" it can be confidently wrong about whether a test passed or a file changed. This repo covers those three gaps with hooks that write and read state files (`wip/`, `lessons/`), a convention for storing domain judgment so it isn't re-derived every time, and a completion gate that checks tool output and ignores what the model writes.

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
| `lessons/` | 138 dated tool/environment traps, one file = one lesson | filename index, injected by `hooks/lessons-index.cjs` |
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

The opening lines of `CLAUDE.md` give each layer one part of the response. The output style decides the structure of the response, the `ponytail` plugin decides what gets built, and `superpowers` decides the procedure (which skill, in what order). The output style also decides list length, and a skill announcement is one line folded into the first line of the reply. There was a fourth layer, vocabulary compression by the `caveman` plugin. I switched it off on 2026-12-22 because Opus 5.6 follows a "drop grammar" style rule literally, and the replies became hard to read.

The split keeps two layers from setting rules for the same thing. Without it, a plugin update could silently override a rule that a different plugin was supposed to own.

If `CLAUDE.md` and the output style disagree outright, `CLAUDE.md` wins. `output-styles/ADHD Action-First.md` states this itself.

Files to look at: `CLAUDE.md` (top), `output-styles/ADHD Action-First.md` (the "계층 계약" section).

### 2. Hooks

`settings.hooks.example.json` (Windows) and `settings.hooks.macos.example.json` (macOS) show the wiring. Copy the relevant blocks into your own `settings.json`. In the Windows file, replace `$USERPROFILE` with your own home path.

- **`fablize-gate`** (`UserPromptSubmit` + `PostToolUse` on `Bash|Edit|Write|NotebookEdit|MultiEdit` + `Stop`): classifies each turn as quick, normal or deep, and tracks whether files changed and whether a verification command (`pytest`, `tsc`, `eslint`, `npm run build`, …) observably passed. At `Stop` it blocks a "done" claim if a `deep` turn changed files but has no observed successful verification.
  - It blocks at most 2 times per prompt, then allows with a warning. It fails open, and `FABLIZE_GATE_OFF=1` turns it off.
  - It never uses the model's own claim text as evidence. It reads the shape of the tool's `tool_response`, which is an object on Bash exit 0 and a string starting `Error: Exit code N` otherwise. A command that only prints the word "failed" in its log is therefore not mistaken for a real failure.
  - I ported it by hand from `fivetaku/fablize`'s `scripts/gate`, because that project's own hooks call `python3` and a bash `router.sh`, and neither runs cleanly on my Windows machine. I chose not to port `router.sh` (prose routing) or a shadow A/B measurement subsystem.
- **`self-improve/rule-guard`** (`PreToolUse` on `Bash|Edit|Write|MultiEdit`): loads `rules/hard/*.json`, blocks a matching tool call (exit 2), and sends the rule's `message` back to the model so it can correct itself. It fails open.
  - `harvest-signals.cjs` (SessionStart) and `feedback-signal.cjs` (UserPromptSubmit) capture correction signals that can later be promoted into a new HARD rule. The promotion is manual and can be audited.
  - Rules can carry `block` / `pass` examples, and `node hooks/self-improve/rule-guard.cjs --selftest` replays them.
  - The 6 rules shipped here: ask before any recursive delete (`rm -r` in all its spellings, `find -delete`); block dependency installs inside a OneDrive folder; block `git commit`/`push --no-verify`; block Bash `ssh`/`scp`/`sftp` to a specific VM, because Git-Bash's SSH mishandles a non-ASCII home directory on this machine; block `detached: true` written into a new `.js`/`.cjs`/`.mjs` file, a Windows console-popup trap; block an "output your raw reasoning" instruction from being written into a skill/agent/command file, since that phrasing triggers a safety-classifier fallback on this model family.
- **`pwsh-redirect`** (`PreToolUse` on PowerShell): rewrites every PowerShell tool call into `pwsh -NoLogo -EncodedCommand <base64>`, so PowerShell 7 syntax, UTF-8, and Korean paths work regardless of the system default codepage.
  - It also runs a small deny-list of destructive-command patterns before the rewrite: `Remove-Item -Recurse`, `rm`/`del -Recurse`, `rd /s`, `git push --force`, `git reset --hard`, `git clean -f`, deleting a scheduled task, formatting a volume, changing the execution policy.
  - The deny-list has to be in this hook because a plain-text permission pattern no longer matches the command once `pwsh-redirect` has turned it into base64.
- **`wip-status`** (`SessionStart`): reads `wip/*.md` and injects open multi-session work items, so I don't have to say "continue" in a new session.
- **`lessons-index`** (`SessionStart`): injects the filename index of `lessons/` so past traps are visible before similar work starts.
- **`session-start-runner`** (`SessionStart`): runs the cheap SessionStart hooks in one node process. At app launch about 15 hook processes started at once, and a 190 ms script could take longer than its 5 s timeout.
- **`notes-recall`** (`UserPromptSubmit`): BM25 over the full text of `lessons/`, `wip/` and `refs/`, injecting up to three paths. On a 20-prompt benchmark it found the right note 13 times at the current threshold, against 4 for node-label search over a knowledge graph. Neither example file wires it up; my Mac now runs a different recall script that is not part of this repo.
- **`harness-selftest`** and **`docs-drift`** (`SessionStart`, weekly, detached): run the hook selftests and compare the mirrored Anthropic docs with the live ones. They print a message only when something failed or changed.
- **`dataless-guard`** (`SessionStart`, macOS): warns when OneDrive has evicted files that hooks need, because reading a cloud-only file blocks instead of failing.
- **`session-cost`** (`SessionEnd`): appends tokens per model and an estimated cost for the session to a local log.
- **`memory-bank-refresh`** (`Stop`): re-indexes the conversation at most every 15 minutes.
- **`cross-pc-guard`**: writes a per-PC heartbeat file and warns if the other PC touched shared state in the last 30 minutes, to catch two-PC edit collisions early.
- **`transcript-mirror`**: mirrors this PC's own conversation transcripts one-way into shared storage and registers the other PC's mirrored folder as an extra source, so the memory-bank MCP can recall conversations from either machine.
- **`daily-pulse`** (`SessionStart`, once per day): a one-screen health check of the automated pieces (verifier verdicts, correction signals, heartbeats, digest send dates) so their state is visible without opening files.
- **`notify-turn`**: beeps only after a long turn or when input is awaited.
- **`skill-update-notice`** (`SessionStart`): surfaces a pending skill-auto-update notice once, then consumes it.
- **`gptaku-update-check`** (`SessionStart`): checks a git-submodule plugin marketplace remote for updates, cached 24h.
- **`memory-bank-sync-invisible.vbs` / `memory-bank-sync-multi.mjs` / `memory-bank-worker-invisible.vbs` / `memory-bank-summary-backfill.mjs`**: launchers that run without a console window (using the Windows `wscript` GUI subsystem) and the sync/backfill scripts that keep the memory-bank MCP's conversation index current across both PCs. They work around gaps in the upstream plugin's own sync CLI.
- **`watermark-clean`** (`PostToolUse` on `Edit|Write|NotebookEdit|MultiEdit`): strips invisible Unicode (zero-width characters, bidi overrides, tag characters) from files right after they are written.

### 3. Skills management

`scripts/scope-skill.mjs` moves a globally-registered skill into a project-scoped slot via a junction, backed by a synced map file so the other PC can rebuild its own junctions with `--rebuild-links`.

Every globally registered skill adds its `description` to a session's skill-listing budget (`skillListingBudgetFraction`, default 1% of the model's context window). A project-only skill in that global list takes space from skills the current session needs, and past the budget the least-used skills are cut to name-only and stop auto-triggering. `CLAUDE.md` §5 covers the budget size, the truncation order, and how `_archive/` unregisters a skill without deleting it.

### 4. Memory routing

`CLAUDE.md` §6-8 splits memory into five kinds that do not overlap:

- **auto memory**: preferences and policy the user stated explicitly, permanent.
- **memory-bank MCP**: full conversation recall, a separate SQLite index not covered by this repo.
- **`lessons/`**: tool/environment traps.
- **`wip/`**: cross-session task state.
- **domain desks/playbooks**: accumulated judgment in a specific project (trading and paper-writing repos, not included here).

For all five, the author of a piece of work does not review it. The `verifier` agent (`agents/verifier.md`) checks a completion claim in a fresh context, with no access to the implementer's reasoning, and assumes the claim is broken until a tool output proves otherwise. It is reserved for external-impact or destructive actions, and `fablize-gate` checks everyday coding completion. Details are in `refs/memory-bank.md`.

### 5. Model-tier routing

`CLAUDE.md` §2 and `agents/` define four tiers: `deep-reasoner` (Opus 5.6) for architecture and hard debugging, `default-worker` (Sonnet 5.6) for normal implementation work, `task-worker` (Haiku 5.5) for bulk extraction and mechanical chores, and `verifier` (Sonnet, fresh context) for completion checks. Each agent file declares its own tool allowlist. `deep-reasoner`, `default-worker` and `task-worker` get `Read, Write, Edit, Bash, Glob, Grep`. `verifier` gets `Read, Bash, Glob, Grep` and no `Write`/`Edit`, because it only judges and does not fix anything. Default effort is high. Work is delegated only where it splits into independent subtasks, and sequentially dependent steps stay together. I tried a standing orchestrator role and withdrew it (see `CLAUDE.md` §2's 2026-08-05 note), so the main thread acts directly unless it explicitly dispatches.

### 6. Learning law

`CLAUDE.md` §3 says to write one lesson file after solving a non-obvious problem. A fix without a note counts as unfinished.

Each file in `lessons/` is named `YYYY-MM-DD-<one-line-lesson>.md`, so the filename alone tells you whether a relevant lesson already exists. `hooks/lessons-index.cjs` injects that name list at every session start, so lessons get checked before similar work starts.

This repo carries 138 lesson files about tool and environment traps. Lessons that only make sense inside one project were left out, though some of the published ones still mention other projects and their file names. A few representative titles: `2026-07-09-hook-stdin-test-escaping.md`, `2026-07-28-node-isdirectory-misses-junctions.md`, `2026-08-15-subagent-concurrency-cap-20.md`, `2026-09-02-gitbash-sed-i-silently-converts-crlf-to-lf.md`.

### 7. Prompting rules per model generation

`CLAUDE.md` §10 (detail: `refs/fable-51-prompting.md`) adapts Anthropic's prompting guidance to this environment. It started with Fable 5.1 and now also covers Fable 5.2 and Opus/Sonnet 5.6. Anything the harness already injects by default is skipped. Some of the rules I kept:

- **Prose**: avoid mannered or metaphorical writing and use the literal expression.
- **Citation**: restate search results in the model's own words. A direct quote needs quotation marks and a source, with at most one short quote per response.
- **Scope**: report bugs or behavior noticed but not asked about as a follow-up, and don't fix them inline.
- **Search**: look up fast-moving names (AI models, dev tools) at least once and don't answer from memory.
- **Editing**: make a surgical edit when it gives the same result as a full file rewrite.
- **Long output**: draft a finished document, table, or code file only once, without writing it in reasoning and again in the final answer.
- **Safeguard false positives**: ask "is there a bug" instead of "does this compile", since the second phrasing trips safety classifiers more often on some inputs.
- **Batching**: put independent tool calls in the same turn and split only the calls that depend on an earlier one.
- **Test integrity**: don't hardcode a test to pass, and don't delete or rewrite an existing test to make it pass. If a test looks wrong, report it before touching it.

## Adopting pieces

Two parts can be copied into your own `~/.claude` independently: the `fablize-gate` hook and the `scope-skill.mjs` script.

1. Copy `hooks/fablize-gate/` (6 files) into `~/.claude/hooks/fablize-gate/`.
2. From `settings.hooks.example.json`, copy the three `fablize-gate/gate-*.cjs` entries into your own `settings.json`: `gate-prompt.cjs` under `UserPromptSubmit`, `gate-posttool.cjs` under `PostToolUse` (matcher `Bash|Edit|Write|NotebookEdit|MultiEdit`), `gate-stop.cjs` under `Stop`.
3. On Windows, `$USERPROFILE` expands inside the hook command string as written. On macOS/Linux, copy the same three entries from `settings.hooks.macos.example.json`, which uses `$HOME`.
4. Run `node hooks/fablize-gate/selftest.cjs` (expect 89 assertions to pass) before wiring it live.
5. Confirm `~/.claude/.cache/fablize-gate/ledgers/` is writable, or set `FABLIZE_DATA` to point elsewhere.
6. `scope-skill.mjs` derives its roots from its own location: it expects `<root>/scripts/scope-skill.mjs`, `<root>/skills/`, and a `skill_sources.json` manifest one level above `<root>`. Check the path constants near the top against your own layout.
7. With that manifest in place, run `node scripts/scope-skill.mjs --selftest` before scoping a real skill, and `--dry-run` before the first real move.
8. Windows-only pieces to skip elsewhere: `pwsh-redirect` (PowerShell-specific), the `.vbs` invisible launchers (`*-invisible.vbs`, Windows Script Host only), and any remaining `$USERPROFILE` literal in `settings.hooks.example.json`.

## What is not here

- **Third-party plugins**: `memory-bank` (MCP server), `superpowers`, `ponytail`, `gptaku`. This repo references them by name and wires hooks around their gaps, but their code is not included.
- **MCP servers**: the memory-bank conversation index (SQLite + embeddings) is external.
- **Project-specific lessons and domain desks/playbooks**: only the reusable subset of `lessons/` is in this snapshot. The trading and paper-writing project memories are in their own private repos.
- **Some linked files**: `CLAUDE.md` points to a few refs (such as `refs/skills-infra.md`) and lessons (such as the September 2026 macOS migration note) that are not in this snapshot.
- **Personal memory**: auto-memory `.md` files (preferences, project context) are per-user state and are not shared.

## License

MIT. See `LICENSE`.
