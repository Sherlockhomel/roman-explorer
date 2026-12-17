"""Build an independent read-only Pages artifact from one public WFI snapshot."""
import argparse
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
import gzip
import hashlib
import json
import math
import os
from pathlib import Path
import re
import shutil
import struct
import tempfile
import time
from urllib.request import Request, urlopen

ROOT = Path(__file__).resolve().parent.parent
PUBLIC = "https://roman-observation-explorer.docilecanal3.chatgpt.site/api/"
SITE = ROOT / "site"
STATUS = ROOT / "status"


def check(condition, problem):
    if not condition:
        raise ValueError(problem)


def sha(body):
    return hashlib.sha256(body).hexdigest()


def encode(doc):
    return (json.dumps(doc, sort_keys=True, ensure_ascii=False, indent=2) + "\n").encode()


def digest(name):
    check(isinstance(name, str) and re.fullmatch("[a-f0-9]{64}", name), "Invalid object hash")
    return name


def fetch(path, expected=None):
    request = Request(PUBLIC + path, headers={
        "User-Agent": "Roman-WFI-Pages/1.0", "Accept-Encoding": "identity",
        "Cache-Control": "no-cache"
    })
    for attempt in range(4):
        try:
            with urlopen(request, timeout=90) as response:
                check(response.status == 200, f"HTTP {response.status}")
                body = response.read()
            check(body and (expected is None or sha(body) == expected), "SHA-256 mismatch or empty response")
            return body
        except (OSError, ValueError, EOFError, ConnectionError) as err:
            if attempt == 3:
                raise
            print(f"Retry {attempt+1} {path[:20]}: {err}", flush=True)
            time.sleep(2**attempt)


def snapshot():
    doc = json.loads(fetch("snapshot"))
    check(not doc.get("empty") and doc["total"] > 0, "No published exposure catalog")
    digest(doc["catalog"])
    digest(doc["id"])
    check(re.fullmatch(r"\d{4}-\d\d-\d\d", doc["day"]), "Invalid date")
    log = doc["journal"]
    check(len(log) == len({j["day"] for j in log}), "Duplicate journal day")
    ok = next(j for j in log if j["result"] == "ok")
    check((ok["day"], ok["rev"]) == (doc["day"], doc["id"]), "Snapshot and latest success disagree")
    for j in log:
        check(j["result"] in ("ok", "failed"), "Unknown run status")
        if j["result"] == "ok" or j.get("changes"):
            digest(j["changes"])
    return doc


def front_hash():
    return sha(encode({str(f.relative_to(SITE)): sha(f.read_bytes())
                       for f in sorted(SITE.rglob("*")) if f.is_file()}))


def catalog_stats(doc, cat):
    rows = cat["rows"]
    check(len(rows) == len({r[0] for r in rows}) == doc["total"], "Exposure count mismatch")
    check(len({r[0][:19] for r in rows}) == doc["visits"], "Visit count mismatch")
    check({str(r[1]) for r in rows} == set(cat["projects"]), "Project ID mismatch")
    check(cat["day"] == doc["day"] and cat["at"] == doc["at"], "Catalog date mismatch")
    check(all(r[5] is None or (math.isfinite(r[5]) and r[5] >= 0) for r in rows), "Invalid duration")
    check(abs(math.fsum(r[22] for r in rows) - doc["area"]) < 1e-5, "Sky area mismatch")
    check(sum(r[18] for r in rows) == sum(t["n"] for t in cat["tiles"]), "Detector count mismatch")
    return dict(pid=len(cat["projects"]), visits=doc["visits"], exposures=doc["total"],
                seconds=round(math.fsum(r[5] or 0 for r in rows), 6), area_deg2=doc["area"],
                archive=doc["archive"], polygons=sum(r[18] for r in rows))


def detector_masks(raw, rows, expected):
    end = len(raw)
    i = count = 0
    masks = {}
    while i < end:
        ix, sca, n = struct.unpack_from("<IBB", raw, i)
        i += 6 + 8*n
        check(i <= end and n >= 3 and ix < len(rows) and rows[ix][8], "Invalid footprint")
        check(1 <= sca <= 18, "Invalid detector")
        bit = 1 << (sca-1)
        check(rows[ix][7] & bit and not masks.get(ix, 0) & bit, "Wrong or duplicate detector")
        masks[ix] = masks.get(ix, 0) | bit
        count += 1
    check(count == expected, "Truncated tile")
    return masks


def build(doc, target, cache=None):
    shutil.copytree(SITE, target)
    data = target / "data"
    data.mkdir()

    def retrieve(h):
        digest(h)
        candidate = cache / h if cache else None
        body = candidate.read_bytes() if candidate and candidate.is_file() else b""
        if sha(body) != h:
            body = fetch("data/" + h, h)
        check(sha(body) == h, "Invalid object")
        (data / (h + ".bin")).write_bytes(body)
        return gzip.decompress(body)

    cat = json.loads(retrieve(doc["catalog"]))
    stats = catalog_stats(doc, cat)
    rows = cat["rows"]
    tiles = {digest(t["h"]): t["n"] for t in cat["tiles"]}
    check(len(tiles) == len(cat["tiles"]), "Duplicate tile")
    logs = {j["changes"]: j for j in doc["journal"] if j.get("changes")}

    def download(h):
        raw = retrieve(h)
        if h in tiles:
            return detector_masks(raw, rows, tiles[h])
        event = json.loads(raw)
        check(isinstance(event["events"], dict), "Invalid log")
        if logs[h]["result"] == "ok":
            counts = logs[h]["counts"]
            events = list(event["events"].values())
            check(sum(z["new"] for z in events) == counts["pid"], "PID log mismatch")
            check(sum(len(z["visits"]) for z in events) == counts["visit"], "Visit log mismatch")
            check(sum("NEW EXPOSURE" in item[6] for z in events for item in z["items"]) == counts["exp"],
                  "Exposure log mismatch")
        return {}

    merged = Counter()
    print(f"Downloading {len(tiles)} tiles and {len(logs)} change sets", flush=True)
    with ThreadPoolExecutor(max_workers=6) as pool:
        for masks in pool.map(download, [*tiles, *logs]):
            for ix, bits in masks.items():
                check(not merged[ix] & bits, "Duplicate detector in different tiles")
                merged[ix] |= bits
    check(all(bin(merged[i]).count("1") == r[18] for i, r in enumerate(rows)), "Missing footprint")
    check(sum(p.stat().st_size for p in target.rglob("*") if p.is_file()) < 950_000_000, "Pages size limit near")
    (target / "snapshot.json").write_bytes(encode(doc))
    (target / ".nojekyll").touch()
    return stats


def changed(key, previous, force):
    return force or key != previous.get("fingerprint")


def run():
    parser = argparse.ArgumentParser()
    parser.add_argument("--out", type=Path, default=ROOT / "_site")
    parser.add_argument("--cache", type=Path, help="Optional directory of hash-addressed public objects")
    parser.add_argument("--ci", action="store_true")
    parser.add_argument("--force", action="store_true")
    args = parser.parse_args()
    doc = snapshot()
    records = sorted(STATUS.glob("????-??-??.json"))
    last = json.loads(records[-1].read_bytes()) if records else {}
    check(doc["day"] >= last.get("day", ""), "Refusing stale snapshot")
    key = sha(encode([doc, front_hash()]))
    print("Source", doc["day"], doc["id"], flush=True)
    should_publish = not args.ci or changed(key, last, args.force)
    now = datetime.now(timezone.utc)
    today = (now + timedelta(hours=9)).date().isoformat()
    if args.ci and doc["day"] < today and 6 <= now.hour < 15:
        print("::warning::Source has not published today's JST snapshot yet.")
    if should_publish:
        args.out.parent.mkdir(parents=True, exist_ok=True)
        with tempfile.TemporaryDirectory(dir=args.out.parent) as tmp:
            stage = Path(tmp) / "site"
            stats = build(doc, stage, args.cache)
            check(snapshot() == doc, "Source changed during build, retry on next run")
            report = dict(day=doc["day"], at=doc["at"], revision=doc["id"], fingerprint=key,
                          journal_days=len(doc["journal"]), **stats)
            (stage / "mirror.json").write_bytes(encode(report))
            if args.out.exists():
                check((args.out / "mirror.json").is_file() and not args.out.is_symlink(),
                      "Refusing to replace a non-mirror folder")
                args.out.rename(Path(tmp) / "previous")
            stage.rename(args.out)
            print(json.dumps(report), flush=True)
    else:
        print("Identical verified version already deployed. Skipping publication.")
    if args.ci:
        with open(os.environ["GITHUB_OUTPUT"], "a") as out:
            print(f"publish={str(should_publish).lower()}", file=out)
            if should_publish:
                print("record=" + json.dumps(report, separators=(",", ":")), file=out)
        with open(os.environ["GITHUB_STEP_SUMMARY"], "a") as out:
            print(f"### Roman WFI · {doc['day']}\n\n"
                  f"{doc['visits']:,} Visit · {doc['total']:,} 次曝光 · {doc['area']:.3f} deg²\n\n"
                  + ("快照通过校验，等待部署。" if should_publish else "版本一致，跳过发布。"), file=out)


if __name__ == "__main__":
    run()
