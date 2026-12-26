"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { getDictionary, isLocale } from "@/lib/i18n";

const copy = {
  ru: { title: "Страница не загрузилась", body: "Это временный сбой на нашей стороне. Обновите страницу через минуту.", retry: "Обновить" },
  uk: { title: "Сторінка не завантажилася", body: "Це тимчасовий збій на нашому боці. Оновіть сторінку за хвилину.", retry: "Оновити" },
  de: { title: "Die Seite wurde nicht geladen", body: "Das ist eine vorübergehende Störung bei uns. Bitte laden Sie die Seite in einer Minute neu.", retry: "Neu laden" },
  en: { title: "The page did not load", body: "This is a temporary fault on our side. Please reload the page in a minute.", retry: "Reload" },
};

export default function PageError() {
  const requested = String(useParams().locale || "");
  const locale = isLocale(requested) ? requested : "en";
  const text = copy[locale];
  return <section className="lv-about lv-lost">
    <div><h1>{text.title}</h1><p>{text.body}</p><nav><button type="button" className="nh-button" onClick={() => window.location.reload()}>{text.retry}</button><Link className="nh-link" href={`/${locale}/catalog`}>{getDictionary(locale).hero.primary}</Link></nav></div>
  </section>;
}
