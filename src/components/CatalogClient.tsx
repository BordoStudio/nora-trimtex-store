"use client";

import { useSearchParams } from "next/navigation";
import { ArrowUpDown, Search, SlidersHorizontal, X } from "lucide-react";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type MouseEvent } from "react";
import type { Product } from "@/data/catalog";
import { categoryIds, type CategoryId } from "@/data/categories";
import { categorySelection, emptySelection, exactCategory, facetLabel, filterCopy, filterProducts, inColour, readSelection, writeSelection, type FacetKey, type Selection, type SortId } from "@/lib/catalog-filters";
import { rememberPlace, takePlace } from "@/lib/catalog-place";
import { getDictionary, type Locale } from "@/lib/i18n";
import { CatalogBanner } from "./CatalogBanner";
import { CatalogFilters, useDraft } from "./CatalogFilters";
import { DesignerPriceLink } from "./DesignerPriceLink";
import { ProductCard } from "./ProductCard";
import { SampleCatalogCard } from "./SampleCatalogCard";

const sampleCopy = {
  ru: { all: "Все каталоги", books: "Книги образцов", cards: "Карты образцов и боксы", results: "каталогов", search: "Поиск каталога или артикула" },
  uk: { all: "Усі каталоги", books: "Книги зразків", cards: "Карти зразків і бокси", results: "каталогів", search: "Пошук каталогу або артикула" },
  de: { all: "Alle Kataloge", books: "Musterbücher", cards: "Musterkarten & Boxen", results: "Kataloge", search: "Katalog oder Artikel suchen" },
  en: { all: "All catalogues", books: "Sample books", cards: "Sample cards & boxes", results: "catalogues", search: "Search catalogue or article" },
} satisfies Record<Locale, Record<string, string>>;

export type CatalogIntros = Record<CategoryId | "all" | "tassels", { title: string; body: string }>;
const pageSize = 36;
const facets: FacetKey[] = ["types", "sizes", "colours"];

export function CatalogClient({ locale, products, intros, hasDesignerAccess = false }: { locale: Locale; products: Product[]; intros: CatalogIntros; hasDesignerAccess?: boolean }) {
  const t = getDictionary(locale);
  const copy = filterCopy[locale];
  const params = useSearchParams();
  const address = params.toString();
  const selection = useMemo(() => readSelection(new URLSearchParams(address)), [address]);
  const { products: found, counts } = useMemo(() => filterProducts(products, selection), [products, selection]);

  const [sheetOpen, setSheetOpen] = useState(false);
  const [sampleType, setSampleType] = useState<"all" | "books" | "cards">("all");
  const [more, setMore] = useState({ address, count: pageSize });
  const visibleCount = more.address === address ? more.count : pageSize;
  const sheet = useRef<HTMLDialogElement>(null);
  const sheetStep = useRef(false);
  const chips = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const types = useRef<HTMLDivElement>(null);

  /* Back from a product: as many cards as before, and the opened one where it was on the screen. */
  const here = `/${locale}/catalog${address ? `?${address}` : ""}`;
  const remember = (event: MouseEvent<HTMLElement>) => {
    const link = (event.target as HTMLElement).closest<HTMLAnchorElement>('a[href*="/product/"]');
    const card = link?.closest("article");
    if (link && card) rememberPlace(here, { count: visibleCount, sampleType, card: link.pathname, top: card.getBoundingClientRect().top });
  };
  useLayoutEffect(() => {
    const place = takePlace(here);
    if (!place) return;
    // Known only in the browser, so it cannot be the first state; before the paint nobody sees the change.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setMore({ address, count: Math.max(pageSize, place.count) });
    setSampleType(place.sampleType);
    if (!place.card) return;
    const align = () => {
      const link = [...(list.current?.querySelectorAll<HTMLAnchorElement>("article a") || [])].find((item) => item.pathname === place.card);
      const card = link?.closest("article");
      if (card) window.scrollBy({ top: card.getBoundingClientRect().top - (place.top ?? 0), behavior: "instant" });
    };
    // Banner and pictures above may still settle; the visitor's own scrolling ends it.
    const timers = [0, 60, 180, 430, 800].map((delay) => window.setTimeout(align, delay));
    const stop = () => timers.forEach((timer) => window.clearTimeout(timer));
    const signs = ["wheel", "touchstart", "keydown", "pointerdown"] as const;
    signs.forEach((sign) => window.addEventListener(sign, stop, { once: true, passive: true }));
    return () => { stop(); signs.forEach((sign) => window.removeEventListener(sign, stop)); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  /* Ticks make a step in the history, typing does not. Inside the phone sheet the whole visit is one step. */
  const change = (update: (current: Selection) => Selection, step: "push" | "replace" = "push") => {
    const next = writeSelection(update(readSelection(new URLSearchParams(window.location.search))));
    const url = `${window.location.pathname}${next}`;
    if (url === `${window.location.pathname}${window.location.search}`) return;
    const replace = step === "replace" || (sheet.current?.open && sheetStep.current);
    if (sheet.current?.open) sheetStep.current = true;
    try { window.history[replace ? "replaceState" : "pushState"](null, "", url); } catch { /* the browser limits very frequent changes */ }
  };
  /* After a choice the list starts from its first product again. */
  const toList = (always = false) => {
    const node = list.current;
    if (!node || sheet.current?.open) return;
    const top = node.getBoundingClientRect().top + window.scrollY - (window.innerWidth > 1000 ? 110 : 152);
    if (always || window.scrollY > top) window.scrollTo({ top, behavior: "instant" });
  };
  const digits = (value: number) => value ? String(value) : "";
  const query = useDraft(selection.query, (value) => change((current) => ({ ...current, query: value }), "replace"));
  const from = useDraft(digits(selection.from), (value) => change((current) => ({ ...current, from: Number(value) || 0 }), "replace"));
  const to = useDraft(digits(selection.to), (value) => change((current) => ({ ...current, to: Number(value) || 0 }), "replace"));

  const toggle = (key: FacetKey, value: string) => {
    change((current) => {
      const values = current[key] as string[];
      return { ...current, [key]: values.includes(value) ? values.filter((item) => item !== value) : [...values, value] };
    });
    toList();
  };
  const reset = () => {
    [query, from, to].forEach((field) => field.clear());
    setSampleType("all");
    change((current) => ({ ...emptySelection, sort: current.sort }));
  };

  const category = exactCategory(selection);
  const scene = category || (selection.types.length === 1 && selection.types[0] === "tassels" ? "tassels" : "all");
  const isSamples = category === "samples";
  const listed = isSamples && sampleType !== "all" ? found.filter((product) => product.sku.startsWith(sampleType === "books" ? "Y-DL-" : "YK-DL-")) : found;

  const chosen: Array<{ id: string; label: string; facet?: [FacetKey, string] }> = facets.flatMap((key) => (selection[key] as string[]).map((value) => ({ id: `${key}-${value}`, label: facetLabel(locale, key, value), facet: [key, value] })));
  if (selection.from || selection.to) chosen.push({
    id: "price",
    label: [copy.priceWord, selection.from && `${copy.from} $${selection.from}`, selection.to && `${copy.to} $${selection.to}`].filter(Boolean).join(" "),
  });
  const removeChip = (index: number) => {
    const { facet } = chosen[index];
    if (facet) toggle(...facet);
    else { from.clear(); to.clear(); change((current) => ({ ...current, from: 0, to: 0 })); }
    // keep the keyboard where it was: on the next label, or on the search field after the last one
    window.requestAnimationFrame(() => window.setTimeout(() => {
      const left = chips.current?.querySelectorAll<HTMLButtonElement>(".cf-chip");
      (left?.length ? left[Math.min(index, left.length - 1)] : search.current)?.focus({ preventScroll: true });
    }, 60));
  };

  /* Arriving from the home page, the chosen category may sit beyond the edge of the strip. */
  useEffect(() => {
    const strip = types.current;
    const pressed = strip?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (strip && pressed) strip.scrollTo({ left: pressed.offsetLeft - (strip.clientWidth - pressed.offsetWidth) / 2, behavior: "smooth" });
  }, [category]);
  useEffect(() => {
    const wide = window.matchMedia("(min-width: 1001px)");
    const close = () => { if (wide.matches) sheet.current?.close(); };
    wide.addEventListener("change", close);
    return () => { wide.removeEventListener("change", close); document.documentElement.classList.remove("has-sheet"); };
  }, []);
  const openSheet = () => { sheetStep.current = false; setSheetOpen(true); sheet.current?.showModal(); document.documentElement.classList.add("has-sheet"); };
  const sheetClosed = () => { setSheetOpen(false); document.documentElement.classList.remove("has-sheet"); toList(sheetStep.current); };

  const form = <CatalogFilters locale={locale} selection={selection} counts={counts} from={from} to={to} onToggle={toggle} />;
  const everything = !selection.types.length && !selection.sizes.length;

  return <>
    <CatalogBanner key={scene} category={scene === "all" ? undefined : scene === "tassels" ? "tassels-large" : scene} title={intros[scene].title} body={intros[scene].body} />
    <section className={`catalog-page is-live${isSamples ? " samples-page" : ""}`}>
      <div className="catalog-toolbar">
        <label className="search-field"><Search size={18} /><input ref={search} value={query.draft} aria-label={t.catalog.search} onChange={(event) => query.setDraft(event.target.value)} placeholder={isSamples ? sampleCopy[locale].search : t.catalog.search} /></label>
        <div className="cf-bar">
          <button type="button" className="cf-open" aria-haspopup="dialog" onClick={openSheet}><SlidersHorizontal size={18} />{copy.filters}{chosen.length > 0 && <b>{chosen.length}</b>}</button>
          <label className="sort-field"><ArrowUpDown size={17} /><span>{t.catalog.sort}</span><select value={selection.sort} onChange={(event) => { const sort = event.target.value as SortId; change((current) => ({ ...current, sort })); toList(); }}>
          <option value="catalog">{t.catalog.catalogOrder}</option><option value="price-asc">{copy.asc}</option><option value="price-desc">{copy.desc}</option><option value="sku">{t.catalog.sku}</option>
        </select></label>
        </div>
      </div>
      <div className="lv-types" ref={types} role="group" aria-label={t.nav.catalog}>{(["all", ...categoryIds] as const).map((id) => <button key={id} type="button" aria-pressed={id === "all" ? everything : category === id} onClick={() => change((current) => ({ ...current, types: [], sizes: [], ...(id === "all" ? {} : categorySelection(id)) }))}><img src={`/brand/home/thumb-${id}.webp?v=2`} alt="" width={240} height={240} loading="lazy" /><span>{id === "all" ? t.catalog.all : t.categories[id]}</span></button>)}</div>
      <div className="cf-layout" ref={list}>
        <aside className="cf-side" aria-label={copy.filters}>{form}</aside>
        <div className="cf-list" onClickCapture={remember}>
          {isSamples && <div className="sample-catalog-tabs" aria-label={t.categories.samples}>
            {(["all", "books", "cards"] as const).map((id) => <button key={id} className={sampleType === id ? "active" : ""} onClick={() => setSampleType(id)}>{sampleCopy[locale][id]}</button>)}
          </div>}
          <div className="cf-head"><div className="result-count" role="status" aria-live="polite"><span>{listed.length} {isSamples ? sampleCopy[locale].results : t.catalog.results}</span></div><p>{copy.stockNote}</p><DesignerPriceLink locale={locale} hasAccess={hasDesignerAccess} /></div>
          {chosen.length > 0 && <div className="cf-chips" ref={chips} role="group" aria-label={copy.chosen}>
            {chosen.map((item, index) => <button key={item.id} type="button" className="cf-chip" aria-label={`${copy.remove}: ${item.label}`} onClick={() => removeChip(index)}>{item.label}<X size={15} aria-hidden="true" /></button>)}
            <button type="button" className="cf-reset" onClick={() => { reset(); search.current?.focus({ preventScroll: true }); }}>{copy.reset}</button>
          </div>}
          {listed.length === 0 && <div className="catalog-empty"><h2>{copy.emptyTitle}</h2><p>{copy.emptyBody}</p><button type="button" className="button outline" onClick={reset}>{copy.reset}</button></div>}
          {isSamples
            ? <div className="sample-catalog-grid">{listed.slice(0, visibleCount).map((product) => <SampleCatalogCard key={product.id} product={product} locale={locale} hasDesignerAccess={hasDesignerAccess} />)}</div>
            : <div className="product-grid">{listed.slice(0, visibleCount).map((product) => { const shown = inColour(product, selection.colours); return <ProductCard key={`${product.id}-${shown.variantId || ""}`} product={shown.product} variantId={shown.variantId} oneColour={selection.colours.length > 0} locale={locale} />; })}</div>}
          {visibleCount < listed.length && <div className="center"><button type="button" className="button outline" onClick={() => { const count = visibleCount + pageSize; setMore({ address, count }); rememberPlace(here, { count, sampleType }); }}>{t.catalog.loadMore}</button></div>}
        </div>
      </div>
      <dialog className="cf-sheet" ref={sheet} aria-label={copy.filters} onClose={sheetClosed}>
        <div className="cf-sheet-head"><h2>{copy.filters}</h2><button type="button" aria-label={copy.close} onClick={() => sheet.current?.close()}><X size={22} /></button></div>
        <div className="cf-sheet-body">{sheetOpen && form}</div>
        <div className="cf-sheet-foot"><button type="button" className="button outline" onClick={reset}>{copy.clear}</button><button type="button" className="button primary" onClick={() => sheet.current?.close()}>{listed.length ? `${copy.show}: ${listed.length}` : copy.nothing}</button></div>
      </dialog>
    </section>
  </>;
}
