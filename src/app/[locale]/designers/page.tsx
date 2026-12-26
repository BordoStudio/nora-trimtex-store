import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { notFound, redirect } from "next/navigation";
import { LivingScene } from "@/components/LivingScene";
import { AccountPanel } from "@/components/AccountPanel";
import { designerCopy } from "@/lib/designer-copy";
import { isLocale } from "@/lib/i18n";
import { hasPartnerPricingAccess } from "@/lib/partner-pricing";
export const metadata = { robots: { index: false, follow: true } };
export default async function DesignersPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ next?: string }> }) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const { next } = await searchParams;
  const returnTo = next && (next.startsWith(`/${locale}/product/`) || next === `/${locale}/catalog`) ? next : `/${locale}/catalog`;
  if (await hasPartnerPricingAccess()) redirect(returnTo);
  const t = designerCopy[locale];
  return <div className="lv-room"><LivingScene className="lv-behind" eager layers={[{ src: "/brand/home/drape-coral-1920.webp?v=2", motion: "drape", relief: "/brand/home/relief-drape.webp?v=2" }]} /><div className="designer-access-page"><div className="designer-access-intro"><h1>{t.title}</h1><p>{t.body}</p><ul>{t.points.map((point) => <li key={point}>{point}</li>)}</ul><Link className="nh-button" href={`/${locale}/account/register?type=partner`}>{t.register}<ArrowRight size={18} aria-hidden="true" /></Link></div><AccountPanel locale={locale} designer returnTo={returnTo} /></div></div>;
}
