/** Where the visitor was in the catalogue when a product was opened, so that coming back lands on the same card. */
export type CatalogPlace = { count: number; sampleType: "all" | "books" | "cards"; card?: string; top?: number };

const prefix = "nora-catalog:", lastKey = "nora-catalog-last";
let returningTo = "";

const normal = (address: string) => {
  const [path, query = ""] = address.split("?");
  const params = new URLSearchParams(query).toString();
  return params ? `${path}?${params}` : path;
};

export function rememberPlace(address: string, place: CatalogPlace) {
  returningTo = "";
  try {
    sessionStorage.setItem(prefix + normal(address), JSON.stringify(place));
    sessionStorage.setItem(lastKey, normal(address));
  } catch { /* Embedded browsers can disable storage. */ }
}

/** The catalogue address of this visit, if there was one. */
export function lastCatalog(locale: string): string | null {
  try {
    const address = sessionStorage.getItem(lastKey);
    return address?.split("?")[0] === `/${locale}/catalog` ? address : null;
  } catch { return null; }
}

/** Called on every step back, and by the link above a product. A plain visit from the menu starts from the top. */
export const markReturn = (address: string) => { returningTo = normal(address); };

export function takePlace(address: string): CatalogPlace | null {
  if (returningTo !== normal(address)) return null;
  returningTo = "";
  try { return JSON.parse(sessionStorage.getItem(prefix + normal(address)) || "null"); } catch { return null; }
}
