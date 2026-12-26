import { cleanPicture } from "@/lib/supplier-pictures";
import type { Product } from "@/data/catalog";
import { categoryIds, type CategoryId } from "@/data/categories";
import { getDictionary, type Locale } from "@/lib/i18n";
import { colourIds, type ColourId } from "@/lib/product-colour";

/**
 * Catalogue filters. Inside a group any chosen value fits, between groups all must fit.
 * The whole choice lives in the address, so a link or the Back button brings it back.
 */
export type TypeId = "tassels" | Exclude<CategoryId, "tassels-large" | "tassels-small">;
export type SizeId = "large" | "small";
export type SortId = "catalog" | "price-asc" | "price-desc" | "sku";
export type Selection = { types: TypeId[]; sizes: SizeId[]; colours: ColourId[]; from: number; to: number; query: string; sort: SortId };
export type FacetKey = "types" | "sizes" | "colours";

export const typeIds: TypeId[] = ["tassels", ...categoryIds.filter((id): id is Exclude<CategoryId, "tassels-large" | "tassels-small"> => id !== "tassels-large" && id !== "tassels-small")];
export const sizeIds: SizeId[] = ["large", "small"];
export const sortIds: SortId[] = ["catalog", "price-asc", "price-desc", "sku"];
export const facetParams: Record<FacetKey, string> = { types: "type", sizes: "size", colours: "colour" };

export const emptySelection: Selection = { types: [], sizes: [], colours: [], from: 0, to: 0, query: "", sort: "catalog" };

export const typeOf = (category: CategoryId): TypeId => category === "tassels-large" || category === "tassels-small" ? "tassels" : category;
export const sizeOf = (category: CategoryId): SizeId | undefined => category === "tassels-large" ? "large" : category === "tassels-small" ? "small" : undefined;
export const categorySelection = (category: CategoryId): Pick<Selection, "types" | "sizes"> => {
  const size = sizeOf(category);
  return { types: [typeOf(category)], sizes: size ? [size] : [] };
};

type Params = { get(name: string): string | null; getAll(name: string): string[] };
const known = <T extends string>(values: string[], list: readonly T[]) => list.filter((id) => values.includes(id));
const amount = (value: string | null) => Number((value || "").replace(/\D/g, "").slice(0, 6)) || 0;

export function readSelection(params: Params): Selection {
  const picked = {
    types: known(params.getAll("type"), typeIds),
    sizes: known(params.getAll("size"), sizeIds),
    colours: known(params.getAll("colour"), colourIds),
    from: amount(params.get("from")),
    to: amount(params.get("to")),
    query: (params.get("q") || "").slice(0, 80),
    sort: known([params.get("sort") || ""], sortIds)[0] || "catalog",
  };
  // links from the menu, the home page and search engines name a category
  const category = known(params.getAll("category"), categoryIds)[0];
  return category && !picked.types.length && !picked.sizes.length ? { ...picked, ...categorySelection(category) } : picked;
}

export function writeSelection(selection: Selection): string {
  const params = new URLSearchParams();
  const category = exactCategory(selection);
  if (category) params.set("category", category);
  else (["types", "sizes"] as const).forEach((key) => selection[key].forEach((value) => params.append(facetParams[key], value)));
  selection.colours.forEach((value) => params.append("colour", value));
  if (selection.from) params.set("from", String(selection.from));
  if (selection.to) params.set("to", String(selection.to));
  if (selection.query.trim()) params.set("q", selection.query.trim());
  if (selection.sort !== "catalog") params.set("sort", selection.sort);
  const text = params.toString();
  return text ? `?${text}` : "";
}

/** The one category the choice amounts to, if there is one. */
export function exactCategory({ types, sizes }: Pick<Selection, "types" | "sizes">): CategoryId | undefined {
  if (types.length !== 1) return undefined;
  if (types[0] === "tassels") return sizes.length === 1 ? `tassels-${sizes[0]}` as CategoryId : undefined;
  return sizes.length ? undefined : types[0];
}

const plain = (value: string) => value.toLowerCase().replaceAll("ё", "е");
const facetValues = (product: Product, key: FacetKey): string[] => {
  if (key === "types") return [typeOf(product.categoryId)];
  if (key === "sizes") { const size = sizeOf(product.categoryId); return size ? [size] : []; }
  return Object.keys(product.colours || {});
};

const showcaseOrder: CategoryId[] = ["tassels-large", "tassel-trim", "holdbacks", "decorative-tapes", "tassels-small", "fringe"];
/** The untouched catalogue opens with two priced articles of each main kind, the ones with most colours; the original order follows. */
function withShowcase(products: Product[]): Product[] {
  const best = showcaseOrder.map((id) => products.filter((product) => product.categoryId === id && product.priceUsd !== undefined).sort((a, b) => b.variantCount - a.variantCount).slice(0, 2));
  const lead = [0, 1].flatMap((round) => best.flatMap((list) => list[round] ?? []));
  const shown = new Set(lead);
  return [...lead, ...products.filter((product) => !shown.has(product))];
}

export type FilterResult = { products: Product[]; counts: Record<FacetKey, Record<string, number>> };

export function filterProducts(products: Product[], selection: Selection): FilterResult {
  const words = plain(selection.query).trim().split(/\s+/).filter(Boolean);
  const { from, to } = selection;
  const keys: FacetKey[] = ["types", "sizes", "colours"];
  const counts: FilterResult["counts"] = { types: {}, sizes: {}, colours: {} };
  const found: Product[] = [];
  products.forEach((product) => {
    const name = plain(`${product.sku} ${product.name}`), price = product.priceUsd;
    if (!words.every((word) => name.includes(word))) return;
    if ((from && (price === undefined || price < from)) || (to && (price === undefined || price > to))) return;
    const values = keys.map((key) => facetValues(product, key));
    const fits = keys.map((key, index) => !selection[key].length || values[index].some((value) => (selection[key] as string[]).includes(value)));
    if (fits.every(Boolean)) found.push(product);
    // how many products a value would give with the other groups as they are
    keys.forEach((key, index) => {
      if (fits.every((fit, other) => fit || other === index)) values[index].forEach((value) => { counts[key][value] = (counts[key][value] || 0) + 1; });
    });
  });
  const { sort } = selection;
  if (sort === "sku") found.sort((a, b) => a.sku.localeCompare(b.sku));
  else if (sort !== "catalog") found.sort((a, b) => {
    if (a.priceUsd === undefined || b.priceUsd === undefined) return Number(a.priceUsd === undefined) - Number(b.priceUsd === undefined);
    return sort === "price-asc" ? a.priceUsd - b.priceUsd : b.priceUsd - a.priceUsd;
  });
  return { products: sort === "catalog" && !words.length && !from && !to && keys.every((key) => !selection[key].length) ? withShowcase(found) : found, counts };
}

/**
 * Colours travel to the page as "variantId": "variantId -" is the variant on the main picture,
 * "variantId imageUrl" one whose picture is not at its usual address.
 */
export function packColours(product: Pick<Product, "id" | "image">, firstVariantId: string | undefined, variants: Array<{ id: string; image?: string; colours: string[] }>): Product["colours"] {
  const packed: Product["colours"] = {};
  // a plain variant shows its colour best, then one where it is the main colour, then one where it is an accent
  [(all: string[]) => all.length === 1 ? all[0] : undefined, (all: string[]) => all[0], (all: string[]) => all[1], (all: string[]) => all[2]].forEach((choose) => variants.forEach((variant) => {
    const colour = choose(variant.colours) as ColourId | undefined;
    if (!colour || !colourIds.includes(colour) || packed[colour]) return;
    const main = variant.image ? variant.image === product.image : variant.id === firstVariantId;
    packed[colour] = main ? `${variant.id} -` : variant.image && variant.image !== usualImage(product, variant.id) ? `${variant.id} ${variant.image}` : variant.id;
  }));
  return Object.keys(packed).length ? packed : undefined;
}

const usualImage = (product: Pick<Product, "id" | "image">, variantId: string) => {
  // imported goods keep all their pictures in one folder
  if (product.image.includes("/products/china/")) return product.image.replace(/[^/]+(\.\w+)$/, `${variantId}$1`);
  return `${product.image.slice(0, product.image.indexOf("/products/"))}/products/variants/${product.id}/${variantId}.webp`;
};

/** The product as it should look in the list: in the colour that was asked for. */
export function inColour(product: Product, colours: ColourId[]): { product: Product; variantId?: string } {
  const colour = colours.find((id) => product.colours?.[id]);
  const packed = colour && product.colours?.[colour];
  if (!packed) return { product };
  const [id, custom] = packed.split(" ");
  if (custom === "-") return { product };
  const image = cleanPicture(custom || usualImage(product, id));
  return { product: { ...product, image, variants: [{ id, image }] }, variantId: id };
}

export const colourSwatches: Record<ColourId, string> = {
  white: "#ffffff", milk: "#f3e6c6", beige: "#cdb38f", yellow: "#f2c62f", gold: "#b98a2f", orange: "#dc6a2a", brown: "#6d452a", red: "#c4202d", burgundy: "#6d1728",
  pink: "#e8a5ad", purple: "#7c5598", blue: "#24477f", sky: "#9cc5e2", turquoise: "#1f8b8b", green: "#4d6f3c", grey: "#94979a", black: "#171717",
};

const colourNames: Record<Locale, Record<ColourId, string>> = {
  ru: { white: "Белый", milk: "Молочный", beige: "Бежевый", yellow: "Жёлтый", gold: "Золотой", orange: "Оранжевый", brown: "Коричневый", red: "Красный", burgundy: "Бордовый", pink: "Розовый", purple: "Фиолетовый", blue: "Синий", sky: "Голубой", turquoise: "Бирюзовый", green: "Зелёный", grey: "Серый", black: "Чёрный" },
  uk: { white: "Білий", milk: "Молочний", beige: "Бежевий", yellow: "Жовтий", gold: "Золотий", orange: "Помаранчевий", brown: "Коричневий", red: "Червоний", burgundy: "Бордовий", pink: "Рожевий", purple: "Фіолетовий", blue: "Синій", sky: "Блакитний", turquoise: "Бірюзовий", green: "Зелений", grey: "Сірий", black: "Чорний" },
  de: { white: "Weiß", milk: "Milchweiß", beige: "Beige", yellow: "Gelb", gold: "Gold", orange: "Orange", brown: "Braun", red: "Rot", burgundy: "Bordeaux", pink: "Rosa", purple: "Violett", blue: "Blau", sky: "Hellblau", turquoise: "Türkis", green: "Grün", grey: "Grau", black: "Schwarz" },
  en: { white: "White", milk: "Milk", beige: "Beige", yellow: "Yellow", gold: "Gold", orange: "Orange", brown: "Brown", red: "Red", burgundy: "Burgundy", pink: "Pink", purple: "Purple", blue: "Blue", sky: "Light blue", turquoise: "Turquoise", green: "Green", grey: "Grey", black: "Black" },
};

export const filterCopy = {
  ru: { filters: "Фильтры", type: "Тип фурнитуры", size: "Размер кисти", colour: "Цвет", price: "Цена, $", priceWord: "Цена", from: "от", to: "до", large: "Большая", small: "Маленькая", tassels: "Кисти", asc: "Сначала дешевле", desc: "Сначала дороже", reset: "Сбросить всё", clear: "Сбросить", remove: "Убрать фильтр", chosen: "Выбрано", close: "Закрыть", show: "Показать", nothing: "Ничего нет", stockNote: "Наличие подтверждаем при заказе", priceNote: "Товары с ценой по запросу скрыты.", emptyTitle: "Ничего не нашлось", emptyBody: "Такого сочетания в каталоге нет. Уберите один из фильтров или сбросьте всё." },
  uk: { filters: "Фільтри", type: "Тип фурнітури", size: "Розмір китиці", colour: "Колір", price: "Ціна, $", priceWord: "Ціна", from: "від", to: "до", large: "Велика", small: "Мала", tassels: "Китиці", asc: "Спочатку дешевші", desc: "Спочатку дорожчі", reset: "Скинути все", clear: "Скинути", remove: "Прибрати фільтр", chosen: "Вибрано", close: "Закрити", show: "Показати", nothing: "Нічого немає", stockNote: "Наявність підтверджуємо під час замовлення", priceNote: "Товари з ціною за запитом приховано.", emptyTitle: "Нічого не знайдено", emptyBody: "Такого поєднання в каталозі немає. Приберіть один із фільтрів або скиньте все." },
  de: { filters: "Filter", type: "Produktart", size: "Quastengröße", colour: "Farbe", price: "Preis, $", priceWord: "Preis", from: "von", to: "bis", large: "Groß", small: "Klein", tassels: "Quasten", asc: "Günstigste zuerst", desc: "Teuerste zuerst", reset: "Alles zurücksetzen", clear: "Zurücksetzen", remove: "Filter entfernen", chosen: "Ausgewählt", close: "Schließen", show: "Anzeigen", nothing: "Keine Treffer", stockNote: "Verfügbarkeit bestätigen wir bei der Bestellung", priceNote: "Artikel mit Preis auf Anfrage sind ausgeblendet.", emptyTitle: "Nichts gefunden", emptyBody: "Diese Kombination gibt es im Katalog nicht. Entfernen Sie einen Filter oder setzen Sie alles zurück." },
  en: { filters: "Filters", type: "Trimming type", size: "Tassel size", colour: "Colour", price: "Price, $", priceWord: "Price", from: "from", to: "to", large: "Large", small: "Small", tassels: "Tassels", asc: "Price: low to high", desc: "Price: high to low", reset: "Reset all", clear: "Reset", remove: "Remove filter", chosen: "Selected", close: "Close", show: "Show", nothing: "No matches", stockNote: "Availability is confirmed with your order", priceNote: "Items priced on request are hidden.", emptyTitle: "Nothing found", emptyBody: "The catalogue has no such combination. Remove one of the filters or reset them all." },
} satisfies Record<Locale, Record<string, string>>;

export function facetLabel(locale: Locale, key: FacetKey, value: string): string {
  if (key === "colours") return colourNames[locale][value as ColourId];
  if (key === "sizes") return filterCopy[locale][value as SizeId];
  return value === "tassels" ? filterCopy[locale].tassels : getDictionary(locale).categories[value as CategoryId];
}
