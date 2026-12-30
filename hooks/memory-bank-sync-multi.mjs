// memory-bank-sync-multi.mjs (2026-07-27)
// Repoint target for memory-bank-sync-invisible.vbs.
//
// WHY THIS EXISTS OUTSIDE THE PLUGIN:
// The memory-bank plugin's own dist/sync-cli.js only ever syncs the local
// ~/.claude/projects source, ignoring the additional agent sources registered
// in <indexDir>/agent-sources.json (see dist/paths.js:getAgentSources()).
// That leaves non-local sources (e.g. the desktop-PC session archive) never
// indexed. Living here means a plugin reinstall/update can't silently revert
// the fix - we only *import* the plugin's dist/ modules, never modify them.
//
// This file lives outside the plugin on purpose. It reuses the plugin's own
// syncConversations()/getAgentSources()/getArchiveDir() so all sync logic
// (copy-if-newer, indexing, summarizing) stays centralized in the plugin;
// this script is just the multi-source driver loop.

import path from 'path';
import os from 'os';
import fs from 'fs';
import { pathToFileURL } from 'url';
import { spawn } from 'child_process';

const PLUGIN_DIST_DIR = path.join(os.homedir(), '.claude', 'plugins', 'memory-bank', 'dist');
const LEGACY_CLI = path.join(os.homedir(), '.claude', 'plugins', 'memory-bank', 'cli', 'memory-bank.js');

const args = process.argv.slice(2);
const skipSummaries = args.includes('--skip-summaries');
const relabelOnly = args.includes('--relabel-only');

// ---- singleton lock (ported verbatim from plugins/memory-bank/dist/sync-cli.js:60-104) ----
// Same lock directory as the plugin's own CLI, so the two implementations
// still mutually exclude each other if both are ever triggered.
const __lockDir = path.join(os.homedir(), '.claude', 'run-locks', 'memory-bank-sync.lock');
const __pidFile = path.join(__lockDir, 'pid');

function __pidAlive(pid) {
    try {
        process.kill(pid, 0);
        return true;
    }
    catch (e) {
        return !!e && e.code === 'EPERM';
    }
}

function __acquireLock() {
    try {
        // 2026-09-25 (mac): parent ~/.claude/run-locks may not exist on a fresh machine;
        // without it every mkdir(recursive:false) fails and sync is skipped forever.
        fs.mkdirSync(path.dirname(__lockDir), { recursive: true });
        fs.mkdirSync(__lockDir, { recursive: false });
    }
    catch {
        let holder = NaN;
        try {
            holder = parseInt(fs.readFileSync(__pidFile, 'utf8').trim(), 10);
        }
        catch { }
        if (Number.isFinite(holder) && __pidAlive(holder))
            return false;
        try {
            fs.rmSync(__lockDir, { recursive: true, force: true });
            fs.mkdirSync(__lockDir, { recursive: false });
        }
        catch {
            return false;
        }
    }
    try {
        fs.writeFileSync(__pidFile, String(process.pid));
    }
    catch { }
    return true;
}

if (!__acquireLock()) {
    console.log('Sync already running - skip (singleton lock)');
    process.exit(0);
}
process.on('exit', () => {
    try {
        fs.rmSync(__lockDir, { recursive: true, force: true });
    }
    catch { }
});

// ---- fallback: if the plugin's dist/ modules can't be imported (e.g. an
// upstream restructure), degrade to today's local-only behaviour instead of
// failing silently. Reuses the exact command memory-bank-sync-invisible.vbs
// used before the repoint: node <plugin>/cli/memory-bank.js sync.
async function fallbackToLegacyCli(reason) {
    console.error('memory-bank-sync-multi: falling back to legacy single-source CLI.');
    console.error(`Reason: ${reason}`);
    await new Promise((resolve, reject) => {
        const child = spawn(process.execPath, [LEGACY_CLI, 'sync'], { stdio: 'inherit' });
        child.on('exit', (code) => resolve(code));
        child.on('error', (err) => reject(err));
    });
}

// ---- self-healing relabel pass -------------------------------------------
// Root cause this guards against: any indexing path that bypasses
// syncConversations() (e.g. dist/index-cli.js index-all, which is also what
// runs on any unrecognized index-cli argument) writes coding_agent =
// 'claude-code' for every row it (re)indexes, because dist/indexer.js never
// threads a codingAgent through to insertExchange(). Since the exchange id is
// derived from the archive path, INSERT OR REPLACE silently clobbers the
// correct label for rows that actually belong to another registered source.
// This pass detects and repairs that drift after every sync, independent of
// how the row got mislabeled.
const DEFAULT_CODING_AGENT = 'claude-code';

/** Recursively collect *.jsonl basenames under dir. Missing dirs -> empty set. */
function collectJsonlBasenames(dir) {
    const basenames = new Set();
    function walk(d) {
        let entries;
        try {
            entries = fs.readdirSync(d, { withFileTypes: true });
        }
        catch {
            return; // unreadable/missing dir - treat as contributing no files
        }
        for (const entry of entries) {
            const full = path.join(d, entry.name);
            if (entry.isDirectory()) {
                walk(full);
            }
            else if (entry.isFile() && entry.name.toLowerCase().endsWith('.jsonl')) {
                basenames.add(entry.name);
            }
        }
    }
    walk(dir);
    return basenames;
}

/**
 * Relabel exchanges (and, if reliably mappable, facts) whose coding_agent
 * drifted away from the source they actually belong to. Never throws - all
 * failures are caught, logged, and treated as "nothing corrected" so this
 * can never fail the sync or crash the hook.
 */
async function relabelMisattributedRows(sources) {
    const nonDefaultSources = sources.filter(s => s.name !== DEFAULT_CODING_AGENT);
    if (nonDefaultSources.length === 0) {
        console.log('\nRelabel pass: no non-default agent sources registered - nothing to check.');
        return;
    }
    let initDatabase;
    try {
        ({ initDatabase } = await import(pathToFileURL(path.join(PLUGIN_DIST_DIR, 'db.js')).href));
    }
    catch (err) {
        console.error('memory-bank-sync-multi: relabel pass skipped - failed to import dist/db.js:', err instanceof Error ? err.message : err);
        return;
    }
    let db;
    try {
        db = initDatabase();
    }
    catch (err) {
        console.error('memory-bank-sync-multi: relabel pass skipped - failed to open database:', err instanceof Error ? err.message : err);
        return;
    }
    try {
        console.log('\nRunning self-healing relabel pass...');
        // basename -> set of source names whose sourceDir contains that basename.
        const perSourceBasenames = new Map();
        const basenameOwners = new Map();
        for (const source of nonDefaultSources) {
            const basenames = collectJsonlBasenames(source.sourceDir);
            perSourceBasenames.set(source.name, basenames);
            for (const basename of basenames) {
                if (!basenameOwners.has(basename))
                    basenameOwners.set(basename, new Set());
                basenameOwners.get(basename).add(source.name);
            }
        }
        // Deterministic collision handling: a basename owned by >1 source is
        // ambiguous - never guess, leave those rows untouched, warn loudly.
        const collided = new Set();
        for (const [basename, owners] of basenameOwners) {
            if (owners.size > 1) {
                collided.add(basename);
                console.warn(`memory-bank-sync-multi: relabel collision - basename "${basename}" appears under sources [${[...owners].join(', ')}]; leaving matching rows untouched.`);
            }
        }
        for (const source of nonDefaultSources) {
            const basenames = perSourceBasenames.get(source.name);
            const targets = new Set([...basenames].filter(b => !collided.has(b)));
            let corrected = 0;
            if (targets.size > 0) {
                try {
                    const relabelForSource = db.transaction((agentName) => {
                        // IS NOT is SQLite's null-safe inequality, so this also catches
                        // any legacy NULL coding_agent rows without a separate clause.
                        const mismatched = db.prepare(`SELECT id, archive_path FROM exchanges WHERE coding_agent IS NOT ?`).all(agentName);
                        const updateStmt = db.prepare(`UPDATE exchanges SET coding_agent = ? WHERE id = ?`);
                        let n = 0;
                        for (const row of mismatched) {
                            const basename = path.basename(row.archive_path);
                            if (targets.has(basename)) {
                                updateStmt.run(agentName, row.id);
                                n++;
                            }
                        }
                        return n;
                    });
                    corrected = relabelForSource(source.name);
                }
                catch (err) {
                    console.error(`memory-bank-sync-multi: relabel pass failed for source [${source.name}]:`, err instanceof Error ? err.message : err);
                    corrected = 0;
                }
            }
            console.log(`relabeled ${corrected} exchanges for ${source.name}`);
        }
        // facts table: only relabel if we can reliably map a fact to a single
        // archive_path. facts.source_exchange_ids is a JSON array and, once a
        // fact has been through consolidation, routinely spans MULTIPLE
        // exchanges - which can themselves belong to different sources. There
        // is no single archive_path per fact in that case, so guessing would
        // risk mislabeling. Skip and say so rather than guess.
        try {
            const factColumns = db.prepare(`PRAGMA table_info(facts)`).all();
            const hasCodingAgentColumn = factColumns.some(c => c.name === 'coding_agent');
            if (!hasCodingAgentColumn) {
                // absent - nothing to report, this DB predates the column.
            }
            else {
                console.log('facts: coding_agent column present, but source_exchange_ids maps each fact to potentially multiple exchanges/sources (consolidation) with no single reliable archive_path - skipping facts relabel rather than guessing.');
            }
        }
        catch (err) {
            console.error('memory-bank-sync-multi: relabel pass - facts table check failed (skipping facts):', err instanceof Error ? err.message : err);
        }
    }
    catch (err) {
        console.error('memory-bank-sync-multi: relabel pass failed:', err instanceof Error ? err.message : err);
    }
    finally {
        try {
            db.close();
        }
        catch { }
    }
}

async function main() {
    let syncConversations;
    let getAgentSources;
    let getArchiveDir;
    try {
        ({ syncConversations } = await import(pathToFileURL(path.join(PLUGIN_DIST_DIR, 'sync.js')).href));
        ({ getAgentSources, getArchiveDir } = await import(pathToFileURL(path.join(PLUGIN_DIST_DIR, 'paths.js')).href));
    }
    catch (err) {
        console.error('memory-bank-sync-multi: failed to import plugin dist modules:', err instanceof Error ? err.message : err);
        await fallbackToLegacyCli('import of plugin dist/sync.js or dist/paths.js failed');
        return;
    }

    if (relabelOnly) {
        const sources = getAgentSources();
        await relabelMisattributedRows(sources);
        return;
    }

    const destDir = getArchiveDir();
    const sources = getAgentSources(); // native order: local claude-code first, extras after (load-bearing for mtime skip logic)
    const opts = { skipSummaries };

    console.log('Syncing conversations from all registered agent sources...');
    console.log(`Destination: ${destDir}\n`);

    const total = { copied: 0, skipped: 0, indexed: 0, summarized: 0, errors: [] };

    for (const s of sources) {
        console.log(`Source [${s.name}]: ${s.sourceDir}`);
        try {
            const result = await syncConversations(s.sourceDir, destDir, { codingAgent: s.name, ...opts });
            total.copied += result.copied;
            total.skipped += result.skipped;
            total.indexed += result.indexed;
            total.summarized += result.summarized;
            total.errors.push(...result.errors);
        }
        catch (error) {
            console.error(`  Error syncing source [${s.name}]:`, error);
            total.errors.push({
                file: s.sourceDir,
                error: error instanceof Error ? error.message : String(error)
            });
        }
    }

    console.log(`\n✅ Sync complete!`);
    console.log(`  Copied: ${total.copied}`);
    console.log(`  Skipped: ${total.skipped}`);
    console.log(`  Indexed: ${total.indexed}`);
    console.log(`  Summarized: ${total.summarized}`);
    if (total.errors.length > 0) {
        console.log(`\n⚠️  Errors: ${total.errors.length}`);
        total.errors.forEach(err => console.log(`  ${err.file}: ${err.error}`));
    }

    // Self-healing pass runs after the sync loop unconditionally. It guards
    // itself internally (try/catch around every step) so a failure here can
    // never fail the sync that already succeeded above.
    try {
        await relabelMisattributedRows(sources);
    }
    catch (err) {
        console.error('memory-bank-sync-multi: relabel pass threw unexpectedly (ignored):', err instanceof Error ? err.message : err);
    }
}

main().catch(error => {
    console.error('Error syncing:', error);
    process.exit(1);
});
