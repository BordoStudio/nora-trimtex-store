import type { CSSProperties } from "react";
import Link from "next/link";
import { facetLabel } from "@/lib/catalog-filters";
import type { ColourId } from "@/lib/product-colour";
import type { Locale } from "@/lib/i18n";

/* One real tassel per colour, articles and order chosen by the owner, cut out of the catalogue photos: width of the 760 px high picture, width of the tassel itself below the cord (keeps neighbours apart) and the article it shows. */
const tassels: Array<[ColourId, number, number, string]> = [["white", 128, 98, "MB8128CY"], ["milk", 170, 167, "MB942AY"], ["beige", 255, 124, "MBS981Y"], ["gold", 143, 133, "MB8137Y"], ["orange", 100, 69, "SB8078AY"], ["pink", 256, 101, "MBR8051AY"], ["red", 154, 103, "MB970Y"], ["burgundy", 164, 163, "MB942AY"], ["purple", 165, 142, "MB982A"], ["sky", 137, 136, "MB8084Y"], ["blue", 114, 108, "SBM8005Y"], ["turquoise", 112, 109, "SBM8005Y"], ["green", 113, 110, "SBM8005Y"], ["brown", 124, 101, "MB8128CY"], ["grey", 122, 99, "MB8128CY"], ["black", 124, 102, "MB8128CY"]];
const titles: Record<Locale, string> = { ru: "Подберите по цвету", uk: "Оберіть за кольором", de: "Nach Farbe auswählen", en: "Choose by colour" };

export function ColourRow({ locale }: { locale: Locale }) {
  return <section className="nh-colours">
    <h2>{titles[locale]}</h2>
    <ul>{tassels.map(([colour, width, body, article]) => <li key={colour} style={{ "--body": body } as CSSProperties}><Link href={`/${locale}/catalog?colour=${colour}`}>
      <img src={`/brand/home/hang-${colour}.webp?v=3`} alt="" width={width} height={760} loading="lazy" decoding="async" />
      <span>{facetLabel(locale, "colours", colour)}<small>{article}</small></span>
    </Link></li>)}</ul>
  </section>;
}
