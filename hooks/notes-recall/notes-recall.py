#!/usr/bin/env python3
"""notes-recall — UserPromptSubmit hook (2026-10-30).

BM25 over the full text of lessons/ wip/ refs/ and injects up to 3 paths whose
score clears a noise floor. Replaces the graphify-recall experiment: on a
20-prompt benchmark (graphify-out/.recall-bench/) node-label search over the
graph hit 4/20, lessons-recall 8/20, full-body BM25 15/20 — so the graph is
not in this path. Pure stdlib, fail-open, ~50 ms per prompt.

Index cache: graphify-out/.notes-recall-index.json, rebuilt when any indexed
file's mtime or the file set changes.
"""
from __future__ import annotations

import json
import math
import re
import sys
import time
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
CACHE = ROOT / "graphify-out" / ".notes-recall-index.json"
LOG = ROOT / "graphify-out" / ".notes-recall-log.jsonl"

_ASCII_RE = re.compile(r"[A-Za-z][A-Za-z0-9]+")
_HANGUL_RE = re.compile(r"[가-힣]{2,}")
_CAMEL_RE = re.compile(r"(?<=[a-z])(?=[A-Z])|(?<=[A-Z])(?=[A-Z][a-z])")
_STOP = frozenset({
    "the", "and", "for", "with", "from", "this", "that", "into", "are", "was",
    "but", "not", "all", "any", "can", "has", "had", "use", "get", "set", "new",
    "via", "out", "off", "def", "var", "let", "const", "import", "return",
    "class", "function", "file", "files", "md", "claude",
})


def tokenize(text: str) -> list[str]:
    out: list[str] = []
    for p in _ASCII_RE.findall(text or ""):
        for sub in _CAMEL_RE.split(p):
            for s in sub.split("_"):
                s = s.lower()
                if len(s) >= 3 and s not in _STOP:
                    out.append(s)
    for h in _HANGUL_RE.findall(text or ""):
        out.append(h)
        if len(h) >= 3:  # bigrams catch particles/endings glued to the word
            out.extend(h[i:i + 2] for i in range(len(h) - 1))
    return out


def corpus_files() -> list[Path]:
    return [p for d in DIRS for p in sorted((ROOT / d).glob("*.md"))]


def build_index(files: list[Path]) -> dict:
    docs = []
    for p in files:
        try:
            text = p.read_text(encoding="utf-8", errors="replace")
        except Exception:
            continue
        tf = Counter(tokenize(text))
        first = next((l for l in text.split("\n") if l.strip()), "")
        title = re.sub(r"^#+\s*", "", first).strip()[:100]
        docs.append({"f": p.relative_to(ROOT).as_posix(), "title": title,
                     "dl": sum(tf.values()), "tf": tf})
    df: Counter = Counter()
    for d in docs:
        df.update(d["tf"].keys())
    n = len(docs)
    idx = {"sig": _sig(files), "n": n,
           "avgdl": (sum(d["dl"] for d in docs) / n) if n else 1.0,
           "idf": {t: math.log(1 + (n - c + 0.5) / (c + 0.5)) for t, c in df.items()},
           "docs": docs}
    try:
        CACHE.write_text(json.dumps(idx, ensure_ascii=False), encoding="utf-8")
    except Exception:
        pass
    return idx


def _sig(files: list[Path]) -> str:
    return str(sum(int(p.stat().st_mtime) for p in files)) + ":" + str(len(files))


def load_index() -> dict:
    files = corpus_files()
    if CACHE.exists():
        try:
            idx = json.loads(CACHE.read_text(encoding="utf-8"))
            if idx.get("sig") == _sig(files):
                return idx
        except Exception:
            pass
    return build_index(files)


def search(idx: dict, prompt: str) -> list[dict]:
    qt = set(tokenize(prompt))
    if not qt:
        return []
    idf, avgdl = idx["idf"], idx["avgdl"]
    scored = []
    for d in idx["docs"]:
        tf, dl = d["tf"], d["dl"]
        s = 0.0
        for t in qt:
            if t in tf:
                f = tf[t]
                s += idf.get(t, 0.0) * f * (K1 + 1) / (f + K1 * (1 - B + B * dl / avgdl))
        if s >= MIN_SCORE:
            scored.append((s, d))
    scored.sort(key=lambda x: -x[0])
    return [{"path": d["f"], "title": d["title"], "score": round(s, 1)} for s, d in scored[:TOP_K]]


def main() -> None:
    try:
        payload = json.loads(sys.stdin.read() or "{}")
    except Exception:
        payload = {}
    prompt = (payload.get("prompt") or "").strip()
    if len(prompt) < MIN_PROMPT_CHARS or prompt.startswith("/"):
        return
    t0 = time.time()
    hits = search(load_index(), prompt)
    ms = int((time.time() - t0) * 1000)
    try:
        with LOG.open("a", encoding="utf-8") as f:
            f.write(json.dumps({"ts": int(t0), "ms": ms, "prompt": prompt[:80],
                                "hits": hits}, ensure_ascii=False) + "\n")
    except Exception:
        pass
    if not hits:
        return
    lines = [f"- {h['path']} — {h['title']} ({h['score']})" for h in hits]
    ctx = ("[notes-recall] 본문 검색 점수가 높은 노트(괄호는 BM25 점수, 단어 겹침 기준이라 무관한 것도 섞인다):\n"
           + "\n".join(lines))
    print(json.dumps({"hookSpecificOutput": {
        "hookEventName": "UserPromptSubmit", "additionalContext": ctx}},
        ensure_ascii=False))


# ---- tunables (one place) ---------------------------------------------------
DIRS = ("lessons", "wip", "refs")   # folders under claude-shared to index
MIN_SCORE = 20.0        # BM25 floor; 2026-11-20: 15→20 keeps bench hit@3 13/20 (min truth 20.6), live inject rate 69%→53%
TOP_K = 3
MIN_PROMPT_CHARS = 6
K1, B = 1.2, 0.75       # BM25 constants


if __name__ == "__main__":
    try:
        main()
    except Exception:
        pass  # fail-open
    sys.exit(0)
