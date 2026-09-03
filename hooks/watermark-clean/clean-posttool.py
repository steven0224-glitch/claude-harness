#!/usr/bin/env python3
"""PostToolUse hook: strip invisible Unicode from plaintext files just written.

Layer A only, from guillaumemeyer/watermarks-remover: zero-width chars, bidi
overrides, tag characters, private-use planes, variation selectors. Space
normalization stays OFF -- NBSP and friends are intentional typography.

Nothing visible on screen is ever changed, so this is safe to run blind on
every write. Fail-open: any error exits 0 and leaves the file alone.
"""

import json
import sys
from pathlib import Path

EXTS = {".md", ".txt", ".csv", ".tsv", ".json", ".yaml", ".yml", ".rst", ".org"}
SKIP_PARTS = {
    ".git", "node_modules", "plugins", "marketplaces",
    "skill-sources", "_vendored", "site-packages",
}
MAX_BYTES = 2 * 1024 * 1024

HERE = Path(__file__).resolve().parent
LOG = HERE / "cleaned.log"
SCRIPTS = HERE.parents[1] / "skill-sources" / "guillaumemeyer--watermarks-remover" / "service" / "scripts"


def target_path(payload):
    ti = payload.get("tool_input") or {}
    raw = ti.get("file_path") or ti.get("notebook_path")
    return Path(raw) if raw else None


def main():
    payload = json.load(sys.stdin)
    p = target_path(payload)
    if p is None or p.suffix.lower() not in EXTS:
        return
    if SKIP_PARTS & set(p.parts):
        return
    if not p.is_file() or p.stat().st_size > MAX_BYTES:
        return

    sys.path.insert(0, str(SCRIPTS))
    from text_unicode import clean_text  # noqa: E402

    original = p.read_text(encoding="utf-8", newline="")

    # A leading BOM is load-bearing for Excel-opened CSVs, so put it back.
    bom, body = ("﻿", original[1:]) if original.startswith("﻿") else ("", original)

    cleaned, stats = clean_text(body, normalize_spaces=False)
    if not stats["removed_count"]:
        return

    p.write_text(bom + cleaned, encoding="utf-8", newline="")

    detail = ", ".join(f"{k} x{v}" for k, v in sorted(stats["removed"].items()))
    line = f"cleaned: {p} -- {detail}"
    print(line, file=sys.stderr)
    with LOG.open("a", encoding="utf-8") as fh:
        fh.write(line + "\n")


if __name__ == "__main__":
    try:
        main()
    except Exception:
        pass
    sys.exit(0)
