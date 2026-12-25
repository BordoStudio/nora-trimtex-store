"use client";

import { sampleCover } from "@/lib/sample-covers";
import Image from "next/image";
import { CartAddIcon } from "@/components/CartAddIcon";
import { DesignerPriceLink } from "@/components/DesignerPriceLink";
import { BookOpen } from "lucide-react";
import { useState } from "react";
import { useDispatch } from "react-redux";
import type { Product } from "@/data/catalog";
import { flyToCart } from "@/lib/flyToCart";
import { notifyCartAddition } from "@/lib/cart-notifications";
import { getDictionary, type Locale } from "@/lib/i18n";
import { addSample } from "@/store/cartSlice";
import { ImageZoomButton, ImageZoomMark, ImageZoomViewer, zoomLabels } from "@/components/ImageZoomViewer";
import { openContactChat } from "@/lib/contact-chat";

const copy = {
  ru: {
    eyebrow: "КАТАЛОГ ОБРАЗЦОВ",
    body: "Листайте страницы каталога, чтобы увидеть сочетания изделий, доступные цвета и артикулы в одной раскладке.",
    pages: "страниц",
    add: "Добавить каталог",
    added: "Каталог добавлен",
    open: "Открыть страницу",
    close: "Закрыть",
    layout: "РАСКЛАДКА КАТАЛОГА",
  },
  uk: {
    eyebrow: "КАТАЛОГ ЗРАЗКІВ",
    body: "Гортайте сторінки каталогу, щоб побачити поєднання виробів, доступні кольори й артикули в одній розкладці.",
    pages: "сторінок",
    add: "Додати каталог",
    added: "Каталог додано",
    open: "Відкрити сторінку",
    close: "Закрити",
    layout: "РОЗКЛАДКА КАТАЛОГУ",
  },
  de: {
    eyebrow: "MUSTERKATALOG",
    body: "Blättern Sie durch die Katalogseiten, um Artikelkombinationen, verfügbare Farben und Artikelnummern in einer Übersicht zu sehen.",
    pages: "Seiten",
    add: "Katalog hinzufügen",
    added: "Katalog hinzugefügt",
    open: "Seite öffnen",
    close: "Schließen",
    layout: "KATALOGÜBERSICHT",
  },
  en: {
    eyebrow: "SAMPLE CATALOGUE",
    body: "Browse the catalogue pages to see product combinations, available colours and article numbers together in one layout.",
    pages: "pages",
    add: "Add catalogue",
    added: "Catalogue added",
    open: "Open page",
    close: "Close",
    layout: "CATALOGUE LAYOUT",
  },
} satisfies Record<Locale, Record<string, string>>;

export function SampleCatalogDetail({ product, locale, pages, hasDesignerAccess = false }: { product: Product; locale: Locale; pages: string[]; hasDesignerAccess?: boolean }) {
  const dispatch = useDispatch();
  const t = getDictionary(locale);
  const l = copy[locale];
  const variant = product.variants[0] || { id: `${product.id}-default` };
  const cover = sampleCover(product);
  const isBook = product.sku.startsWith("Y-DL-");
  const [added, setAdded] = useState(false);
  const [openedPage, setOpenedPage] = useState<string>();
  const viewerPages = [cover, ...pages].filter((page, index, all) => all.indexOf(page) === index);
  const openedIndex = openedPage ? Math.max(0, viewerPages.indexOf(openedPage)) : 0;
  const moveOpenedPage = (direction: number) => setOpenedPage(viewerPages[(openedIndex + direction + viewerPages.length) % viewerPages.length]);

  const add = () => {
    flyToCart(document.querySelector(".sample-catalog-cover img"), cover);
    dispatch(addSample({
      lineId: `${product.id}:${variant.id}`,
      id: product.id,
      sku: product.sku,
      name: product.name,
      slug: product.slug,
      categoryId: product.categoryId,
      image: cover,
      variantId: variant.id,
      priceUsd: product.priceUsd,
      tradePriceHidden: product.tradePriceHidden,
    }));
    void notifyCartAddition({ productId: product.id, sku: product.sku, slug: product.slug, variantId: variant.id }, locale);
    setAdded(true);
    window.setTimeout(() => setAdded(false), 1_400);
  };

  return <>
    <section className="sample-catalog-hero">
      <div className="sample-catalog-cover">
        <Image src={cover} alt={product.name} fill priority quality={95} sizes="(max-width: 760px) 92vw, 38vw" />
        <ImageZoomButton label={zoomLabels[locale].zoomIn} onClick={() => setOpenedPage(cover)} />
      </div>
      <div className="sample-catalog-hero-copy">
        <p className="eyebrow">{l.eyebrow}</p>
        <h1>{product.sku}</h1><DesignerPriceLink locale={locale} slug={product.slug} hasAccess={hasDesignerAccess} />
        <h2>{product.name}</h2>
        <p>{l.body}</p>
        <div className="sample-catalog-summary"><BookOpen /><span>{pages.length} {l.pages}</span></div>
        {product.availability === "on_request" ? <button type="button" className="product-availability availability-chat-button is-on_request" onClick={() => openContactChat(product.sku)}><strong>{t.product.availability}:</strong><span>{t.product.availabilityOnRequest}</span></button> : <p className={`product-availability is-${product.availability}`}><strong>{t.product.availability}:</strong><span>{product.availability === "in_stock" ? t.product.inStock : product.availability === "low_stock" ? t.product.lowStock : t.product.preorder}</span></p>}
        <div className="product-actions">
          <button className={`button primary product-add-button${added ? " is-added" : ""}`} onClick={add} aria-live="polite"><span className="product-add-icon"><CartAddIcon added={added} /></span><span>{added ? l.added : l.add}</span></button>
        </div>
      </div>
    </section>

    <section className="sample-layout-section">
      <div className="sample-layout-heading">
        <p className="eyebrow">{l.layout}</p>
        <span>{product.sku} · {pages.length} {l.pages}</span>
      </div>
      <div className="sample-layout-pages">
        {pages.map((page, index) => <button key={page} className="sample-layout-page" type="button" onClick={() => setOpenedPage(page)} aria-label={`${l.open} ${index + 1}`}>
          <Image src={page} alt={`${product.sku} — ${l.layout.toLocaleLowerCase(locale)} ${index + 1}`} width={1200} height={isBook ? 1780 : 1200} sizes="(max-width: 900px) 100vw, 640px" quality={90} loading={index < 2 ? "eager" : "lazy"} />
          <ImageZoomMark label={String(index + 1).padStart(2, "0")} />
        </button>)}
      </div>
    </section>

    <ImageZoomViewer
      src={openedPage || cover}
      alt={product.sku}
      open={Boolean(openedPage)}
      onClose={() => setOpenedPage(undefined)}
      labels={zoomLabels[locale]}
      onPrevious={viewerPages.length > 1 ? () => moveOpenedPage(-1) : undefined}
      onNext={viewerPages.length > 1 ? () => moveOpenedPage(1) : undefined}
      previousSrc={viewerPages.length > 1 ? viewerPages[(openedIndex - 1 + viewerPages.length) % viewerPages.length] : undefined}
      nextSrc={viewerPages.length > 1 ? viewerPages[(openedIndex + 1) % viewerPages.length] : undefined}
      counter={viewerPages.length > 1 ? `${openedIndex + 1} / ${viewerPages.length}` : undefined}
    />
  </>;
}
