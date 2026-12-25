import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { CatalogClient, type CatalogIntros } from "@/components/CatalogClient";
import { getDictionary, isLocale } from "@/lib/i18n";
import { getCatalogProducts } from "@/lib/catalog-api";
import { jsonLd, languageAlternates, siteUrl, shareCard } from "@/lib/site";
import { getPartnerPricingContext } from "@/lib/partner-pricing";
import { categoryIds, type CategoryId } from "@/data/categories";
import { exactCategory, filterCopy, filterProducts, readSelection } from "@/lib/catalog-filters";
import "./filters.css";

const descriptions = {
  en: "Shop curtain tassels, wall hooks, rosettes, fringes, piping, braids and cords with clear article numbers and colourways.",
  de: "Entdecken Sie Quasten, Wandhaken, Rosetten, Fransen, Paspeln, Borten und Kordeln für Vorhänge mit Artikeln und Farbvarianten.",
  uk: "Каталог фурнітури для штор: китиці, настінні гачки, розетки, бахрома, канти, тасьма й шнури з артикулами та кольорами.",
  ru: "Каталог фурнитуры для штор: кисти, настенные крючки, розетки, бахрома, бордюры, тесьмы и шнуры с артикулами и цветами.",
};

const sampleIntro = {
  en: { title: "Collections you can hold in your hands.", body: "Sample books, presentation cards and collection boxes arranged as in the original catalogue. Open a set to see its details or add it to your order." },
  de: { title: "Kollektionen zum Anfassen.", body: "Musterbücher, Präsentationskarten und Kollektionboxen in der Anordnung des Originalkatalogs. Öffnen Sie ein Set oder fügen Sie es Ihrer Bestellung hinzu." },
  uk: { title: "Колекції, які можна побачити наживо.", body: "Книги зразків, презентаційні карти та бокси колекцій у структурі оригінального каталогу. Відкрийте комплект або додайте його до замовлення." },
  ru: { title: "Коллекции, которые можно увидеть вживую.", body: "Книги образцов, презентационные карты и боксы коллекций в раскладке оригинального каталога. Откройте комплект или добавьте его к заказу." },
};

const categoryBody = {
  en: (name: string) => `Explore ${name.toLocaleLowerCase("en")} for curtains and interior textiles. Check availability.`,
  de: (name: string) => `Entdecken Sie ${name} für Vorhänge und textile Raumgestaltung. Verfügbarkeit prüfen.`,
  uk: (name: string) => `${name} для штор та інтер’єрного текстилю. Дізнавайтеся про наявність.`,
  ru: (name: string) => `${name} для штор и интерьерного текстиля. Узнавайте наличие.`,
};

type Search = Promise<Record<string, string | string[] | undefined>>;
async function requestedSelection(searchParams: Search) {
  const params = new URLSearchParams();
  Object.entries(await searchParams).forEach(([key, value]) => [value ?? []].flat().forEach((item) => params.append(key, item)));
  return readSelection(params);
}

const homeBody = {
  en: "Decorative wreaths for the home. Check availability.",
  de: "Dekorative Kränze für Ihr Zuhause. Verfügbarkeit prüfen.",
  uk: "Декоративні вінки для дому. Дізнавайтеся про наявність.",
  ru: "Декоративные венки для дома. Узнавайте наличие.",
};

export async function generateMetadata({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Search }): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  const category = exactCategory(await requestedSelection(searchParams));
  const dictionary = getDictionary(locale);
  const heading = dictionary.catalog.title.replace(/\.$/, "");
  const title = category ? `${dictionary.categories[category]} — ${heading}` : heading;
  const path = category ? `/catalog?category=${category}` : "/catalog";
  const description = category ? `${dictionary.categories[category]}. ${descriptions[locale]}` : descriptions[locale];
  return { title, description, alternates: { canonical: `${siteUrl}/${locale}${path}`, languages: languageAlternates(path) }, openGraph: { ...shareCard, url: `${siteUrl}/${locale}${path}`, title, description } };
}

export default async function CatalogPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Search }) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const selection = await requestedSelection(searchParams);
  const t = getDictionary(locale);
  const selectedCategory = exactCategory(selection);
  const introOf = (category: CategoryId) => category === "samples"
    ? sampleIntro[locale]
    : { title: t.categories[category], body: category === "home" ? homeBody[locale] : categoryBody[locale](t.categories[category]) };
  const intros = {
    all: { title: t.catalog.title, body: t.catalog.body },
    tassels: { title: filterCopy[locale].tassels, body: categoryBody[locale](filterCopy[locale].tassels) },
    ...Object.fromEntries(categoryIds.map((id) => [id, introOf(id)])),
  } as CatalogIntros;
  const intro = intros[selectedCategory || "all"];
  const pricing = await getPartnerPricingContext();
  const products = await getCatalogProducts(locale, { limit: 5_000, includePrices: true, includeColours: true, priceTier: pricing.priceTier });
  const listedProducts = filterProducts(products, selection).products;
  const path = selectedCategory ? `/catalog?category=${selectedCategory}` : "/catalog";
  const structuredData = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    "@id": `${siteUrl}/${locale}${path}#collection`,
    name: intro.title,
    description: intro.body,
    url: `${siteUrl}/${locale}${path}`,
    inLanguage: locale,
    mainEntity: {
      "@type": "ItemList",
      numberOfItems: listedProducts.length,
      itemListElement: listedProducts.slice(0, 36).map((product, index) => ({ "@type": "ListItem", position: index + 1, name: `${product.sku} — ${product.name}`, url: `${siteUrl}/${locale}/product/${product.slug}` })),
    },
  };
  return <>
    <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(structuredData) }} />
    <CatalogClient locale={locale} products={products} intros={intros} hasDesignerAccess={pricing.hasAccess} />
  </>;
}
