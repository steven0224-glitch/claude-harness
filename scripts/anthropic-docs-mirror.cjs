#!/usr/bin/env node
'use strict';
// Mirror platform.claude.com prompting / test-and-evaluate / model docs as raw markdown
// (the site serves `<page>.md`), en + ko, into refs/anthropic-docs/. 2-PC: node only, no curl.
// Second source: code.claude.com (EN only, fixed CC_PAGES list) -> refs/anthropic-docs/claude-code/<page>.md,
// index rows `source: "code.claude.com"` and reported as `claude-code/<page>`.
//
//   node anthropic-docs-mirror.cjs            full mirror (en+ko) + index.json/index.md
//   node anthropic-docs-mirror.cjs --check    en only, no writes; prints changed pages vs index.json
//   node anthropic-docs-mirror.cjs --cookbook clone/pull anthropics/claude-cookbooks (local, not synced)
//                                            + write refs/anthropic-docs/cookbook-index.md
//   --notice   with --check: write ~/.claude/.pending-docs-drift.md for the SessionStart hook
//
// Page set = sitemap entries matching PAGE_RE (ko paths; en derived). Edit PAGE_RE to widen.
// claude-code set = CC_PAGES below.

const fs = require('fs');
const path = require('path');
const os = require('os');
const https = require('https');
const crypto = require('crypto');
const { execSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const OUT = path.join(ROOT, 'refs', 'anthropic-docs');
const INDEX = path.join(OUT, 'index.json');
const SITE = 'https://platform.claude.com';
const PAGE_RE = /^\/docs\/ko\/(build-with-claude\/prompt-engineering|test-and-evaluate|models\/(fable|mythos|opus|sonnet|haiku)-[0-9-]+)\//;
const CC_SITE = 'https://code.claude.com';
const CC_PREFIX = 'claude-code/';
const CC_PAGES = ['hooks', 'hooks-guide', 'sub-agents', 'model-config', 'env-vars', 'skills', 'settings', 'memory', 'costs',
  // 2026-11-20: settings keys moved to settings-reference; rest = pages this desktop-only setup touches.
  'settings-reference', 'permissions', 'best-practices', 'how-claude-code-works', 'context-window', 'prompt-caching',
  'commands', 'output-styles', 'desktop', 'desktop-scheduled-tasks'];
const COOKBOOK_DIR = path.join(os.homedir(), '.claude', 'skill-sources', 'claude-cookbooks');
const NOTICE = path.join(os.homedir(), '.claude', '.pending-docs-drift.md');
const CONCURRENCY = 6;

function get(url, hops = 0) {
  return new Promise((resolve, reject) => {
    https.get(url, { headers: { 'user-agent': 'claude-shared-docs-mirror' } }, (res) => {
      if ([301, 302, 307, 308].includes(res.statusCode) && res.headers.location && hops < 3) {
        res.resume();
        return resolve(get(new URL(res.headers.location, url).href, hops + 1));
      }
      if (res.statusCode !== 200) { res.resume(); return reject(new Error(`${res.statusCode} ${url}`)); }
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    }).on('error', reject);
  });
}

async function pool(items, fn) {
  const out = new Array(items.length);
  let i = 0;
  await Promise.all(Array.from({ length: CONCURRENCY }, async () => {
    while (i < items.length) { const k = i++; out[k] = await fn(items[k], k); }
  }));
  return out;
}

const sha = (s) => crypto.createHash('sha256').update(s).digest('hex').slice(0, 16);

async function pageList() {
  const xml = await get(`${SITE}/sitemap.xml`);
  const paths = new Set();
  for (const m of xml.matchAll(/<loc>https:\/\/platform\.claude\.com(\/docs\/ko\/[^<]+)<\/loc>/g)) {
    if (PAGE_RE.test(m[1])) paths.add(m[1].replace(/^\/docs\/ko\//, ''));
  }
  return [...paths].sort();
}

async function fetchPage(rel, lang) {
  const cc = rel.startsWith(CC_PREFIX);
  const md = await get(cc ? `${CC_SITE}/docs/en/${rel.slice(CC_PREFIX.length)}.md` : `${SITE}/docs/${lang}/${rel}.md`);
  if (/^\s*<!DOCTYPE html/i.test(md)) throw new Error(`html, not md: ${lang}/${rel}`);
  return md;
}

function readIndex() { try { return JSON.parse(fs.readFileSync(INDEX, 'utf8')); } catch (_) { return null; } }

async function mirror() {
  const pages = await pageList();
  const rows = await pool(pages, async (rel) => {
    const row = { path: rel };
    for (const lang of ['en', 'ko']) {
      try {
        const md = await fetchPage(rel, lang);
        const f = path.join(OUT, lang, `${rel}.md`);
        fs.mkdirSync(path.dirname(f), { recursive: true });
        fs.writeFileSync(f, md);
        row[lang] = { sha: sha(md), bytes: Buffer.byteLength(md) };
      } catch (e) { row[lang] = { error: e.message }; }
    }
    row.source = 'platform.claude.com';
    return row;
  });
  const ccRows = await pool(CC_PAGES, async (page) => {
    const row = { path: page, source: 'code.claude.com' };
    try {
      const md = await fetchPage(CC_PREFIX + page, 'en');
      const f = path.join(OUT, 'claude-code', `${page}.md`);
      fs.mkdirSync(path.dirname(f), { recursive: true });
      fs.writeFileSync(f, md);
      row.en = { sha: sha(md), bytes: Buffer.byteLength(md) };
    } catch (e) { row.en = { error: e.message }; }
    return row;
  });
  const index = { fetched_at: new Date().toISOString(), site: SITE, pages: [...rows, ...ccRows] };
  fs.writeFileSync(INDEX, JSON.stringify(index, null, 1));
  const lines = [
    '# anthropic-docs mirror', '',
    `출처 ${SITE}/docs/{en,ko}/<path>.md · 갱신 ${index.fetched_at.slice(0, 10)} · 재실행 \`node scripts/anthropic-docs-mirror.cjs\``,
    '드리프트 감시: `hooks/docs-drift.cjs` (SessionStart, 7일 간격, EN 해시 비교). cookbook: `--cookbook` → `cookbook-index.md`.', '',
    '| path | en | ko |', '|---|---|---|',
    ...rows.map((r) => `| ${r.path} | ${r.en.error ? '✗ ' + r.en.error : r.en.bytes} | ${r.ko.error ? '✗ ' + r.ko.error : r.ko.bytes} |`),
    '', `## claude-code (${CC_SITE}/docs/en/<page>.md, EN only → \`claude-code/<page>.md\`)`, '',
    '| path | en |', '|---|---|',
    ...ccRows.map((r) => `| ${r.path} | ${r.en.error ? '✗ ' + r.en.error : r.en.bytes} |`),
  ];
  fs.writeFileSync(path.join(OUT, 'index.md'), lines.join('\n') + '\n');
  const bad = rows.filter((r) => r.en.error || r.ko.error).length + ccRows.filter((r) => r.en.error).length;
  console.log(`mirrored ${rows.length} platform + ${ccRows.length} claude-code pages (${bad} with errors) → ${OUT}`);
  return bad ? 1 : 0;
}

async function check({ notice }) {
  const prev = readIndex();
  if (!prev) { console.error('no index.json — run full mirror first'); return 2; }
  const known = new Map(prev.pages.map((p) => [p.source === 'code.claude.com' ? CC_PREFIX + p.path : p.path, p.en && p.en.sha]));
  const pages = [...await pageList(), ...CC_PAGES.map((p) => CC_PREFIX + p)];
  const changed = [];
  const added = pages.filter((p) => !known.has(p));
  const removed = [...known.keys()].filter((p) => !pages.includes(p));
  await pool(pages.filter((p) => known.has(p)), async (rel) => {
    try { if (sha(await fetchPage(rel, 'en')) !== known.get(rel)) changed.push(rel); } catch (e) { changed.push(`${rel} (${e.message})`); }
  });
  const total = changed.length + added.length + removed.length;
  const report = [
    ...changed.map((p) => `- changed: ${p}`),
    ...added.map((p) => `- added: ${p}`),
    ...removed.map((p) => `- removed: ${p}`),
  ].join('\n');
  console.log(total ? report : `no drift (${pages.length} pages, mirror ${prev.fetched_at.slice(0, 10)})`);
  if (notice && total) {
    fs.writeFileSync(NOTICE, `mirror ${prev.fetched_at.slice(0, 10)} 대비 ${total}건 (${new Date().toISOString().slice(0, 10)} 확인)\n${report}\n`);
  }
  return 0;
}

function cookbook() {
  const run = (cmd, cwd) => execSync(cmd, { cwd, stdio: 'pipe', encoding: 'utf8' });
  if (fs.existsSync(path.join(COOKBOOK_DIR, '.git'))) run('git pull --ff-only --depth 1', COOKBOOK_DIR);
  else {
    fs.mkdirSync(path.dirname(COOKBOOK_DIR), { recursive: true });
    run(`git clone --depth 1 https://github.com/anthropics/claude-cookbooks "${COOKBOOK_DIR}"`);
  }
  const head = run('git rev-parse --short HEAD', COOKBOOK_DIR).trim();
  const date = run('git log -1 --format=%cs', COOKBOOK_DIR).trim();
  const entries = [];
  const walk = (dir) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      if (e.name.startsWith('.') || /^(node_modules|data|assets|images|img|scripts|tests?)$/.test(e.name)) continue;
      const p = path.join(dir, e.name);
      if (e.isDirectory()) walk(p);
      else if (/\.(ipynb|md)$/i.test(e.name) && !/^(readme|contributing|license|changelog)/i.test(e.name)) {
        entries.push({ rel: path.relative(COOKBOOK_DIR, p), title: titleOf(p) });
      }
    }
  };
  const titleOf = (p) => {
    try {
      let text = fs.readFileSync(p, 'utf8');
      if (p.endsWith('.ipynb')) {
        const nb = JSON.parse(text);
        const cell = (nb.cells || []).find((c) => c.cell_type === 'markdown');
        text = cell ? [].concat(cell.source).join('') : '';
      }
      const m = text.match(/^#\s+(.+)$/m);
      return m ? m[1].trim() : '';
    } catch (_) { return ''; }
  };
  walk(COOKBOOK_DIR);
  entries.sort((a, b) => a.rel.localeCompare(b.rel));
  const byDir = {};
  for (const e of entries) (byDir[path.dirname(e.rel)] ||= []).push(e);
  const lines = [
    '# claude-cookbooks index', '',
    `로컬 clone \`~/.claude/skill-sources/claude-cookbooks\` (OneDrive 미동기화 — 각 PC에서 \`node scripts/anthropic-docs-mirror.cjs --cookbook\`) · HEAD ${head} ${date} · ${entries.length}개 · 사이트 https://platform.claude.com/cookbook`,
    '',
  ];
  for (const dir of Object.keys(byDir).sort()) {
    lines.push(`## ${dir}`);
    for (const e of byDir[dir]) lines.push(`- \`${e.rel}\`${e.title ? ' — ' + e.title : ''}`);
    lines.push('');
  }
  fs.mkdirSync(OUT, { recursive: true });
  fs.writeFileSync(path.join(OUT, 'cookbook-index.md'), lines.join('\n'));
  console.log(`cookbook ${head} (${date}): ${entries.length} entries → cookbook-index.md`);
  return 0;
}

async function main() {
  const a = process.argv.slice(2);
  if (a.includes('--cookbook')) return cookbook();
  if (a.includes('--check')) return check({ notice: a.includes('--notice') });
  return mirror();
}

main().then((code) => process.exit(code || 0), (e) => { console.error(e.message); process.exit(1); });
