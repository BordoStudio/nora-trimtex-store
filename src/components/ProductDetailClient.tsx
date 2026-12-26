"use client";

import { usd } from "@/lib/money";
import Image from "next/image";
import { CartAddIcon } from "@/components/CartAddIcon";
import { DesignerPriceLink } from "@/components/DesignerPriceLink";
import { Ruler, Scissors } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useDispatch } from "react-redux";
import type { Product } from "@/data/catalog";
import { getDictionary, type Locale } from "@/lib/i18n";
import { addSample } from "@/store/cartSlice";
import { flyToCart } from "@/lib/flyToCart";
import { notifyCartAddition } from "@/lib/cart-notifications";
import { ImageZoomMark, ImageZoomViewer, zoomLabels } from "@/components/ImageZoomViewer";
import { openContactChat } from "@/lib/contact-chat";
import { facetLabel } from "@/lib/catalog-filters";
import { nameWithoutSku } from "@/lib/product-name";

type DetailCopy = {
  collection: string;
  delivery: string;
  deliveryValue: string;
  dimensions: string;
  composition: string;
};

const labels = {
  ru: { choose: "Варианты товара", colour: "Цвет", dimensionsPhoto: "Схема размеров", sewingPhoto: "Схема пошива", enlarge: "Открыть фото", selected: "Выбран", close: "Закрыть", previous: "Предыдущее фото", next: "Следующее фото" },
  uk: { choose: "Варіанти товару", colour: "Колір", dimensionsPhoto: "Схема розмірів", sewingPhoto: "Схема пошиття", enlarge: "Відкрити фото", selected: "Обрано", close: "Закрити", previous: "Попереднє фото", next: "Наступне фото" },
  de: { choose: "Produktvarianten", colour: "Farbe", dimensionsPhoto: "Maßzeichnung", sewingPhoto: "Nähschema", enlarge: "Foto öffnen", selected: "Gewählt", close: "Schließen", previous: "Vorheriges Foto", next: "Nächstes Foto" },
  en: { choose: "Product options", colour: "Colour", dimensionsPhoto: "Dimensions diagram", sewingPhoto: "Sewing diagram", enlarge: "Open image", selected: "Selected", close: "Close", previous: "Previous image", next: "Next image" },
} satisfies Record<Locale, Record<string, string>>;

/* An article without a price goes to the basket as a question, and the page says so. */
const request: Record<Locale, { ask: string; priced: string; unpriced: string; question: string; of: string }> = {
  ru: { ask: "Запросить цену", priced: "Наличие, доставку и срок подтвердим до оплаты. Можно заказать образец.", unpriced: "Изделие попадёт в корзину. Отправьте заказ, и мы подтвердим цену, наличие и срок до оплаты.", question: "Задать вопрос", of: "из" },
  uk: { ask: "Запитати ціну", priced: "Наявність, доставку й термін підтвердимо до оплати. Можна замовити зразок.", unpriced: "Виріб потрапить до кошика. Надішліть замовлення, і ми підтвердимо ціну, наявність і термін до оплати.", question: "Поставити запитання", of: "з" },
  de: { ask: "Preis anfragen", priced: "Verfügbarkeit, Lieferung und Termin bestätigen wir vor der Zahlung. Muster sind bestellbar.", unpriced: "Der Artikel kommt in den Warenkorb. Senden Sie die Bestellung ab, und wir bestätigen Preis, Verfügbarkeit und Termin vor der Zahlung.", question: "Frage stellen", of: "von" },
  en: { ask: "Request a price", priced: "We confirm availability, delivery and lead time before payment. Samples can be ordered.", unpriced: "The article goes to your basket. Send the order and we will confirm price, availability and lead time before payment.", question: "Ask a question", of: "of" },
};

/* "Length: 1000 mm · Neck: 80 mm" reads better one per line, with the local unit. */
function lines(value: string | undefined, locale: Locale) {
  const text = locale === "ru" || locale === "uk" ? value?.replace(/(\d)\s*mm\b/g, "$1 мм") : value;
  return text?.replace(/(мм|mm)(?=[A-ZА-ЯЄІЇҐ])/g, "$1 · ").split(" · ").map((line, index) => <span key={index}>{line}</span>);
}

export function ProductDetailClient({ product, locale, categoryName, copy, initialVariantId, hasDesignerAccess = false }: { product: Product; locale: Locale; categoryName: string; copy: DetailCopy; initialVariantId?: string; hasDesignerAccess?: boolean }) {
  const dispatch = useDispatch();
  const t = getDictionary(locale);
  const l = labels[locale];
  const variants = product.variants.length ? product.variants : [{ id: `${product.id}-default`, image: product.image }];
  const initialIndex = Math.max(0, variants.findIndex((variant) => variant.id === initialVariantId));
  const [selectedId, setSelectedId] = useState(variants[initialIndex].id);
  const [activeImage, setActiveImage] = useState(Math.max(0, variants.filter((variant, index, all) => all.findIndex((item) => item.image === variant.image) === index).findIndex((variant) => variant.image === variants[initialIndex].image)));
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const [added, setAdded] = useState(false);
  const selectedIndex = Math.max(0, variants.findIndex((variant) => variant.id === selectedId));
  const selected = variants[selectedIndex];
  const colourGallery = variants.filter((variant, index, all) => all.findIndex((entry) => entry.image === variant.image) === index).map((variant) => ({ ...variant, kind: "colour" as const }));
  const dimensionGallery = product.dimensionImage
    ? [{ id: `${product.id}-dimensions`, image: product.dimensionImage, kind: "dimensions" as const }]
    : [];
  const technicalGallery = (product.technicalImages || []).map((item, index) => ({
    id: `${product.id}-${item.kind}-${index}`,
    image: item.image,
    kind: item.kind,
  }));
  const detailGallery = [...dimensionGallery, ...technicalGallery].filter((item, index, all) =>
    all.findIndex((entry) => entry.image === item.image) === index,
  );
  const lightboxGallery = [...colourGallery, ...detailGallery];
  const visibleImage = colourGallery[activeImage] || colourGallery[0];
  const viewerImage = lightboxIndex === null ? undefined : lightboxGallery[lightboxIndex];
  /* "Colour 2 — Grey, brown": the number is the supplier's order, the name comes from the photo or the admin. */
  const colourName = (variant: { colours?: string }) => (variant.colours || "").split(" ").filter(Boolean).map((id, index) => { const word = facetLabel(locale, "colours", id); return index ? word.toLowerCase() : word; }).join(", ");
  const colourLabel = (variant: { id: string; colours?: string }) => { const name = colourName(variant); return `${l.colour} ${variants.findIndex((item) => item.id === variant.id) + 1}${name ? ` — ${name}` : ""}`; };
  const imageLabel = visibleImage ? colourLabel(visibleImage) : product.name;
  const kind = nameWithoutSku(product.name, product.sku) || categoryName;
  const priced = product.priceUsd !== undefined || product.tradePriceHidden;
  const buttonLabel = added ? t.product.added : priced ? t.product.add : request[locale].ask;

  const chooseVariant = (id: string) => {
    setSelectedId(id);
    setAdded(false);
    const variant = variants.find((item) => item.id === id);
    const imageIndex = colourGallery.findIndex((item) => item.image === variant?.image);
    if (imageIndex >= 0) setActiveImage(imageIndex);
    const url = new URL(window.location.href);
    url.searchParams.set("variant", id);
    window.history.replaceState(window.history.state, "", url);
  };

  const add = () => {
    flyToCart(document.querySelector(".product-detail-image img"), selected.image);
    dispatch(addSample({
      lineId: `${product.id}:${selected.id}`,
      id: product.id,
      sku: product.sku,
      name: product.name,
      slug: product.slug,
      categoryId: product.categoryId,
      image: selected.image,
      variantId: selected.id,
      variantLabel: colourLabel(selected),
      priceUsd: product.priceUsd,
      tradePriceHidden: product.tradePriceHidden,
    }));
    void notifyCartAddition({ productId: product.id, sku: product.sku, slug: product.slug, variantId: selected.id, variantLabel: colourLabel(selected) }, locale);
    setAdded(true);
    window.setTimeout(() => setAdded(false), 1_400);
  };

  /* Phones: once the buy button has scrolled away, price and button wait at the bottom edge. */
  const actions = useRef<HTMLDivElement>(null);
  const [barOn, setBarOn] = useState<boolean>();
  useEffect(() => {
    const node = actions.current;
    if (!node) return;
    const observer = new IntersectionObserver(([entry]) => setBarOn(!entry.isIntersecting), { rootMargin: "-80px 0px 0px" });
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  const moveViewer = (direction: number) => setLightboxIndex((value) => {
    if (value === null) return null;
    return (value + direction + lightboxGallery.length) % lightboxGallery.length;
  });

  return <>
    <section className="product-detail">
      <div className="product-gallery">
        <button className="product-detail-image" onClick={() => setLightboxIndex(activeImage)} aria-label={l.enlarge}>
          <Image key={visibleImage.image} className="lv-swap" src={visibleImage.image} alt={`${product.name} — ${imageLabel}`} fill priority quality={95} sizes="(max-width: 900px) 100vw, 58vw" />
          <ImageZoomMark label={l.enlarge} />
        </button>
        {colourGallery.length > 1 && <div className="gallery-thumbs" aria-label={l.choose}>
          {colourGallery.map((item, index) => <button key={item.id} aria-pressed={index === activeImage} className={index === activeImage ? "active" : ""} onClick={() => { setActiveImage(index); chooseVariant(item.id); }} aria-label={colourLabel(item)} title={colourLabel(item)}>
            <Image src={item.image} alt="" fill sizes="90px" />
          </button>)}
        </div>}
      </div>
      <div className="product-detail-copy">
        <h1><span>{kind}</span> {product.sku}</h1>
        {!product.tradePriceHidden && <p className="product-detail-price">{product.priceUsd !== undefined ? `${usd(product.priceUsd)} / ${["tassels-large", "tassels-small", "holdbacks", "home", "samples"].includes(product.categoryId) ? t.product.each : t.product.meter}` : t.product.priceOnRequest}</p>}
        <DesignerPriceLink locale={locale} slug={product.slug} hasAccess={hasDesignerAccess} />
        {product.availability === "on_request" ? <button type="button" className="product-availability availability-chat-button is-on_request" onClick={() => openContactChat(product.sku)}><strong>{t.product.availability}:</strong><span>{t.product.availabilityOnRequest}</span></button> : <p className={`product-availability is-${product.availability}`}><strong>{t.product.availability}:</strong><span>{product.availability === "in_stock" ? t.product.inStock : product.availability === "low_stock" ? t.product.lowStock : t.product.preorder}{product.availableQuantity !== undefined ? ` · ${product.availableQuantity}` : ""}</span><button type="button" className="availability-chat-button" onClick={() => openContactChat(product.sku)}>{request[locale].question}</button></p>}
        {colourGallery.length > 1 && <p className="lv-colour-now" aria-live="polite">{l.colour}: <strong>{colourName(selected) || selectedIndex + 1}</strong> <small>{selectedIndex + 1} {request[locale].of} {variants.length}</small></p>}
        <div className="product-actions" ref={actions}>
          <button className={`button primary product-add-button${added ? " is-added" : ""}`} onClick={add} aria-live="polite"><span className="product-add-icon"><CartAddIcon added={added} /></span><span>{buttonLabel}</span></button>
          <p>{priced ? request[locale].priced : request[locale].unpriced}</p>
        </div>
        <dl className="product-specifications"><div><dt>{copy.dimensions}</dt><dd>{lines(product.dimensions, locale)}</dd></div><div><dt>{copy.composition}</dt><dd>{lines(product.composition, locale)}</dd></div><div><dt>{copy.collection}</dt><dd>{categoryName}</dd></div><div><dt>{copy.delivery}</dt><dd>{copy.deliveryValue}</dd></div></dl>
      </div>
    </section>
    {/* Outside the page, whose sections are layered over one another. */}
    {barOn !== undefined && createPortal(<div className={`buy-bar${barOn ? " is-on" : ""}`} inert={!barOn}>
      <span><small>{product.sku}{variants.length > 1 ? ` · ${l.colour} ${selectedIndex + 1}` : ""}</small>{!product.tradePriceHidden && <strong>{product.priceUsd !== undefined ? `${usd(product.priceUsd)} / ${["tassels-large", "tassels-small", "holdbacks", "home", "samples"].includes(product.categoryId) ? t.product.each : t.product.meter}` : t.product.priceOnRequest}</strong>}</span>
      <button type="button" className="button primary" onClick={add}>{buttonLabel}</button>
    </div>, document.body)}
    {detailGallery.length > 0 && <section className={`product-detail-media${detailGallery.length > 1 ? " is-pair" : ""}`} aria-label={l.dimensionsPhoto}>
      {detailGallery.map((item, index) => {
        const label = item.kind === "sewing" ? l.sewingPhoto : l.dimensionsPhoto;
        const Icon = item.kind === "sewing" ? Scissors : Ruler;
        return <figure key={item.id}>
          <figcaption><Icon />{label}</figcaption>
          <button onClick={() => setLightboxIndex(colourGallery.length + index)} aria-label={`${l.enlarge}: ${label}`}>
            <Image src={item.image} alt={`${product.name} — ${label}`} width={1400} height={1400} sizes="(max-width: 900px) 100vw, 600px" quality={90} />
            <ImageZoomMark label={l.enlarge} />
          </button>
        </figure>;
      })}
    </section>}
    <ImageZoomViewer
      src={viewerImage?.image || visibleImage.image}
      alt={`${product.name} — ${viewerImage?.kind === "sewing" ? l.sewingPhoto : viewerImage?.kind === "dimensions" ? l.dimensionsPhoto : imageLabel}`}
      open={lightboxIndex !== null}
      onClose={() => setLightboxIndex(null)}
      labels={zoomLabels[locale]}
      onPrevious={lightboxGallery.length > 1 ? () => moveViewer(-1) : undefined}
      onNext={lightboxGallery.length > 1 ? () => moveViewer(1) : undefined}
      previousSrc={lightboxIndex !== null && lightboxGallery.length > 1 ? lightboxGallery[(lightboxIndex - 1 + lightboxGallery.length) % lightboxGallery.length].image : undefined}
      nextSrc={lightboxIndex !== null && lightboxGallery.length > 1 ? lightboxGallery[(lightboxIndex + 1) % lightboxGallery.length].image : undefined}
      counter={lightboxIndex !== null && lightboxGallery.length > 1 ? `${lightboxIndex + 1} / ${lightboxGallery.length}` : undefined}
    />
  </>;
}
