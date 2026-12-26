"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { LivingScene } from "@/components/LivingScene";
import { getDictionary, isLocale } from "@/lib/i18n";

const copy = {
  ru: { title: "Такой страницы нет", body: "Возможно, адрес изменился или товар сняли с показа. Найдите нужное в каталоге.", home: "На главную" },
  uk: { title: "Такої сторінки немає", body: "Можливо, адреса змінилася або товар зняли з показу. Знайдіть потрібне в каталозі.", home: "На головну" },
  de: { title: "Diese Seite gibt es nicht", body: "Vielleicht hat sich die Adresse geändert oder der Artikel wird nicht mehr gezeigt. Im Katalog werden Sie fündig.", home: "Zur Startseite" },
  en: { title: "This page does not exist", body: "The address may have changed, or the item is no longer shown. You can find what you need in the catalogue.", home: "Home page" },
};

export default function NotFound() {
  const requested = String(useParams().locale || "");
  const locale = isLocale(requested) ? requested : "en";
  const text = copy[locale];
  return <section className="lv-about lv-lost">
    <LivingScene eager layers={[
      { src: "/brand/home/drape-coral-1920.webp?v=2", srcSet: "/brand/home/drape-coral-960.webp?v=2 960w, /brand/home/drape-coral-1920.webp?v=2 1920w", sizes: "(max-width: 700px) 180vw, 100vw", motion: "drape", relief: "/brand/home/relief-drape.webp?v=2" },
      { src: "/brand/home/tassel-ochre.webp?v=2", motion: "tassel", relief: "/brand/home/relief-tassel-ochre.webp?v=2", className: "lv-about-tassel" },
    ]} />
    <div><h1>{text.title}</h1><p>{text.body}</p><nav><Link className="nh-button" href={`/${locale}/catalog`}>{getDictionary(locale).hero.primary}</Link><Link className="nh-link" href={`/${locale}`}>{text.home}</Link></nav></div>
  </section>;
}
