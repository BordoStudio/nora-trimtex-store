/**
 * Every card set was shown by the same photo of a closed white box. Its own pages hold photos of the cards laid out,
 * so a set is introduced by one of those; the box goes to the end of the layout.
 * Numbers are page numbers in data/catalog.sample-pages.json.
 */
const sets: Record<string, { cover: string; box: string }> = {
  "sample-18968": { cover: "18968/10.jpg", box: "18968/01.jpg" },
  "sample-19518": { cover: "19518/09.jpg", box: "19518/03.jpg" },
  "sample-19519": { cover: "19519/08.jpg", box: "19519/03.jpg" },
  "sample-19521": { cover: "19521/04.jpg", box: "19521/01.jpg" },
  "sample-19524": { cover: "19524/11.jpg", box: "19524/04.jpg" },
  "sample-19528": { cover: "19528/06.jpg", box: "19528/03.jpg" },
  "sample-19700": { cover: "19700/08.gif", box: "19700/02.jpg" },
  "sample-19815": { cover: "19815/04.jpg", box: "19815/03.jpg" },
  "sample-19816": { cover: "19816/09.gif", box: "19816/05.jpg" },
  "sample-20057": { cover: "20057/10.jpg", box: "20057/03.jpg" },
  "sample-20058": { cover: "20058/08.png", box: "20058/03.jpg" },
  "sample-20257": { cover: "20257/07.jpg", box: "20257/02.jpg" },
};

// Same default as next.config.ts: Cloudflare builds without this variable, and the covers are chosen in the browser.
const assets = (process.env.NEXT_PUBLIC_ASSETS_URL || "https://assets.noratrim.com").replace(/\/$/, "");

export function sampleCover(product: { id: string; image: string }) {
  const set = sets[product.id];
  return set ? `${assets}/products/sample-pages/${set.cover}` : product.image;
}

/** The laid-out cards first, the closed box last. */
export function orderSamplePages(id: string, pages: string[]) {
  const box = sets[id]?.box;
  if (!box) return pages;
  const isBox = (page: string) => page.endsWith(`/${box}`);
  return [...pages.filter((page) => !isBox(page)), ...pages.filter(isBox)];
}
