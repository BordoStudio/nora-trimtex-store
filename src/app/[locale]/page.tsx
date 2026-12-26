import Link from "next/link";
import { ArrowRight } from "lucide-react";
import type { CategoryId } from "@/data/categories";
import { ColourRow } from "@/components/ColourRow";
import { HomeHero } from "@/components/HomeHero";
import { LivingScene } from "@/components/LivingScene";
import { getDictionary, isLocale } from "@/lib/i18n";
import { notFound } from "next/navigation";
import { jsonLd, siteUrl } from "@/lib/site";
import "./home.css";

/* Order and shapes fill a 4×3 grid on desktop and a 2-column one on phones without gaps. */
const homeTiles: Array<{ id: CategoryId; shape: "tall" | "wide" | "square" }> = [
  { id: "tassels-large", shape: "tall" },
  { id: "tassel-trim", shape: "wide" },
  { id: "holdbacks", shape: "tall" },
  { id: "tassels-small", shape: "square" },
  { id: "fringe", shape: "square" },
  { id: "decorative-tapes", shape: "wide" },
  { id: "cord-fringe", shape: "square" },
  { id: "cords", shape: "square" },
];

export default async function HomePage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const t = getDictionary(locale);
  const faq = {
    ru: [["Можно заказать образцы цветов?", "Да. Выберите цвет на странице товара, добавьте его в корзину и отправьте запрос."], ["Вы поставляете товары по Европе?", "Да. Срок, наличие и стоимость доставки подтверждаются в персональном предложении."], ["Где посмотреть оптовые цены?", "В каталоге указаны цены для клиентов. Подтверждённые дизайнеры и партнёры после входа видят свои цены. Позиции без фиксированной цены рассчитываются по объёму и условиям поставки."]],
    uk: [["Чи можна замовити зразки кольорів?", "Так. Оберіть колір на сторінці товару, додайте його до кошика та надішліть запит."], ["Ви постачаєте товари по Європі?", "Так. Термін, наявність і вартість доставки підтверджуються в персональній пропозиції."], ["Де переглянути оптові ціни?", "У каталозі вказані ціни для клієнтів. Підтверджені дизайнери й партнери після входу бачать свої ціни. Позиції без фіксованої ціни розраховуються за обсягом та умовами постачання."]],
    de: [["Kann ich Farbmuster bestellen?", "Ja. Wählen Sie die Farbe auf der Produktseite, legen Sie sie in den Warenkorb und senden Sie eine Anfrage."], ["Liefern Sie innerhalb Europas?", "Ja. Lieferzeit, Verfügbarkeit und Versandkosten werden im persönlichen Angebot bestätigt."], ["Wo sehe ich die Großhandelspreise?", "Im Katalog stehen die Kundenpreise. Bestätigte Designer und Partner sehen nach der Anmeldung ihre Preise. Artikel ohne Festpreis werden nach Menge und Lieferbedingungen kalkuliert."]],
    en: [["Can I order colour samples?", "Yes. Select a colour on the product page, add it to the cart and submit an enquiry."], ["Do you supply projects across Europe?", "Yes. Lead time, availability and shipping cost are confirmed in your personal quotation."], ["Where can I see wholesale prices?", "The catalogue shows client prices. Approved designers and partners see their prices after signing in. Articles without a fixed price are quoted by quantity and delivery terms."]],
  }[locale];
  const structuredData = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "OnlineStore",
        "@id": `${siteUrl}/#organization`,
        name: "Nora TrimTex",
        legalName: "Nora TrimTex",
        url: siteUrl,
        logo: `${siteUrl}/icon-512.png`,
        image: `${siteUrl}/brand/home/share.jpg?v=2`,
        email: "info@noratrim.com",
        description: "Curtain trimmings and decorative textile accessories for interior projects.",
        areaServed: { "@type": "Place", name: "Europe" },
        knowsLanguage: ["ru", "uk", "de", "en"],
        contactPoint: { "@type": "ContactPoint", contactType: "customer service", email: "info@noratrim.com", availableLanguage: ["Russian", "Ukrainian", "German", "English"] },
      },
      { "@type": "WebSite", "@id": `${siteUrl}/#website`, name: "Nora TrimTex", url: siteUrl, publisher: { "@id": `${siteUrl}/#organization` }, inLanguage: ["ru", "uk", "de", "en"] },
      { "@type": "FAQPage", mainEntity: faq.map(([question, answer]) => ({ "@type": "Question", name: question, acceptedAnswer: { "@type": "Answer", text: answer } })) },
    ],
  };
  return <>
    <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(structuredData) }} />
    <HomeHero locale={locale} title={t.hero.title} body={t.hero.body} primary={t.hero.primary} secondary={t.hero.secondary} productSlug="mb952ty-1580" />
    <section id="craft" className="nh-types">
      <h2>{t.home.categories}</h2>
      <div className="nh-mosaic">{homeTiles.map(({ id, shape }) => <Link key={id} href={`/${locale}/catalog?category=${id}`} className={`nh-tile is-${shape}`}>
        <img src={`/brand/home/type-${id}.webp?v=2`} alt="" loading="lazy" width={shape === "wide" ? 1400 : 700} height={shape === "tall" ? 1400 : 700} />
        <h3>{t.categories[id]}</h3><ArrowRight size={20} aria-hidden="true" />
      </Link>)}</div>
    </section>
    <ColourRow locale={locale} />
    <section id="order" className="nh-process">
      <div className="nh-process-image"><LivingScene layers={[{ src: "/brand/home/window-back.webp?v=2", motion: "still" }, { src: "/brand/home/window-cloth.webp?v=2", motion: "window", relief: "/brand/home/relief-window.webp?v=2" }, { src: "/brand/home/window-tassel.webp?v=2", motion: "knot", relief: "/brand/home/relief-window-tassel.webp?v=2", alt: { ru: "Бархатная портьера с подхватом и кистью у высокого окна", uk: "Оксамитова портьєра з підхватом і китицею біля високого вікна", de: "Samtvorhang mit Raffhalter und Quaste am hohen Fenster", en: "Velvet curtain with a tassel tieback at a tall window" }[locale] }]} /><Link className="nh-goods" href={`/${locale}/product/mb952ty-1580?variant=19450`}>{{ ru: "Кисть", uk: "Китиця", de: "Quaste", en: "Tassel" }[locale]} MB952TY</Link></div>
      <div className="nh-process-copy"><h2>{t.home.process}</h2><p>{t.home.processBody}</p><ol>{[[t.home.step1, t.home.step1Body], [t.home.step2, t.home.step2Body], [t.home.step3, t.home.step3Body]].map(([title, body]) => <li key={title}><h3>{title}</h3><p>{body}</p></li>)}</ol></div>
    </section>
    <section id="trade" className="nh-trade"><LivingScene layers={[{ src: "/brand/home/hem-back.webp?v=2", motion: "still" }, { src: "/brand/home/hem-cloth.webp?v=2", motion: "hem", relief: "/brand/home/relief-hem.webp?v=2" }]} /><Link className="nh-goods" href={`/${locale}/product/ae970acy-1577?variant=19404`}>{{ ru: "Бахрома", uk: "Бахрома", de: "Franse", en: "Fringe" }[locale]} AE970ACY</Link><div><h2>{locale === "ru" ? "Создайте аккаунт Nora TrimTex." : locale === "uk" ? "Створіть обліковий запис Nora TrimTex." : locale === "de" ? "Erstellen Sie Ihr Nora TrimTex Konto." : "Create your Nora TrimTex account."}</h2><p>{locale === "ru" ? "Сохраняйте корзину, оформляйте заказы и получайте актуальную информацию по наличию." : locale === "uk" ? "Зберігайте кошик, оформлюйте замовлення та отримуйте актуальну інформацію про наявність." : locale === "de" ? "Speichern Sie Ihren Warenkorb, senden Sie Bestellungen und erhalten Sie aktuelle Verfügbarkeitsinformationen." : "Save your basket, place order requests and receive current availability information."}</p><Link className="nh-button" href={`/${locale}/account/register`}>{t.nav.trade}<ArrowRight size={18} /></Link></div></section>
    <section className="nh-faq"><div className="nh-faq-head"><div><h2>{locale === "ru" ? "Вопросы о фурнитуре" : locale === "uk" ? "Питання про фурнітуру" : locale === "de" ? "Fragen zum Vorhangzubehör" : "Questions about trimmings"}</h2></div><p>{locale === "ru" ? "Как выбрать цвет, получить образец и оформить заказ." : locale === "uk" ? "Як обрати колір, отримати зразок і оформити замовлення." : locale === "de" ? "Farben auswählen, Muster erhalten und bestellen." : "How to choose a colour, receive a sample and place an order."}</p></div><div className="faq-list">{faq.map(([question, answer]) => <details key={question}><summary>{question}</summary><p>{answer}</p></details>)}</div></section>
  </>;
}
