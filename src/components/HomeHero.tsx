"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { LivingScene } from "@/components/LivingScene";
import type { Locale } from "@/lib/i18n";

/* Real article MB996A in five of its catalogue colours, each on a curtain that suits it. */
const colours = [
  { id: "ochre", dot: "#c98a2b", ground: "#0d3238", name: { ru: "Охра", uk: "Вохра", de: "Ocker", en: "Ochre" } },
  { id: "coral", dot: "#c4584a", ground: "#3a1020", name: { ru: "Коралл", uk: "Корал", de: "Koralle", en: "Coral" } },
  { id: "rose", dot: "#d3a08c", ground: "#1c3324", name: { ru: "Пудра", uk: "Пудра", de: "Puder", en: "Powder pink" } },
  { id: "smoke", dot: "#57747b", ground: "#3d2614", name: { ru: "Дымчато-синий", uk: "Димчасто-синій", de: "Rauchblau", en: "Smoke blue" } },
  { id: "lilac", dot: "#85788d", ground: "#2b1a35", name: { ru: "Лиловый", uk: "Ліловий", de: "Flieder", en: "Lilac" } },
] as const;

const drapeSizes = "(max-width: 700px) 180vw, 100vw";
const drapeSet = (id: string) => `/brand/home/drape-${id}-960.webp 960w, /brand/home/drape-${id}-1920.webp 1920w`;

const labels = {
  ru: { pick: "Выберите цвет кисти", article: "Кисть MB996A в каталоге", alt: "Парная кисть для штор MB996A" },
  uk: { pick: "Оберіть колір китиці", article: "Китиця MB996A в каталозі", alt: "Парна китиця для штор MB996A" },
  de: { pick: "Quastenfarbe wählen", article: "Quaste MB996A im Katalog", alt: "Doppelquaste für Vorhänge MB996A" },
  en: { pick: "Choose the tassel colour", article: "Tassel MB996A in the catalogue", alt: "Double curtain tassel MB996A" },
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
      new Image().src = `/brand/home/tassel-${id}.webp`;
      const drape = new Image(); drape.sizes = drapeSizes; drape.srcset = drapeSet(id);
    }), 2500);
    return () => window.clearTimeout(timer);
  }, []);

  const choose = (index: number) => { setActive(index); setKick((value) => value + 1); };

  return <section className="nh-hero" style={{ backgroundColor: colour.ground }}>
    <LivingScene className="nh-scene" eager kick={kick} layers={[
      { src: `/brand/home/drape-${colour.id}-1920.webp`, srcSet: drapeSet(colour.id), sizes: drapeSizes, motion: "drape", relief: "/brand/home/relief-drape.webp", className: "nh-drape" },
      { src: `/brand/home/tassel-${colour.id}.webp`, motion: "tassel", relief: `/brand/home/relief-tassel-${colour.id}.webp`, className: "nh-tassel", alt: `${t.alt}, ${colour.name[locale]}` },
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
      <Link className="nh-link" href={`/${locale}/product/${productSlug}`}>{t.article}</Link>
    </div>
  </section>;
}
