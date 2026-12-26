"""Smaller WebP copies of the product photos (200, 640 and 1280 px wide) for image-worker.mjs.

  python scripts/make-image-sizes.py OUT_DIR            # downloads what OUT_DIR lacks, writes OUT_DIR/bulk.json
  npx wrangler r2 bulk put nora-trimtex-assets --remote --filename OUT_DIR/bulk.json \
      --content-type image/webp --cache-control "public, max-age=31536000, immutable"

A photo without a copy still works: the worker sends the original. Run this after a large import.
Needs Pillow. The originals are only read.
"""
import concurrent.futures as cf, io, json, re, sys, time, urllib.request
from pathlib import Path
from PIL import Image

HOST = "https://assets.noratrim.com/"
API = "https://nora-trimtex-api.onrender.com/api/v1/catalog/products?locale=ru&limit=100&page="
WIDTHS = (200, 640, 1280)
out = Path(sys.argv[1]); out.mkdir(parents=True, exist_ok=True)
data = Path(__file__).resolve().parent.parent / "data"
done_file = out / "done.txt"


def get(url):
    for attempt in range(3):
        try:
            return urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"}), timeout=30).read()
        except Exception:
            if attempt == 2: raise
            time.sleep(1 + attempt)


def keys_in(node, found):
    if isinstance(node, dict): node = node.values()
    if isinstance(node, str):
        key = node.replace(HOST, "").lstrip("/")
        if key.startswith("products/") and re.search(r"\.(jpe?g|png|webp)$", key, re.I): found.add(key)
    elif not isinstance(node, (int, float, bool, type(None))):
        for value in node: keys_in(value, found)


def make(key):
    body = get(HOST + key)
    image = Image.open(io.BytesIO(body)); image.load()
    icc = image.info.get("icc_profile")
    image = image.convert("RGBA" if "A" in image.getbands() or "transparency" in image.info else "RGB")
    for width in WIDTHS:
        w = min(width, image.width)
        small = image if w == image.width else image.resize((w, max(1, round(image.height * w / image.width))), Image.LANCZOS)
        buffer = io.BytesIO(); small.save(buffer, "WEBP", quality=84, method=4, icc_profile=icc)
        if len(buffer.getvalue()) < len(body) * 0.9:
            path = out / f"sized/{width}/{key}.webp"; path.parent.mkdir(parents=True, exist_ok=True); path.write_bytes(buffer.getvalue())
    return key


found = set()
for name in data.glob("catalog.*.json"): keys_in(json.loads(name.read_text()), found)
page = 1
while True:
    answer = json.loads(get(API + str(page))); keys_in(answer["data"], found)
    if page >= answer["pagination"]["pages"]: break
    page += 1
done = set(done_file.read_text().split("\n")) if done_file.exists() else set()
todo = sorted(found - done); print("photos", len(found), "to do", len(todo), flush=True)
failed = []
with cf.ThreadPoolExecutor(12) as pool, done_file.open("a") as log:
    jobs = {pool.submit(make, key): key for key in todo}
    for n, job in enumerate(cf.as_completed(jobs), 1):
        try: log.write(job.result() + "\n")
        except Exception as error: failed.append((jobs[job], str(error)[:80]))
        if n % 500 == 0: print(n, "failed", len(failed), flush=True)
files = sorted((out / "sized").rglob("*.webp"))
(out / "bulk.json").write_text(json.dumps([{"key": str(f.relative_to(out)), "file": str(f)} for f in files]))
print("copies", len(files), "MB", sum(f.stat().st_size for f in files) // 2**20, "failed", len(failed), failed[:10])
