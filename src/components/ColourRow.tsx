import Link from "next/link";
import { facetLabel } from "@/lib/catalog-filters";
import type { ColourId } from "@/lib/product-colour";
import type { Locale } from "@/lib/i18n";

/* One real tassel per colour, cut out of the catalogue photos: width of the 760 px high picture and the article it shows. */
const tassels: Array<[ColourId, number, string]> = [["white", 128, "MB8128CY"], ["milk", 170, "MB942AY"], ["beige", 134, "MB8128CY"], ["gold", 133, "MB8128CY"], ["orange", 272, "MB8044Y"], ["brown", 124, "MB8128CY"], ["red", 117, "MB8133Y"], ["burgundy", 276, "MB8044Y"], ["pink", 134, "MB8133Y"], ["purple", 124, "MB8133Y"], ["blue", 114, "SBM8005Y"], ["sky", 120, "MB8133Y"], ["turquoise", 112, "SBM8005Y"], ["green", 113, "SBM8005Y"], ["grey", 122, "MB8128CY"], ["black", 124, "MB8128CY"]];
const titles: Record<Locale, string> = { ru: "Подберите по цвету", uk: "Оберіть за кольором", de: "Nach Farbe auswählen", en: "Choose by colour" };

export function ColourRow({ locale }: { locale: Locale }) {
  return <section className="nh-colours">
    <h2>{titles[locale]}</h2>
    <ul>{tassels.map(([colour, width, article]) => <li key={colour}><Link href={`/${locale}/catalog?colour=${colour}`}>
      <img src={`/brand/home/hang-${colour}.webp?v=2`} alt="" width={width} height={760} loading="lazy" decoding="async" />
      <span>{facetLabel(locale, "colours", colour)}<small>{article}</small></span>
    </Link></li>)}</ul>
  </section>;
}
