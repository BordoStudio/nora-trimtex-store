/**
 * Reads the colour families of a trimming from its catalogue photo (object on a plain light ground).
 * The same code prepares data/catalog.colours.json and suggests colours in the admin form.
 */
export const colourIds = ["white", "milk", "beige", "yellow", "gold", "orange", "brown", "red", "burgundy", "pink", "purple", "blue", "sky", "turquoise", "green", "grey", "black"] as const;
export type ColourId = (typeof colourIds)[number];
export type ColourReading = { colours: ColourId[]; groups: Array<{ colour: ColourId; share: number; l: number; c: number; h: number }>; doubt: string | null };

type Lab = [number, number, number];

const linear = (value: number) => { const v = value / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
const curve = (value: number) => (value > 0.008856 ? Math.cbrt(value) : 7.787 * value + 16 / 116);

function toLab(r: number, g: number, b: number): Lab {
  const R = linear(r), G = linear(g), B = linear(b);
  const x = curve((R * 0.4124 + G * 0.3576 + B * 0.1805) / 0.95047), y = curve(R * 0.2126 + G * 0.7152 + B * 0.0722), z = curve((R * 0.0193 + G * 0.1192 + B * 0.9505) / 1.08883);
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}

const polar = (a: number, b: number) => ({ c: Math.hypot(a, b), h: (Math.atan2(b, a) * 180 / Math.PI + 360) % 360 });
const quantile = (values: number[], q: number) => { const s = [...values].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(q * s.length))] ?? 0; };

/** Name of a colour given its lit lightness, chroma and hue (CIE Lab). */
export function nameColour(l: number, c: number, h: number): ColourId {
  const warm = h >= 45 && h < 108, cool = h >= 150 && h < 340;
  if (l < 14 ? c < 12 : l < 24 && c < 6) return "black";
  if (l >= 80 && c < (cool ? 4 : 5.5)) return "white";
  if (l >= 78 && h >= 45 && h < 124 && c < (h < 108 ? 17 : 13)) return "milk";
  if (c < (cool ? 5.5 : 7) && !(cool && l >= 78)) return l < 30 ? "black" : l >= 80 ? "white" : "grey";
  if (warm) {
    if (h >= 97 && c >= 20 && l < 74) return "green"; // olive
    if (c < 26) return h < 62 && l >= 64 && c >= 12 ? "pink" : l >= 58 ? "beige" : "brown";
    if (c < 34 && h < 80 && l >= 62) return "beige";
    if (l < 42 || (l < 58 && c < 36 && h < 80)) return "brown";
    if (h < 62) return "orange";
    return l >= 70 && c > 42 && h > 80 ? "yellow" : l >= 74 && c < 34 ? "beige" : "gold";
  }
  if (h >= 108 && h < 172) return c < 10 && l > 30 && l < 78 ? "grey" : "green";
  if (h >= 172 && h < 215) return c < 6.5 && l < 78 ? "grey" : "turquoise";
  if (h >= 215 && h < 292) return c < 7 && l < 78 ? "grey" : l >= 58 ? "sky" : h < 232 && c > 16 ? "turquoise" : "blue";
  if (h >= 292 && h < 345) return "purple";
  if (l >= 62) return c < 9 ? "beige" : "pink";
  if (l < 36) return c < 14 ? "brown" : "burgundy";
  return c < 24 ? "pink" : h >= 38 && c > 40 ? "orange" : "red";
}

type Pixel = { lab: Lab; weight: number };
type Cluster = { list: Pixel[]; weight: number; l: number; c: number; h: number };

const total = (list: Pixel[]) => list.reduce((sum, p) => sum + p.weight, 0);
function describe(list: Pixel[]): Cluster {
  // judge by the lit threads, not by the shade between them; the very brightest are glare
  const light = list.map((p) => p.lab[0]), low = quantile(light, 0.35), high = quantile(light, 0.93);
  const lit = list.filter((p) => p.lab[0] >= low && p.lab[0] <= high), weight = total(lit) || 1;
  const mean = (n: 0 | 1 | 2) => lit.reduce((sum, p) => sum + p.lab[n] * p.weight, 0) / weight;
  return { list, weight: total(list), l: mean(0), ...polar(mean(1), mean(2)) };
}

export function readColours(data: ArrayLike<number>, width: number, height: number): ColourReading {
  const at = (x: number, y: number) => (y * width + x) * 4;
  // the ground is the commonest tone along the edges of the photo
  const bins = new Map<number, number>();
  let edge = 0;
  const vote = (x: number, y: number) => { const i = at(x, y), key = (data[i]! >> 3 << 10) | (data[i + 1]! >> 3 << 5) | (data[i + 2]! >> 3); bins.set(key, (bins.get(key) || 0) + 1); edge += 1; };
  for (let x = 0; x < width; x += 1) for (const y of [0, 1, height - 2, height - 1]) vote(x, y);
  for (let y = 2; y < height - 2; y += 1) for (const x of [0, 1, width - 2, width - 1]) vote(x, y);
  let best = 0, ground = [255, 255, 255];
  bins.forEach((count, key) => { if (count > best) { best = count; ground = [(key >> 10) * 8 + 7, ((key >> 5) & 31) * 8 + 7, (key & 31) * 8 + 7]; } });
  const plain = best > edge * 0.2, light = Math.min(...ground) > 200;
  const scale = plain && light ? ground.map((value) => 255 / value) : [1, 1, 1];
  const base: Lab = plain && !light ? toLab(ground[0]!, ground[1]!, ground[2]!) : [100, 0, 0];

  const labs = new Array<Lab | null>(width * height).fill(null);
  for (let y = 0; y < height; y += 1) for (let x = 0; x < width; x += 1) {
    if (y > height * 0.82 && x > width * 0.55) continue; // printed article number
    const i = at(x, y);
    const p = toLab(Math.min(255, data[i]! * scale[0]!), Math.min(255, data[i + 1]! * scale[1]!), Math.min(255, data[i + 2]! * scale[2]!));
    if (Math.hypot(base[0] - p[0], p[1] - base[1], p[2] - base[2]) < (light ? 6 : 14)) continue;
    const { c, h } = polar(p[1], p[2]);
    if (light && p[0] > 70 && c < 7 && h > 200 && h < 320) continue; // cool shadow on the table
    labs[y * width + x] = p;
  }
  // pixels on the outline are mixed with the ground: drop them unless the object is a thin thread
  const all: Lab[] = [], inner: Lab[] = [];
  for (let y = 1; y < height - 1; y += 1) for (let x = 1; x < width - 1; x += 1) {
    const i = y * width + x, p = labs[i];
    if (!p) continue;
    all.push(p);
    if (labs[i - 1] && labs[i + 1] && labs[i - width] && labs[i + width]) inner.push(p);
  }
  if (all.length < width * height * 0.006) return { colours: [], groups: [], doubt: "no_object" };
  const body = inner.length > all.length * 0.25 ? inner : all, step = Math.max(1, Math.floor(body.length / 3000));
  // glare and pale gaps count for less than dyed threads, an all-white trimming still reads as white
  const pixels: Pixel[] = body.filter((_, i) => i % step === 0).map((lab) => ({ lab, weight: light ? Math.min(1, Math.max(0.2, Math.hypot(100 - lab[0], lab[1], lab[2]) / 34)) : 1 }));

  // k-means on hue and chroma first, lightness second: a lit thread and its shade stay together
  const k = 6, w = 0.55, byLight = [...pixels].sort((p, q) => p.lab[0] - q.lab[0]);
  let centres = Array.from({ length: k }, (_, i) => [...byLight[Math.floor((i + 0.5) * byLight.length / k)]!.lab] as Lab);
  const label = new Uint8Array(pixels.length);
  for (let round = 0; round < 12; round += 1) {
    const sum = centres.map(() => [0, 0, 0, 0]);
    pixels.forEach(({ lab: p, weight }, i) => {
      let near = 0, d = Infinity;
      centres.forEach((q, j) => { const e = ((p[0] - q[0]) * w) ** 2 + (p[1] - q[1]) ** 2 + (p[2] - q[2]) ** 2; if (e < d) { d = e; near = j; } });
      label[i] = near; const s = sum[near]!; s[0]! += p[0] * weight; s[1]! += p[1] * weight; s[2]! += p[2] * weight; s[3]! += weight;
    });
    centres = centres.map((q, j) => sum[j]![3] ? [sum[j]![0]! / sum[j]![3]!, sum[j]![1]! / sum[j]![3]!, sum[j]![2]! / sum[j]![3]!] : q);
  }
  const clusters = centres.map((_, j) => pixels.filter((__, i) => label[i] === j)).filter((list) => list.length).map(describe).sort((p, q) => q.weight - p.weight);

  // shades of one material: same hue, or both without hue and close in lightness
  const merged: Cluster[] = [];
  clusters.forEach((item) => {
    const twin = merged.findIndex((other) => {
      const turn = Math.abs(((item.h - other.h + 540) % 360) - 180), low = Math.min(item.c, other.c), gap = Math.abs(item.l - other.l);
      if (item.c < 8 && other.c < 8) return gap < 34;
      if (low < 5) return false;
      return turn < (low < 12 ? 32 : 20) && gap < 48;
    });
    if (twin < 0) merged.push(item); else merged[twin] = describe([...merged[twin]!.list, ...item.list]);
  });

  const sum = total(pixels), shares = new Map<ColourId, ColourReading["groups"][number]>();
  merged.forEach((item) => {
    const colour = nameColour(item.l, item.c, item.h), share = item.weight / sum, had = shares.get(colour);
    if (had) had.share += share; else shares.set(colour, { colour, share, l: item.l, c: item.c, h: item.h });
  });
  const groups = [...shares.values()].sort((p, q) => q.share - p.share), main = groups[0]!;
  const colours = groups.filter((item, index) => index === 0 || (item.share >= 0.22 && item.share >= main.share * 0.4)).slice(0, 3).map((item) => item.colour);

  let doubt: string | null = plain ? null : "ground";
  if (main.share < 0.4) doubt ||= "many_colours";
  const near = (dl: number, dc: number, dh: number) => nameColour(main.l + dl, Math.max(0, main.c + dc), (main.h + dh + 360) % 360);
  const wobble = new Set([near(0, 0, 0), near(3, 0, 0), near(-3, 0, 0), near(0, 2, 0), near(0, -2, 0), near(0, 0, 5), near(0, 0, -5)]);
  if (wobble.size > 1) doubt ||= [...wobble].join("/");
  return { colours, groups, doubt };
}
