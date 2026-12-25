"use client";

/* eslint-disable @next/next/no-img-element */

import { useEffect, useState } from "react";
import { LoaderCircle, Save, WandSparkles } from "lucide-react";
import { colourSwatches, facetLabel } from "@/lib/catalog-filters";
import { colourIds, type ColourId } from "@/lib/product-colour";
import { coloursFromImage } from "@/lib/read-photo";

type Variant = { id: string; image: string; colours: string | null };
type Properties = { id: string; categoryId: string; variants: Variant[] };

export const saveProperties = (id: string, body: { categoryId?: string; variants?: Array<{ id: string; colours: string }> }) => fetch(`/api/admin/products/${encodeURIComponent(id)}/properties`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
export async function loadProperties(id: string): Promise<Properties | null> {
  const response = await fetch(`/api/admin/products/${encodeURIComponent(id)}/properties`, { cache: "no-store" });
  return response.ok ? (await response.json() as { data: Properties }).data : null;
}

/** Colours of a product that has just been imported, read from its photos. Returns how many photos are left for a person. */
export async function fillColours(id: string): Promise<number> {
  const product = await loadProperties(id);
  if (!product) return -1;
  const variants: Array<{ id: string; colours: string }> = [];
  for (const variant of product.variants) {
    if (variant.colours !== null) continue;
    const colours = await coloursFromImage(variant.image).catch(() => "");
    if (colours) variants.push({ id: variant.id, colours });
  }
  const missing = product.variants.filter((variant) => variant.colours === null).length - variants.length;
  if (variants.length && !(await saveProperties(id, { variants })).ok) return -1;
  return missing;
}

export function ProductProperties({ productId, categories, onSaved }: { productId: string; categories: ReadonlyArray<readonly [string, string]>; onSaved: (categoryId: string) => void }) {
  const [product, setProduct] = useState<Properties | null>(null);
  const [changed, setChanged] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  useEffect(() => {
    let live = true;
    loadProperties(productId).then((data) => { if (!live) return; if (data) setProduct(data); else setNote("Не удалось загрузить свойства."); }).catch(() => { if (live) setNote("Не удалось загрузить свойства."); });
    return () => { live = false; };
  }, [productId]);
  if (!product) return <div className="admin-properties"><p role="status">{note || "Загружаем свойства…"}</p></div>;

  const setColours = (id: string, colours: string) => {
    setProduct((current) => current && { ...current, variants: current.variants.map((variant) => variant.id === id ? { ...variant, colours } : variant) });
    setChanged((ids) => ids.includes(id) ? ids : [...ids, id]);
    setNote("");
  };
  const toggle = (variant: Variant, colour: ColourId) => {
    const own = (variant.colours || "").split(" ").filter(Boolean);
    if (!own.includes(colour) && own.length === 3) return setNote("У варианта может быть не больше трёх цветов.");
    setColours(variant.id, (own.includes(colour) ? own.filter((id) => id !== colour) : [...own, colour]).join(" "));
  };
  const read = async (variant: Variant) => {
    setBusy(true);
    const colours = await coloursFromImage(variant.image).catch(() => "");
    setBusy(false);
    if (colours) setColours(variant.id, colours); else setNote("По этому фото цвет определить не удалось, отметьте его сами.");
  };
  const save = async () => {
    setBusy(true);
    const response = await saveProperties(product.id, { categoryId: product.categoryId, variants: product.variants.filter((variant) => changed.includes(variant.id)).map((variant) => ({ id: variant.id, colours: variant.colours || "" })) }).catch(() => null);
    setBusy(false);
    if (!response?.ok) return setNote("Не удалось сохранить. Попробуйте ещё раз.");
    setChanged([]); setNote("Сохранено. На сайте появится в течение пяти минут."); onSaved(product.categoryId);
  };

  return <div className="admin-properties">
    <div className="admin-properties-head">
      <label>Тип и размер<select value={product.categoryId} onChange={(event) => { setProduct({ ...product, categoryId: event.target.value }); setNote(""); }}>{categories.map(([id, name]) => <option key={id} value={id}>{name}</option>)}</select></label>
      <button type="button" className="button primary" disabled={busy} onClick={() => void save()}>{busy ? <LoaderCircle className="spin" size={16} /> : <Save size={16} />}Сохранить свойства</button>
      <p role="status">{note}</p>
    </div>
    <ul>{product.variants.map((variant, index) => <li key={variant.id}>
      <img src={variant.image} alt="" loading="lazy" />
      <div role="group" aria-label={`Цвета варианта ${index + 1}`}>
        {colourIds.map((colour) => { const on = (variant.colours || "").split(" ").includes(colour); return <button key={colour} type="button" aria-pressed={on} onClick={() => toggle(variant, colour)}><i style={{ backgroundColor: colourSwatches[colour] }} />{facetLabel("ru", "colours", colour)}</button>; })}
        <button type="button" className="is-read" disabled={busy} onClick={() => void read(variant)}><WandSparkles size={14} />Определить по фото</button>
      </div>
    </li>)}</ul>
  </div>;
}
