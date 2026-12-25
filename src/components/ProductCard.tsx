"use client";

import { usd } from "@/lib/money";
import Image from "next/image";
import { CartAddIcon } from "@/components/CartAddIcon";
import { DesignerPriceLink } from "@/components/DesignerPriceLink";
import Link from "next/link";
import { useEffect, useRef, useState, type MouseEvent } from "react";
import { useDispatch } from "react-redux";
import type { Product } from "@/data/catalog";
import { formatColourways, getDictionary, type Locale } from "@/lib/i18n";
import { ImageZoomButton, ImageZoomViewer, zoomLabels } from "@/components/ImageZoomViewer";
import { cardName } from "@/lib/product-name";
import { openContactChat } from "@/lib/contact-chat";
import { addSample } from "@/store/cartSlice";
import { flyToCart } from "@/lib/flyToCart";
import { notifyCartAddition } from "@/lib/cart-notifications";

export function ProductCard({ product, locale, hasDesignerAccess = false, variantId, oneColour = false }: { product: Product; locale: Locale; hasDesignerAccess?: boolean; variantId?: string; /** The list is filtered by colour: do not play the others. */ oneColour?: boolean }) {
  const t = getDictionary(locale);
  const dispatch = useDispatch();
  const [zoomed, setZoomed] = useState(false);
  const [added, setAdded] = useState(false);
  const card = useRef<HTMLElement>(null);
  const [playing, setPlaying] = useState(false);
  const [shown, setShown] = useState(0);
  const [colours, setColours] = useState<string[]>([]);
  const asked = useRef(false);
  const count = colours.length;
  const name = cardName(product.name, product.sku, t.categories[product.categoryId]);
  const href = `/${locale}/product/${product.slug}${variantId ? `?variant=${encodeURIComponent(variantId)}` : ""}`;
  const hasColours = product.variantCount > 1 && !oneColour;

  /* Colours play through on hover; on touch screens, while the card crosses the middle of the screen. */
  useEffect(() => {
    const node = card.current;
    if (!node || !hasColours || !window.matchMedia("(hover: none)").matches || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const observer = new IntersectionObserver(([entry]) => setPlaying(entry.isIntersecting), { rootMargin: "-38% 0px -38% 0px" });
    observer.observe(node);
    return () => observer.disconnect();
  }, [hasColours]);
  useEffect(() => {
    if (!playing || !hasColours || asked.current) return;
    const timer = window.setTimeout(() => {
      asked.current = true;
      fetch(`/api/colours?v=2&slug=${encodeURIComponent(product.slug)}`)
        .then((response) => response.ok ? response.json() as Promise<{ data: string[] }> : { data: [] })
        .then(({ data }) => setColours([product.image, ...data.filter((image) => image !== product.image)]))
        .catch(() => { asked.current = false; });
    }, 180);
    return () => window.clearTimeout(timer);
  }, [playing, hasColours, product.slug, product.image]);
  useEffect(() => {
    if (!playing || count < 2) return;
    const first = window.setTimeout(() => setShown(1), 350);
    const timer = window.setInterval(() => setShown((index) => (index + 1) % count), 1500);
    return () => { window.clearTimeout(first); window.clearInterval(timer); setShown(0); };
  }, [playing, count]);

  const add = (event: MouseEvent<HTMLButtonElement>) => {
    const variant = product.variants[0];
    const image = variant?.image || product.image;
    flyToCart(event.currentTarget.closest(".product-card")?.querySelector(".product-image-wrap img") || null, image);
    dispatch(addSample({
      lineId: `${product.id}:${variant?.id || "default"}`,
      id: product.id,
      sku: product.sku,
      name: product.name,
      slug: product.slug,
      categoryId: product.categoryId,
      image,
      variantId: variant?.id,
      priceUsd: product.priceUsd,
      tradePriceHidden: product.tradePriceHidden,
    }));
    void notifyCartAddition({ productId: product.id, sku: product.sku, slug: product.slug, variantId: variant?.id }, locale);
    setAdded(true);
    window.setTimeout(() => setAdded(false), 1_400);
  };

  return <article className="product-card" ref={card} onPointerEnter={(event) => { if (event.pointerType === "mouse") setPlaying(true); }} onPointerLeave={(event) => { if (event.pointerType === "mouse") setPlaying(false); }}>
    <Link className="product-card-link" href={href} aria-label={`${product.sku} — ${product.name}`}>
      <div className="product-image-wrap">
        <Image src={product.image} alt={product.name} fill sizes="(max-width: 700px) 50vw, 25vw" quality={90} />
        {playing && colours.slice(1).map((image, index) => <Image key={image} className={`lv-colour${shown === index + 1 ? " is-shown" : ""}`} src={image} alt="" fill sizes="(max-width: 700px) 50vw, 25vw" quality={90} loading="eager" />)}
        {count > 1 && <span className={`lv-dashes${playing ? " is-shown" : ""}`} aria-hidden="true">{colours.map((image, index) => <i key={image} className={shown === index ? "is-on" : ""} />)}</span>}
        {product.isNew && <span className="new-badge">{t.product.new}</span>}
      </div>
      <div className="product-meta">
      <div><small>{t.categories[product.categoryId]}</small><h3>{product.sku}</h3></div>
      <span>{formatColourways(locale, product.variantCount)}</span>
      </div>
      {name && <span className="original-name">{name}</span>}
    </Link>
    <div className="product-card-commerce">
      {product.availability === "on_request"
        ? <button type="button" className="product-stock availability-chat-button is-on_request" onClick={() => openContactChat(product.sku)}>{t.product.availabilityOnRequest}</button>
        : <Link className={`product-stock is-${product.availability}`} href={href}>{product.availability === "in_stock" ? t.product.inStock : product.availability === "low_stock" ? t.product.lowStock : t.product.preorder}{product.availableQuantity !== undefined ? ` · ${product.availableQuantity}` : ""}</Link>}
      {!product.tradePriceHidden && <Link className="product-price" href={href}>{product.priceUsd !== undefined ? `${usd(product.priceUsd)} / ${["tassels-large", "tassels-small", "holdbacks", "home", "samples"].includes(product.categoryId) ? t.product.each : t.product.meter}` : t.product.priceOnRequest}</Link>}
    </div>
    <div className="product-card-footer">
      <DesignerPriceLink locale={locale} slug={product.slug} hasAccess={hasDesignerAccess} />
      <button type="button" className={`card-add-button${added ? " is-added" : ""}`} onClick={add} aria-label={added ? t.product.added : t.product.add} aria-live="polite">
        <CartAddIcon added={added} />
      </button>
    </div>
    <ImageZoomButton className="is-card" label={zoomLabels[locale].zoomIn} onClick={() => setZoomed(true)} />
    <ImageZoomViewer src={product.image} alt={`${product.sku} — ${product.name}`} open={zoomed} onClose={() => setZoomed(false)} labels={zoomLabels[locale]} />
  </article>;
}
