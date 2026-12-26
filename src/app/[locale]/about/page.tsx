import type { Metadata } from "next";
import { LivingScene } from "@/components/LivingScene";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { notFound } from "next/navigation";
import { isLocale } from "@/lib/i18n";
import { getCatalogProducts } from "@/lib/catalog-api";
import type { CategoryId } from "@/data/categories";
import { languageAlternates, siteUrl, shareCard } from "@/lib/site";

/* Everything said here can be checked on the site: the figures are counted from the catalogue on every visit. */
const pillars: Array<{ picture: CategoryId; categories: CategoryId[] }> = [
  { picture: "tassel-trim", categories: ["tassels-large", "tassels-small", "tassel-trim", "fringe", "cord-fringe"] },
  { picture: "decorative-tapes", categories: ["decorative-tapes", "cords"] },
  { picture: "holdbacks", categories: ["holdbacks"] },
];

const content = {
  en: {
    eyebrow: "ABOUT NORA",
    title: "Curtain trimmings, in one catalogue.",
    intro: "Nora TrimTex supplies tassels, fringes, braids, cords, rosettes and hooks for curtains to private clients, designers and curtain studios across Europe.",
    figures: ["articles", "colourways", "sample catalogues"],
    storyTitle: "How we work",
    story: ["Every article has a number, a photo of each colour, dimensions and composition, so a trimming can be specified in a project without a visit.", "Colours are best chosen by hand: add a sample to the basket or ask for a sample catalogue.", "Before you pay, we confirm the price, availability, delivery cost and lead time in a personal quotation."],
    pillars: [["Tassels and fringes", "Tiebacks with one or two tassels, small tassels, fringes with tassels, bullion and cord fringes."], ["Braids and cords", "Borders, woven and embroidered braids, cords and piping for edges and seams."], ["Rosettes and hooks", "Wall hooks and rosettes that hold the tieback."]],
    count: "articles", catalogue: "Explore the catalogue", account: "Create an account",
  },
  de: {
    eyebrow: "ÜBER NORA",
    title: "Vorhangzubehör in einem Katalog.",
    intro: "Nora TrimTex liefert Quasten, Fransen, Borten, Kordeln, Rosetten und Haken für Vorhänge an Privatkunden, Designer und Gardinenstudios in Europa.",
    figures: ["Artikel", "Farbvarianten", "Musterkataloge"],
    storyTitle: "So arbeiten wir",
    story: ["Jeder Artikel hat eine Nummer, ein Foto jeder Farbe, Maße und Materialangaben. So lässt er sich im Projekt festlegen, ohne dass Sie anreisen.", "Farben wählt man am besten mit dem Muster in der Hand: Legen Sie ein Muster in den Warenkorb oder fragen Sie nach einem Musterkatalog.", "Vor der Zahlung bestätigen wir Preis, Verfügbarkeit, Versandkosten und Liefertermin in einem persönlichen Angebot."],
    pillars: [["Quasten und Fransen", "Raffhalter mit einer oder zwei Quasten, kleine Quasten, Quastenfransen, Fransen und Kordelfransen."], ["Borten und Kordeln", "Bordüren, gewebte und bestickte Borten, Kordeln und Paspeln für Kanten und Nähte."], ["Rosetten und Haken", "Wandhaken und Rosetten, die den Raffhalter tragen."]],
    count: "Artikel", catalogue: "Katalog entdecken", account: "Konto erstellen",
  },
  uk: {
    eyebrow: "ПРО БРЕНД",
    title: "Фурнітура для штор в одному каталозі.",
    intro: "Nora TrimTex постачає китиці, бахрому, тасьму, шнури, розетки й гачки для штор приватним клієнтам, дизайнерам і салонам штор у Європі.",
    figures: ["артикулів", "варіантів кольору", "каталогів зразків"],
    storyTitle: "Як ми працюємо",
    story: ["У кожного виробу є артикул, фото кожного кольору, розміри й склад: його можна закласти в проєкт, не приїжджаючи до нас.", "Колір краще обирати зі зразком у руках: додайте зразок до кошика або запитайте каталог зразків.", "До оплати підтверджуємо ціну, наявність, вартість доставки й термін у персональній пропозиції."],
    pillars: [["Китиці та бахрома", "Підхвати з однією чи двома китицями, малі китиці, бахрома з китицями, звичайна та шнурова бахрома."], ["Тасьма та шнури", "Бордюри, ткана й вишита тасьма, шнури та канти для країв і швів."], ["Розетки та гачки", "Настінні гачки й розетки, на яких тримається підхват."]],
    count: "артикулів", catalogue: "Переглянути каталог", account: "Створити акаунт",
  },
  ru: {
    eyebrow: "О БРЕНДЕ",
    title: "Фурнитура для штор в одном каталоге.",
    intro: "Nora TrimTex поставляет кисти, бахрому, тесьмы, шнуры, розетки и крючки для штор частным клиентам, дизайнерам и салонам штор в Европе.",
    figures: ["артикулов", "вариантов цвета", "каталогов образцов"],
    storyTitle: "Как мы работаем",
    story: ["У каждого изделия есть артикул, фото каждого цвета, размеры и состав: его можно заложить в проект, не приезжая к нам.", "Цвет лучше выбирать с образцом в руках: добавьте образец в корзину или запросите каталог образцов.", "До оплаты подтверждаем цену, наличие, стоимость доставки и срок в персональном предложении."],
    pillars: [["Кисти и бахрома", "Подхваты с одной и двумя кистями, малые кисти, бахрома с кистями, обычная и шнуровая бахрома."], ["Тесьмы и шнуры", "Бордюры, тканая и вышитая тесьма, шнуры и канты для краёв и швов."], ["Розетки и крючки", "Настенные крючки и розетки, на которых держится подхват."]],
    count: "артикулов", catalogue: "Смотреть каталог", account: "Создать аккаунт",
  },
} as const;

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const copy = content[locale];
  const path = "/about";
  return {
    title: copy.eyebrow.charAt(0) + copy.eyebrow.slice(1).toLowerCase(),
    description: copy.intro,
    alternates: { canonical: `${siteUrl}/${locale}${path}`, languages: languageAlternates(path) },
    openGraph: { ...shareCard, url: `${siteUrl}/${locale}${path}`, title: copy.title, description: copy.intro },
  };
}

export default async function AboutPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const copy = content[locale];
  const products = await getCatalogProducts(locale, { limit: 5_000 });
  const goods = products.filter((product) => product.categoryId !== "samples");
  const figures = [goods.length, goods.reduce((sum, product) => sum + product.variantCount, 0), products.length - goods.length];
  const number = (value: number) => value.toLocaleString(locale);
  return <article className="about-page">
    <header className="lv-about">
      <LivingScene eager layers={[{ src: "/brand/home/drape-coral-1920.webp?v=2", motion: "drape", relief: "/brand/home/relief-drape.webp?v=2" }, { src: "/brand/home/tassel-coral.webp?v=2", motion: "tassel", relief: "/brand/home/relief-tassel-coral.webp?v=2", className: "lv-about-tassel", alt: "Nora TrimTex curtain trimmings" }]} />
      <div><h1>{copy.title}</h1><p>{copy.intro}</p></div>
    </header>
    <dl className="about-figures">{figures.map((value, index) => <div key={copy.figures[index]}><dt>{copy.figures[index]}</dt><dd>{number(value)}</dd></div>)}</dl>
    <section className="about-story"><h2>{copy.storyTitle}</h2><div>{copy.story.map((line) => <p key={line}>{line}</p>)}</div></section>
    <section className="about-pillars">{copy.pillars.map(([title, body], index) => { const { picture, categories } = pillars[index]; return <Link key={title} href={`/${locale}/catalog?${picture === "tassel-trim" ? "type=tassels&type=tassel-trim&type=fringe&type=cord-fringe" : picture === "decorative-tapes" ? "type=decorative-tapes&type=cords" : "category=holdbacks"}`}><img src={`/brand/home/type-${picture}.webp?v=2`} alt="" loading="lazy" width={1400} height={700} /><h2>{title}</h2><p>{body}</p><small>{number(goods.filter((product) => categories.includes(product.categoryId)).length)} {copy.count}</small></Link>; })}</section>
    <section className="about-actions"><Link className="button primary" href={`/${locale}/catalog`}>{copy.catalogue}<ArrowRight /></Link><Link className="button outline" href={`/${locale}/account/register`}>{copy.account}</Link></section>
  </article>;
}
