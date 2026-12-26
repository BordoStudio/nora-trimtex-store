"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { LivingScene } from "@/components/LivingScene";
import type { Locale } from "@/lib/i18n";

/* Real article MB952TY, chosen by the owner, in five of its catalogue colours; `variant` opens that colour. */
const colours = [
  { id: "ochre", variant: "19450", dot: "#c9a04e", ground: "#0d3238", name: { ru: "Золото", uk: "Золото", de: "Gold", en: "Gold" } },
  { id: "coral", variant: "19455", dot: "#b8705a", ground: "#3a1020", name: { ru: "Терракота", uk: "Теракота", de: "Terrakotta", en: "Terracotta" } },
  { id: "rose", variant: "19456", dot: "#e2c8b4", ground: "#1c3324", name: { ru: "Пудра", uk: "Пудра", de: "Puder", en: "Powder" } },
  { id: "smoke", variant: "19454", dot: "#7d9494", ground: "#3d2614", name: { ru: "Дымчато-голубой", uk: "Димчасто-блакитний", de: "Rauchblau", en: "Smoke blue" } },
  { id: "lilac", variant: "19453", dot: "#9c9594", ground: "#2b1a35", name: { ru: "Серый с бирюзой", uk: "Сірий з бірюзою", de: "Grau mit Türkis", en: "Grey with turquoise" } },
] as const;

const drapeSizes = "(max-width: 700px) 180vw, 100vw";
const drapeSet = (id: string) => `/brand/home/drape-${id}-960.webp?v=2 960w, /brand/home/drape-${id}-1920.webp?v=2 1920w`;

const labels = {
  ru: { pick: "Выберите цвет кисти", article: "Кисть MB952TY в каталоге", alt: "Кисть для штор MB952TY" },
  uk: { pick: "Оберіть колір китиці", article: "Китиця MB952TY в каталозі", alt: "Китиця для штор MB952TY" },
  de: { pick: "Quastenfarbe wählen", article: "Quaste MB952TY im Katalog", alt: "Quaste für Vorhänge MB952TY" },
  en: { pick: "Choose the tassel colour", article: "Tassel MB952TY in the catalogue", alt: "Curtain tassel MB952TY" },
};

type Props = { locale: Locale; title: string; body: string; primary: string; secondary: string; productSlug: string };

export function HomeHero({ locale, title, body, primary, secondary, productSlug }: Props) {
  const [active, setActive] = useState(0);
  const [kick, setKick] = useState(0);
  const t = labels[locale];
  const colour = colours[active];

  /* The other four colours are fetched once the page is idle, so the first screen stays light. */
  useEffect(() => {
    const timer = window.setTimeout(() => colours.slice(1).forEach(({ id }) => {
      new Image().src = `/brand/home/tassel-${id}.webp?v=2`;
      const drape = new Image(); drape.sizes = drapeSizes; drape.srcset = drapeSet(id);
    }), 2500);
    return () => window.clearTimeout(timer);
  }, []);

  const choose = (index: number) => { setActive(index); setKick((value) => value + 1); };

  return <section className="nh-hero" style={{ backgroundColor: colour.ground }}>
    <LivingScene className="nh-scene" eager kick={kick} layers={[
      { src: `/brand/home/drape-${colour.id}-1920.webp?v=2`, srcSet: drapeSet(colour.id), sizes: drapeSizes, motion: "drape", relief: "/brand/home/relief-drape.webp?v=2", className: "nh-drape" },
      { src: `/brand/home/tassel-${colour.id}.webp?v=2`, motion: "tassel", relief: `/brand/home/relief-tassel-${colour.id}.webp?v=2`, className: "nh-tassel", alt: `${t.alt}, ${colour.name[locale]}` },
    ]} />
    <div className="nh-hero-copy">
      <h1>{title}</h1>
      <p>{body}</p>
      <div className="nh-hero-actions"><Link className="nh-button" href={`/${locale}/catalog`}>{primary}</Link><Link className="nh-link" href={`/${locale}/catalog?category=samples`}>{secondary}</Link></div>
    </div>
    <div className="nh-swatches">
      <p aria-hidden="true">{t.pick}</p>
      <div role="group" aria-label={t.pick}>
        {colours.map((colour, index) => <button key={colour.id} type="button" aria-pressed={index === active} aria-label={colour.name[locale]} title={colour.name[locale]} onClick={() => choose(index)}><span style={{ backgroundColor: colour.dot }} /></button>)}
      </div>
      <Link className="nh-link" href={`/${locale}/product/${productSlug}?variant=${colour.variant}`}>{t.article}</Link>
    </div>
  </section>;
}
