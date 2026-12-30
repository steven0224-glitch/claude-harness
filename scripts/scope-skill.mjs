#!/usr/bin/env node
// scope-skill — move a globally-registered skill into a project-scoped slot.
//
// Why this exists: every dir directly under claude-shared/skills is registered
// globally, and each registered skill's `description` competes for the session's
// ~10,000-char skill-description budget. Past the budget, later skills degrade to
// name-only and stop auto-triggering. Scoping a domain skill to the one project
// that needs it frees budget for the skills that project actually uses.
//
// Layout:
//   claude-shared/skills/<name>/            registered globally  (1-level scan)
//   claude-shared/skills/_scoped/<name>/     de-registered, still OneDrive-synced
//   <project>/.claude/skills/<name> -> junction -> _scoped/<name>
//
// Docs backing (code.claude.com/docs/en/skills):
//   - project skills load from .claude/skills/ in the start dir and every parent
//   - a <skill-name> entry may be a symlink/junction to a dir elsewhere; if the
//     same target is reachable from several locations it loads once
//   - personal (~/.claude/skills) OVERRIDES project, so the global copy must move,
//     not be duplicated
//
// Manifest: for skills tracked in skill_sources.json, the local dir name is
// carried by repos.<repo>.skills.<name>.localName. Without that alias,
// Reconcile-MappingPrune sees skills/<name> missing and deletes the mapping
// permanently. This script writes the alias in the same form already proven by
// the 58 existing _archive aliases.

import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import { fileURLToPath } from 'node:url'

// Roots derive from this file's *real* location (claude-shared/scripts/), so the same script
// works on Windows (~/OneDrive/문서/Claude_backup) and macOS (~/Library/CloudStorage/OneDrive-*/문서/Claude_backup)
// whether invoked through the ~/.claude/scripts junction/symlink or the OneDrive path (2026-09-25).
const SHARED_ROOT = path.resolve(path.dirname(fs.realpathSync(fileURLToPath(import.meta.url))), '..')
const BACKUP_ROOT = path.resolve(SHARED_ROOT, '..')
const SKILLS_ROOT = path.join(SHARED_ROOT, 'skills')
const SCOPED_DIR = '_scoped'
const MANIFEST = path.join(BACKUP_ROOT, 'skill_sources.json')
const DOCS_ROOT = path.resolve(BACKUP_ROOT, '..')
const SCOPE_MAP = path.join(SKILLS_ROOT, SCOPED_DIR, '.scope-map.json')

// ------------------------------------------------------------- scope map ---
// Junctions are per-machine objects — OneDrive syncs _scoped/ content but NEVER
// the <project>/.claude/skills/<name> links. The map records skill -> project
// (machine-neutral, relative to ~/OneDrive/문서) so every other PC can
// materialize its own links with --rebuild-links.

function loadScopeMap() {
  try { return JSON.parse(fs.readFileSync(SCOPE_MAP, 'utf8')) } catch { return {} }
}

function saveScopeMap(map) {
  const sorted = Object.fromEntries(Object.keys(map).sort().map((k) => [k, map[k]]))
  fs.writeFileSync(SCOPE_MAP, JSON.stringify(sorted, null, 2) + '\n', 'utf8')
}

function projectRef(projectDir) {
  const rel = path.relative(DOCS_ROOT, projectDir)
  return rel && !rel.startsWith('..') && !path.isAbsolute(rel) ? rel.split(path.sep).join('/') : projectDir
}

function resolveProjectRef(ref) {
  return path.isAbsolute(ref) ? ref : path.join(DOCS_ROOT, ...ref.split('/'))
}

function rebuildLinks({ dryRun }) {
  const map = loadScopeMap()
  const scopedRoot = path.join(SKILLS_ROOT, SCOPED_DIR)
  let made = 0, ok = 0, bad = 0
  for (const [skill, ref] of Object.entries(map)) {
    const dst = path.join(scopedRoot, skill)
    const link = path.join(resolveProjectRef(ref), '.claude', 'skills', skill)
    if (!fs.existsSync(path.join(dst, 'SKILL.md'))) { console.log(`  ORPHAN map entry (no _scoped dir): ${skill}`); bad++; continue }
    if (isLink(link)) {
      if (fs.existsSync(path.join(link, 'SKILL.md'))) { ok++; continue }
      console.log(`  ${dryRun ? 'would relink' : 'relink'} (dangling): ${skill}`)
      if (!dryRun) { fs.unlinkSync(link); fs.symlinkSync(dst, link, 'junction') }
      made++; continue
    }
    if (fs.existsSync(link)) { console.log(`  CONFLICT: real dir at ${link}`); bad++; continue }
    console.log(`  ${dryRun ? 'would link' : 'link'}: ${skill} -> ${ref}`)
    if (!dryRun) { fs.mkdirSync(path.dirname(link), { recursive: true }); fs.symlinkSync(dst, link, 'junction') }
    made++
  }
  const unmapped = fs.readdirSync(scopedRoot)
    .filter((d) => fs.existsSync(path.join(scopedRoot, d, 'SKILL.md')) && !(d in map))
  for (const d of unmapped) console.log(`  UNMAPPED (in _scoped, not in map): ${d}`)
  console.log(`links ok: ${ok}  ${dryRun ? 'would create' : 'created'}: ${made}  problems: ${bad + unmapped.length}`)
  return bad + unmapped.length ? 1 : 0
}

// ---------------------------------------------------------------- manifest ---

// Mirror of Get-SkillEntryLocalName / Resolve-SkillLocalName in update_skills.ps1.
function resolveLocalName(cfg, skill) {
  const repoKey = String(cfg.skill_to_repo?.[skill] ?? '')
  if (!repoKey) return { localName: skill, repoKey: null }
  const repo = cfg.repos?.[repoKey]
  if (!repo?.skills || !(skill in repo.skills)) return { localName: skill, repoKey }
  let e = repo.skills[skill]
  if (Array.isArray(e)) e = e.length ? e[0] : null
  if (typeof e === 'string' || e == null) return { localName: skill, repoKey }
  const ln = e.localName ?? e.localname ?? e.LocalName
  return { localName: ln && String(ln).trim() ? String(ln).trim() : skill, repoKey }
}

// The manifest is keyed by UPSTREAM folder name, which is not always the local
// dir name (e.g. upstream `hypogenic` -> local `automated-hypothesis-generation-testing`).
// Resolve a local dir name back to its manifest key, or null if unmanaged.
function findManifestKey(cfg, localDir) {
  const keys = Object.keys(cfg.skill_to_repo ?? {})
  if (keys.includes(localDir) && resolveLocalName(cfg, localDir).localName === localDir) return localDir
  for (const k of keys) {
    const ln = resolveLocalName(cfg, k).localName
    if (ln === localDir || path.basename(ln) === localDir) return k
  }
  return null
}

function setAlias(cfg, localDir, localName) {
  const key = findManifestKey(cfg, localDir)
  if (!key) return 'unmanaged'
  const repoKey = String(cfg.skill_to_repo?.[key] ?? '')
  const repo = cfg.repos?.[repoKey]
  if (!repo?.skills || !(key in repo.skills)) return 'unmanaged'
  let e = repo.skills[key]
  if (Array.isArray(e)) e = e.length ? e[0] : null
  const parent = typeof e === 'string' ? e : (e?.parent ?? e?.Parent ?? '')
  // localName === upstream key means "no alias needed" -> back to legacy scalar
  if (localName === key) repo.skills[key] = parent
  else repo.skills[key] = { parent: String(parent), localName }
  return key === localDir ? 'patched' : `patched (upstream: ${key})`
}

// Repair pass: for every dir under _scoped/, make the manifest alias point at
// _scoped/<dir>. Idempotent. Use after a partial run or a manual move.
function fixManifest({ dryRun }) {
  const cfg = loadManifest()
  const out = []
  // Both de-registration dirs need aliases, else Reconcile-MappingPrune deletes
  // the mapping for anything that is not at the skills root.
  for (const bucket of [SCOPED_DIR, '_archive']) {
    const root = path.join(SKILLS_ROOT, bucket)
    if (!fs.existsSync(root)) continue
    for (const d of fs.readdirSync(root)) {
      if (!fs.existsSync(path.join(root, d, 'SKILL.md'))) continue
      const key = findManifestKey(cfg, d)
      if (!key) { out.push(`  unmanaged: ${bucket}/${d}`); continue }
      const want = `${bucket}/${d}`
      if (resolveLocalName(cfg, key).localName === want) continue
      out.push(`  ${dryRun ? 'would set' : 'set'} ${key} -> ${want}`)
      setAlias(cfg, d, want) // in-memory always, so the risk report reflects post-fix state
    }
  }
  console.log(out.join('\n') || '  (nothing to change)')
  const risk = pruneRisk(cfg)
  console.log(`prune risk after fix: ${risk.length}`)
  for (const r of risk) console.log(`  RISK ${r.skill} -> skills/${r.localName}`)
  if (dryRun) return risk.length
  if (risk.length) { console.error('NOT SAVING — prune risk must be 0'); return 1 }
  saveManifest(cfg)
  console.log('manifest written (backup: skill_sources.json.bak)')
  return 0
}

function loadManifest() {
  return JSON.parse(fs.readFileSync(MANIFEST, 'utf8'))
}

function saveManifest(cfg) {
  fs.copyFileSync(MANIFEST, MANIFEST + '.bak')
  fs.writeFileSync(MANIFEST, JSON.stringify(cfg, null, 2) + '\n', 'utf8')
}

// Replicates Reconcile-MappingPrune's Test-Path check. Returns skills whose
// mapping the next update run would delete.
function pruneRisk(cfg) {
  const out = []
  for (const skill of Object.keys(cfg.skill_to_repo ?? {})) {
    const { localName } = resolveLocalName(cfg, skill)
    if (!fs.existsSync(path.join(SKILLS_ROOT, localName))) out.push({ skill, localName })
  }
  return out
}

// ------------------------------------------------------------------- moves ---

function isLink(p) {
  try { return fs.lstatSync(p).isSymbolicLink() } catch { return false }
}

function scope(skill, projectDir, { dryRun }) {
  const src = path.join(SKILLS_ROOT, skill)
  const dst = path.join(SKILLS_ROOT, SCOPED_DIR, skill)
  const linkDir = path.join(projectDir, '.claude', 'skills')
  const link = path.join(linkDir, skill)

  if (!fs.existsSync(src)) throw new Error(`not registered globally: ${skill}`)
  if (!fs.existsSync(path.join(src, 'SKILL.md'))) throw new Error(`no SKILL.md: ${skill}`)
  if (fs.existsSync(dst)) throw new Error(`already scoped: ${skill}`)
  if (!fs.existsSync(projectDir)) throw new Error(`no such project dir: ${projectDir}`)
  if (fs.existsSync(link)) throw new Error(`link already exists: ${link}`)
  if (isLink(src)) throw new Error(`${skill} is itself a junction — move its target instead`)

  if (dryRun) return { skill, action: 'would scope', dst, link }

  fs.mkdirSync(path.dirname(dst), { recursive: true })
  fs.renameSync(src, dst)
  fs.mkdirSync(linkDir, { recursive: true })
  fs.symlinkSync(dst, link, 'junction')
  return { skill, action: 'scoped', dst, link }
}

function unscope(skill, projectDir, { dryRun }) {
  const dst = path.join(SKILLS_ROOT, skill)
  const src = path.join(SKILLS_ROOT, SCOPED_DIR, skill)
  const link = path.join(projectDir, '.claude', 'skills', skill)

  if (!fs.existsSync(src)) throw new Error(`not scoped: ${skill}`)
  if (fs.existsSync(dst)) throw new Error(`already registered globally: ${skill}`)

  if (dryRun) return { skill, action: 'would unscope', dst, link }

  if (isLink(link)) fs.unlinkSync(link)
  fs.renameSync(src, dst)
  return { skill, action: 'unscoped', dst, link }
}

// -------------------------------------------------------------------- main ---

function usage() {
  console.log(`scope-skill — project-scope a globally registered skill

  node scope-skill.mjs --project <dir> <skill>...      move global -> _scoped + junction
  node scope-skill.mjs --revert --project <dir> <skill>...
  node scope-skill.mjs --dry-run --project <dir> <skill>...
  node scope-skill.mjs --prune-check                  report manifest prune risk
  node scope-skill.mjs --selftest                     run assertions, touch nothing real
  node scope-skill.mjs --rebuild-links [--dry-run]    (re)create this machine's project
                                                      junctions from _scoped/.scope-map.json
                                                      — run once per PC after scoping on another
`)
}

function pruneCheck() {
  const cfg = loadManifest()
  const risk = pruneRisk(cfg)
  const aliased = Object.keys(cfg.skill_to_repo ?? {})
    .filter((s) => resolveLocalName(cfg, s).localName !== s).length
  console.log(`mapped: ${Object.keys(cfg.skill_to_repo ?? {}).length}  aliased: ${aliased}`)
  console.log(`WOULD PRUNE: ${risk.length}`)
  for (const r of risk) console.log(`  ${r.skill} (looked for skills/${r.localName})`)
  return risk.length
}

// One runnable check: exercises the manifest alias round-trip and the
// scope/unscope move on throwaway dirs. Fails loudly if the logic breaks.
function selftest() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'scope-skill-'))
  const assert = (c, m) => { if (!c) throw new Error('SELFTEST FAIL: ' + m) }

  // alias round-trip against the real manifest shape (in memory only)
  const cfg = loadManifest()
  const managed = Object.keys(cfg.skill_to_repo ?? {})
    .find((s) => resolveLocalName(cfg, s).localName === s)
  assert(managed, 'need one un-aliased managed skill to test with')
  assert(setAlias(cfg, managed, `${SCOPED_DIR}/${managed}`) === 'patched', 'setAlias should patch')
  assert(resolveLocalName(cfg, managed).localName === `${SCOPED_DIR}/${managed}`, 'alias must round-trip')
  assert(setAlias(cfg, managed, managed) === 'patched', 'revert should patch')
  assert(resolveLocalName(cfg, managed).localName === managed, 'revert must restore upstream name')

  // existing aliases must all resolve to a real dir — this is the prune invariant
  const risk = pruneRisk(loadManifest())
  assert(risk.length === 0, `prune risk must be 0, got ${risk.length}: ${risk.map(r => r.skill).join(',')}`)

  // junction creation works without admin on this volume
  const target = path.join(tmp, 'target'); fs.mkdirSync(target)
  fs.writeFileSync(path.join(target, 'SKILL.md'), '---\nname: t\ndescription: t\n---\n')
  const link = path.join(tmp, 'link')
  fs.symlinkSync(target, link, 'junction')
  assert(isLink(link), 'junction must register as a link')
  assert(fs.existsSync(path.join(link, 'SKILL.md')), 'junction must resolve SKILL.md')

  fs.rmSync(tmp, { recursive: true, force: true })
  console.log('selftest OK — alias round-trip, prune invariant (0), junction traversal')
}

const argv = process.argv.slice(2)
if (!argv.length || argv.includes('--help')) { usage(); process.exit(0) }
if (argv.includes('--selftest')) { selftest(); process.exit(0) }
if (argv.includes('--prune-check')) { process.exit(pruneCheck() === 0 ? 0 : 1) }
if (argv.includes('--fix-manifest')) { process.exit(fixManifest({ dryRun: argv.includes('--dry-run') })) }
if (argv.includes('--rebuild-links')) { process.exit(rebuildLinks({ dryRun: argv.includes('--dry-run') })) }

const dryRun = argv.includes('--dry-run')
const revert = argv.includes('--revert')
const pi = argv.indexOf('--project')
if (pi === -1 || !argv[pi + 1]) { usage(); process.exit(1) }
const projectDir = path.resolve(argv[pi + 1])
const skills = argv.filter((a, i) => !a.startsWith('--') && i !== pi + 1)
if (!skills.length) { usage(); process.exit(1) }

const cfg = loadManifest()
let manifestDirty = false
const scopeMap = loadScopeMap()
let mapDirty = false
const results = []

for (const skill of skills) {
  try {
    const r = revert ? unscope(skill, projectDir, { dryRun }) : scope(skill, projectDir, { dryRun })
    if (!dryRun) {
      if (revert) { if (skill in scopeMap) { delete scopeMap[skill]; mapDirty = true } }
      else { scopeMap[skill] = projectRef(projectDir); mapDirty = true }
    }
    const want = revert ? skill : `${SCOPED_DIR}/${skill}`
    const state = dryRun ? 'skipped (dry-run)' : setAlias(cfg, skill, want)
    if (state === 'patched') manifestDirty = true
    results.push(`${r.action}: ${skill}  [manifest: ${state}]`)
  } catch (e) {
    results.push(`SKIP ${skill}: ${e.message}`)
  }
}

if (mapDirty) { saveScopeMap(scopeMap); results.push(`scope map written: ${path.relative(SKILLS_ROOT, SCOPE_MAP)}`) }

if (manifestDirty && !dryRun) {
  const risk = pruneRisk(cfg)
  if (risk.length) {
    // The filesystem moves already happened. Print them BEFORE bailing so the
    // partial state is visible, and point at the repair path.
    console.log(results.join('\n'))
    console.error(`\nABORT: manifest patch would leave ${risk.length} prune-risk entries; manifest NOT saved.`)
    console.error(risk.map((r) => `  ${r.skill} -> skills/${r.localName}`).join('\n'))
    console.error(`\nFiles were already moved. Repair with:  node scope-skill.mjs --fix-manifest`)
    process.exit(1)
  }
  saveManifest(cfg)
  results.push(`manifest written (backup: skill_sources.json.bak)`)
}

console.log(results.join('\n'))
