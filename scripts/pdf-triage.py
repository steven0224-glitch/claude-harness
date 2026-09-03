# -*- coding: utf-8 -*-
"""pdf-triage — classify a PDF and route it to the right extractor.

Standing PDF triage tool. Uses firecrawl/pdf-inspector (Rust, ~0.1s) to detect
whether a PDF is text-based or scanned, then recommends / runs the right engine:

    text_based, no OCR needed  -> pymupdf4llm (quality) | pdf-inspector (--fast)
    any page needs OCR         -> flagged (OCR path is NOT auto-run: Tesseract
                                  may be absent). Handle via pymupdf4llm force_ocr
                                  or Claude's native visual Read.

Why this exists (measured 2026-07): pdf-inspector extracts in 0.2-1.4s vs
pymupdf4llm 7-61s, and uniquely classifies scan-vs-text + lists pages_needing_ocr.
But on hard 2-column/sidebar layouts pdf-inspector scrambles reading order
(mis-detects the abstract as a table), while pymupdf4llm reconstructs it well.
So: pdf-inspector = triage + speed; pymupdf4llm = quality text for real papers.

Usage:
    python pdf-triage.py <pdf-or-dir> [--json] [--extract] [--fast]

    <pdf-or-dir>  a .pdf file, or a directory (recurses for *.pdf)
    --json        machine-readable output (list of decisions)
    --extract     write <name>.md next to each text-route PDF (skips OCR-route)
    --fast        use pdf-inspector for extraction instead of pymupdf4llm

Exit code 0 always (advisory tool). Missing deps degrade to a hint, not a crash.
"""
import os
import sys
import json as _json

try:
    import pdf_inspector as _pi
except Exception:
    _pi = None


def classify(path):
    """Return a routing decision dict for one PDF (no extraction)."""
    if _pi is None:
        return {"file": path, "error": "pdf-inspector not installed "
                "(pip install pdf-inspector)"}
    try:
        c = _pi.classify_pdf(path)
    except Exception as e:
        return {"file": path, "error": "%s: %s" % (type(e).__name__, e)}

    ocr_pages = list(getattr(c, "pages_needing_ocr", []) or [])
    pdf_type = getattr(c, "pdf_type", "?")
    needs_ocr = bool(ocr_pages) or pdf_type in ("scanned", "image_based")

    if not needs_ocr and pdf_type == "text_based":
        route, engine = "text", "pdf-inspector"  # engine set by caller flags
    elif ocr_pages and pdf_type == "text_based":
        route, engine = "mixed-ocr", "pymupdf4llm+ocr"
    else:  # scanned / image_based / mixed
        route, engine = "ocr", "ocr-or-visual-read"

    return {
        "file": path,
        "type": pdf_type,
        "confidence": round(float(getattr(c, "confidence", 0.0)), 3),
        "pages": int(getattr(c, "page_count", 0)),
        "ocr_pages": ocr_pages,
        "route": route,
        "engine": engine,
    }


def _md_via_inspector(path):
    res = _pi.process_pdf(path)
    if isinstance(res, str):
        return res
    for attr in ("markdown", "text"):
        v = getattr(res, attr, None)
        if isinstance(v, str):
            return v
    pages = getattr(res, "pages", None)
    if isinstance(pages, (list, tuple)):
        parts = []
        for pg in pages:
            if isinstance(pg, str):
                parts.append(pg)
            else:
                for pa in ("markdown", "text", "content"):
                    if hasattr(pg, pa):
                        parts.append(getattr(pg, pa))
                        break
        return "\n\n".join(parts)
    raise RuntimeError("could not assemble markdown from PdfResult")


def extract(path, fast=False):
    """Run the recommended engine on a text-route PDF; write <name>.md beside it.
    Returns (out_path, engine, seconds) or raises."""
    import time
    out = os.path.splitext(path)[0] + ".md"
    t0 = time.time()
    if fast:
        md = _md_via_inspector(path)
        engine = "pdf-inspector"
    else:
        import pymupdf4llm
        md = pymupdf4llm.to_markdown(path, show_progress=False)
        engine = "pymupdf4llm"
    with open(out, "w", encoding="utf-8") as f:
        f.write(md)
    return out, engine, round(time.time() - t0, 1)


def _collect(target):
    if os.path.isdir(target):
        out = []
        for dp, _, fn in os.walk(target):
            for n in fn:
                if n.lower().endswith(".pdf"):
                    out.append(os.path.join(dp, n))
        return sorted(out)
    return [target]


def main(argv):
    args = [a for a in argv if not a.startswith("--")]
    flags = {a for a in argv if a.startswith("--")}
    if not args:
        print(__doc__)
        return 0
    as_json = "--json" in flags
    do_extract = "--extract" in flags
    fast = "--fast" in flags

    if _pi is None:
        msg = "pdf-inspector not installed. Run: pip install pdf-inspector"
        print(_json.dumps({"error": msg}) if as_json else msg)
        return 0

    pdfs = _collect(args[0])
    decisions = [classify(p) for p in pdfs]
    for d in decisions:
        if do_extract and d.get("route") == "text":
            try:
                out, engine, secs = extract(d["file"], fast=fast)
                d["extracted"] = {"md": out, "engine": engine, "seconds": secs}
            except Exception as e:
                d["extract_error"] = "%s: %s" % (type(e).__name__, e)

    if as_json:
        print(_json.dumps(decisions, ensure_ascii=False, indent=2))
        return 0

    # human table
    ok = [d for d in decisions if "error" not in d]
    bad = [d for d in decisions if "error" in d]
    print("%-52s  %-11s  %4s  %4s  %-9s" % ("file", "type", "conf", "pgs", "route"))
    print("-" * 92)
    for d in ok:
        base = os.path.basename(d["file"])
        base = base[:50] + ".." if len(base) > 52 else base
        ocr = ("  ocr:%s" % d["ocr_pages"]) if d["ocr_pages"] else ""
        ex = ("  -> %s %ss" % (d["extracted"]["engine"], d["extracted"]["seconds"])
              ) if "extracted" in d else ""
        print("%-52s  %-11s  %.2f  %4d  %-9s%s%s" % (
            base, d["type"], d["confidence"], d["pages"], d["route"], ocr, ex))
    for d in bad:
        print("!! %-49s  %s" % (os.path.basename(d["file"])[:49], d["error"]))

    n = len(ok)
    txt = sum(1 for d in ok if d["route"] == "text")
    ocrn = sum(1 for d in ok if d["route"] in ("ocr", "mixed-ocr"))
    print("-" * 92)
    print("%d PDF(s): %d text-route, %d need OCR/visual, %d error(s)" % (
        n, txt, ocrn, len(bad)))
    if ocrn:
        print("OCR-route PDFs are NOT auto-extracted. Use pymupdf4llm force_ocr "
              "(needs Tesseract) or Claude native visual Read.")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
