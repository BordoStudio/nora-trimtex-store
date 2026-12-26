"""Smaller WebP copies of the product photos (200, 640 and 1280 px wide) for image-worker.mjs.

  CATALOG_API_URL=… python scripts/make-image-sizes.py WORK_DIR     # address: the Worker's variable; WORK_DIR outside iCloud; about 1 GB

Makes the copies in WORK_DIR, then uploads them with `wrangler r2 bulk put` in portions: Cloudflare's API
takes 1200 requests per 5 minutes, and the site's deploys need some of them. Main photos go first.
Run it again to go on after a stop, or after an import. A photo without a copy still works: the worker
sends the original. The originals are only read. Needs Pillow and a signed-in wrangler.
"""
import concurrent.futures as cf, io, json, os, re, subprocess, sys, time, urllib.parse, urllib.request
from pathlib import Path
from PIL import Image

HOST = "https://assets.noratrim.com/"
API = os.environ["CATALOG_API_URL"].rstrip("/") + "/api/v1/catalog/products"
WIDTHS = (200, 640, 1280)
PORTION, PAUSE = 900, 300
out = Path(sys.argv[1]).expanduser(); out.mkdir(parents=True, exist_ok=True)
done_file, sent_file = out / "made.txt", out / "sent.txt"
data = Path(__file__).resolve().parent.parent / "data"


def get(url):
    for attempt in range(3):
        try:
            return urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"}), timeout=40).read()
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


found, main, slugs = set(), set(), []
for name in data.glob("catalog.*.json"): keys_in(json.loads(name.read_text()), found)
page = 1
while True:
    answer = json.loads(get(f"{API}?locale=ru&limit=100&page={page}")); keys_in(answer["data"], main)
    slugs += [product["slug"] for product in answer["data"]]
    if page >= answer["pagination"]["pages"]: break
    page += 1
found |= main
# The list has only the main photo; colours of newly imported products are in the product itself.
for slug in slugs:
    keys_in(json.loads(get(f"{API}/{urllib.parse.quote(slug)}?locale=ru")), found)
    time.sleep(0.6)  # the API allows 120 requests a minute
done = set(done_file.read_text().split("\n")) if done_file.exists() else set()
todo = sorted(found - done, key=lambda key: (key not in main, key)); print("photos", len(found), "to do", len(todo), flush=True)
failed = []
with cf.ThreadPoolExecutor(12) as pool, done_file.open("a") as log:
    jobs = {pool.submit(make, key): key for key in todo}
    for n, job in enumerate(cf.as_completed(jobs), 1):
        try: log.write(job.result() + "\n"); log.flush()
        except Exception as error: failed.append((jobs[job], str(error)[:80]))
        if n % 500 == 0: print(n, "failed", len(failed), flush=True)
print("failed", len(failed), failed[:10], flush=True)

sent = set(sent_file.read_text().split("\n")) if sent_file.exists() else set()


def turn(key):
    width, photo = key.removeprefix("sized/").removesuffix(".webp").split("/", 1)
    return photo not in main, width == "1280", key


files = {str(path.relative_to(out)): str(path) for path in (out / "sized").rglob("*.webp")}
queue = sorted((key for key in files if key not in sent), key=turn)
print("to upload", len(queue), flush=True)
errors = 0
while queue:
    started, portion = time.time(), queue[:PORTION]
    (out / "bulk.json").write_text(json.dumps([{"key": key, "file": files[key]} for key in portion]))
    run = subprocess.run(["npx", "wrangler", "r2", "bulk", "put", "nora-trimtex-assets", "--remote", "--filename", str(out / "bulk.json"),
        "--content-type", "image/webp", "--cache-control", "public, max-age=31536000, immutable"], capture_output=True, text=True, cwd=data.parent)
    if run.returncode:
        errors += 1; print("portion failed", (run.stdout + run.stderr)[-300:], flush=True)
        if errors == 3: sys.exit("three failed portions: stopped")
    else:
        with sent_file.open("a") as log: log.write("\n".join(portion) + "\n")
        queue = queue[PORTION:]; print("left", len(queue), flush=True)
    if queue: time.sleep(max(0, PAUSE - (time.time() - started)))
