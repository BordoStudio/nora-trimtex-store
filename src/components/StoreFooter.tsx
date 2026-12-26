import Link from "next/link";
import { AskButton } from "@/components/AskButton";
import { BrandLogo } from "@/components/BrandLogo";
import { getDictionary, type Locale } from "@/lib/i18n";
import { designerCopy } from "@/lib/designer-copy";
export function StoreFooter({ locale }: { locale: Locale }) {
  const t = getDictionary(locale);
  const labels = {
    ru: { about: "О бренде", privacy: "Конфиденциальность", ask: "Задать вопрос", order: "Как заказать", samples: "Каталоги образцов", terms: "Поставляем по Европе. Цену, наличие и срок подтверждаем до оплаты." },
    uk: { about: "Про бренд", privacy: "Конфіденційність", ask: "Поставити запитання", order: "Як замовити", samples: "Каталоги зразків", terms: "Постачаємо по Європі. Ціну, наявність і термін підтверджуємо до оплати." },
    de: { about: "Über uns", privacy: "Datenschutz", ask: "Frage stellen", order: "So bestellen Sie", samples: "Musterkataloge", terms: "Wir liefern in Europa. Preis, Verfügbarkeit und Termin bestätigen wir vor der Zahlung." },
    en: { about: "About", privacy: "Privacy", ask: "Ask a question", order: "How to order", samples: "Sample catalogues", terms: "We supply across Europe. Price, availability and lead time are confirmed before payment." },
  }[locale];
  return <footer className="storefront-footer">
    <div className="storefront-footer-top"><Link className="storefront-footer-logo" href={`/${locale}`} aria-label="Nora TrimTex"><BrandLogo /></Link><a className="storefront-footer-email" href="mailto:info@noratrim.com">info@noratrim.com</a><AskButton>{labels.ask}</AskButton></div>
    <p className="storefront-footer-terms">{labels.terms}</p>
    <nav className="storefront-footer-links" aria-label={t.nav.catalog}><Link href={`/${locale}/catalog`}>{t.nav.catalog}</Link><Link href={`/${locale}/catalog?category=samples`}>{labels.samples}</Link><Link href={`/${locale}#order`}>{labels.order}</Link><Link href={`/${locale}/about`}>{labels.about}</Link><Link href={`/${locale}/designers`}>{designerCopy[locale].label}</Link><Link href={`/${locale}/privacy`}>{labels.privacy}</Link></nav>
    <small>{t.footer.legal}</small>
  </footer>;
}
