#!/usr/bin/env python3
"""
Compliance & Privacy Audit Scanner (Read-Only)
Scans the entire repository for:
  1. PII (emails, phone numbers)
  2. Secrets / API keys / tokens
  3. Local workstation host paths (/Users/<name>/, /home/<name>/, C:\\Users\\)
  4. External network URLs / CDN references inside reference/ runtime files
Exits 0 ONLY when all counts are 0.
"""
import json
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent

SKIP_DIRS = {".git", "node_modules", "__pycache__"}
BINARY_EXTS = {".png", ".jpg", ".jpeg", ".webp", ".gif", ".ico", ".woff", ".woff2"}

PATTERNS = {
    "pii": [
        re.compile(r"[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}"),
        re.compile(r"(?<!\d)1[3-9]\d{9}(?!\d)"),
    ],
    "secret": [
        re.compile(r"ghp_[A-Za-z0-9]{20,}"),
        re.compile(r"github_pat_[A-Za-z0-9_]{20,}"),
        re.compile(r"sk-[A-Za-z0-9]{20,}"),
        re.compile(r"AIza[0-9A-Za-z\-_]{30,}"),
        re.compile(r"clh_[A-Za-z0-9_\-]{16,}"),
        re.compile(r"-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----"),
    ],
    "host_path": [
        re.compile(r"/Users/[A-Za-z0-9._-]+/"),
        re.compile(r"/home/[A-Za-z0-9._-]+/"),
        re.compile(r"[A-Za-z]:\\\\Users\\\\[A-Za-z0-9._-]+\\\\"),
    ],
}

EXTERNAL_URL_RE = re.compile(r"https?://(?!127\.0\.0\.1|localhost|www\.w3\.org/2000/svg)")

findings = {"pii": [], "secret": [], "host_path": [], "reference_external_url": []}
scanned_files = 0
total_repo_files = 0
binary_files_skipped = []
self_scanner_skipped = []

for path in sorted(ROOT.rglob("*")):
    if not path.is_file():
        continue
    if any(part in SKIP_DIRS for part in path.parts):
        continue
    rel = path.relative_to(ROOT).as_posix()
    total_repo_files += 1
    if path.suffix.lower() in BINARY_EXTS:
        binary_files_skipped.append(rel)
        continue
    if rel == "audit/check_compliance.py":
        self_scanner_skipped.append(rel)
        continue
    scanned_files += 1
    try:
        text = path.read_text(encoding="utf-8")
    except Exception:
        continue

    for kind, regexes in PATTERNS.items():
        for rx in regexes:
            for m in rx.finditer(text):
                findings[kind].append({"file": rel, "match": m.group(0)[:80]})

    if rel.startswith("reference/") and path.suffix.lower() in {".html", ".css", ".js"}:
        for m in EXTERNAL_URL_RE.finditer(text):
            findings["reference_external_url"].append({"file": rel, "match": m.group(0)[:80]})

counts = {k: len(v) for k, v in findings.items()}
accounting_ok = (scanned_files + len(binary_files_skipped) + len(self_scanner_skipped) == total_repo_files)
passed = all(c == 0 for c in counts.values()) and accounting_ok

print(json.dumps({
    "check": "compliance_scan",
    "status": "PASS" if passed else "FAIL",
    "total_repo_files": total_repo_files,
    "scanned_files": scanned_files,
    "binary_files_skipped": binary_files_skipped,
    "self_scanner_skipped": self_scanner_skipped,
    "self_scanner_skip_reason": "audit/check_compliance.py embeds detection regex literals (/Users/, /home/, ghp_, etc.) and is excluded from self-matching to avoid false positives",
    "accounting_ok": accounting_ok,
    "counts": counts,
    "findings": findings
}, ensure_ascii=False, indent=2))
sys.exit(0 if passed else 1)
