#!/usr/bin/env python3
"""Measure SnapCode Studio's position in VS Code Marketplace search.

Same method as docs/marketplace-discovery-2026-12-03.md: the public gallery
`extensionquery` API, filterType 10 (search text), sortBy 0 (relevance), 50
results per query. A position of `-` means the listing was not among the 50
results the API returned for that phrase.

Usage:
    python3 scripts/marketplace-rank.py                 # default phrases
    python3 scripts/marketplace-rank.py "code to image" # any phrase(s)
    python3 scripts/marketplace-rank.py --json          # machine-readable
"""
import json
import subprocess
import sys
import time

API = "https://marketplace.visualstudio.com/_apis/public/gallery/extensionquery"
ACCEPT = "application/json;api-version=7.2-preview.1;excludeUrls=true"
PUBLISHER = "pixelforge-studio"
NAME = "snapcode-studio"

DEFAULT_TERMS = [
    "code screenshot",
    "code screenshots",  # plural: the 2026-12-04 +24h run showed the index keeps the word form
    "screenshot code",
    "code to image",
    "code image",
    "code snapshot",
    "snippet image",
    "beautiful code screenshot",
    "code screenshot generator",
    "code image generator",
    "code snippet image",
    "snapcode",
    "snapcode studio",
]


def query(term, page_size=50):
    body = {
        "filters": [
            {
                "criteria": [{"filterType": 10, "value": term}],
                "pageNumber": 1,
                "pageSize": page_size,
                "sortBy": 0,
                "sortOrder": 0,
            }
        ],
        "assetTypes": [],
        "flags": 914,  # versions + statistics, no version files
    }
    out = subprocess.run(
        [
            "curl", "-s", "--max-time", "30",
            "-X", "POST", API,
            "-H", f"Accept: {ACCEPT}",
            "-H", "Content-Type: application/json",
            "--data-binary", json.dumps(body),
        ],
        check=True,
        capture_output=True,
        text=True,
    ).stdout
    data = json.loads(out)
    return data["results"][0]["extensions"]


def stats(ext):
    return {s["statisticName"]: s["value"] for s in ext.get("statistics", [])}


def measure(term):
    exts = query(term)
    pos = None
    top = None
    ours = None
    for i, e in enumerate(exts, 1):
        st = stats(e)
        if i == 1:
            top = (e["displayName"], int(st.get("install") or 0))
        if e["publisher"]["publisherName"] == PUBLISHER and e["extensionName"] == NAME:
            pos = i
            ours = {
                "version": e["versions"][0]["version"] if e.get("versions") else None,
                "displayName": e["displayName"],
                "downloadCount": int(st.get("downloadCount") or 0),
            }
    return {
        "term": term,
        "position": pos,
        "returned": len(exts),
        "top": {"displayName": top[0], "installs": top[1]} if top else None,
        "snapcode": ours,
    }


def main(argv):
    as_json = "--json" in argv
    terms = [a for a in argv if not a.startswith("--")] or DEFAULT_TERMS
    rows = []
    for t in terms:
        r = measure(t)
        rows.append(r)
        if not as_json:
            pos = r["position"] if r["position"] else "-"
            print(f"{t!r:34} pos={pos:>4} / {r['returned']:<3} top={r['top']['displayName']} ({r['top']['installs']:,})")
        time.sleep(1)  # keep the gallery API polite
    if as_json:
        print(json.dumps(rows, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main(sys.argv[1:])
