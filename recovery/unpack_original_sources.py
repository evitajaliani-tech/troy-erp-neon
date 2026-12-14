#!/usr/bin/env python3
"""Restore source files recovered from an existing TROY ERP Neon Vercel deployment.

This is an offline operation: it reads a Git-tracked compressed archive and
writes only source files beneath src/. It does not touch Neon or Vercel.
"""
import base64
import gzip
import json
import os
from pathlib import Path
import re
import sys

ROOT = Path(__file__).resolve().parents[1]
ARCHIVES = [ROOT / "recovery/batch1-source-archive.b64", ROOT / "recovery/batch2-source-archive.b64"]
SOURCE = ROOT / "src"
MAX_ARCHIVE_BYTES = 10_000_000
MAX_TOTAL_BYTES = 5_000_000
SECRET_PATTERNS = [
    re.compile(r"-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----"),
    re.compile(r"postgres(?:ql)?://[^\\s\\x22\\x27]+:[^\\s\\x22\\x27]+@", re.I),
    re.compile(r"sk_live_"),
]

def main():
    entries = []
    for archive in ARCHIVES:
        compressed = base64.b64decode(archive.read_text(encoding="ascii").strip(), validate=True)
        if len(compressed) > MAX_ARCHIVE_BYTES:
            raise RuntimeError("Archive too large")
        data = gzip.decompress(compressed)
        if len(data) > MAX_TOTAL_BYTES:
            raise RuntimeError("Extracted source too large")
        batch = json.loads(data)
        if not isinstance(batch, list):
            raise RuntimeError("Expected list of files")
        entries.extend(batch)
    restored = []
    for entry in entries:
        name = entry["path"]
        content = entry["content"]
        if not isinstance(name, str) or not isinstance(content, str):
            raise RuntimeError("Invalid archive entry")
        relative = Path(name)
        if (relative.is_absolute() or ".." in relative.parts
                or not (name.startswith("app/") or name.startswith("components/") or name.startswith("lib/") or (name.startswith("next-") and name.endswith(".mjs")) or name == "jsconfig.json")
                or any(part.startswith(".") for part in relative.parts)):
            raise RuntimeError("Invalid source path: " + name)
        if any(p.search(content) for p in SECRET_PATTERNS):
            raise RuntimeError("Possible embedded secret found: " + name)
        dest = (SOURCE / relative).resolve()
        if not dest.is_relative_to(SOURCE.resolve()):
            raise RuntimeError("Path escapes source root")
        if dest.exists():
            if dest.read_text(encoding="utf-8") != content:
                raise RuntimeError("Existing file differs; refusing overwrite: " + name)
            continue
        dest.parent.mkdir(parents=True, exist_ok=True)
        dest.write_text(content, encoding="utf-8")
        restored.append(name)
    print(f"Archive entries: {len(entries)}; newly restored: {len(restored)}")
    for name in restored:
        print("Restored:", name)

if __name__ == "__main__":
    main()
