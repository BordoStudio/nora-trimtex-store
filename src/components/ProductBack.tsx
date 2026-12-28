"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { useSyncExternalStore } from "react";
import { lastCatalog, markReturn } from "@/lib/catalog-place";
import type { Locale } from "@/lib/i18n";

const toList = { ru: "Назад к списку", uk: "Назад до списку", de: "Zurück zur Liste", en: "Back to the list" } satisfies Record<Locale, string>;
const never = () => () => {};

/** Back to the same place in the list the visitor came from; without one, to the product's category. */
export function ProductBack({ locale, category, name }: { locale: Locale; category: string; name: string }) {
  const router = useRouter();
  const own = `/${locale}/catalog?category=${category}`;
  const list = useSyncExternalStore(never, () => lastCatalog(locale), () => null);
  return <Link className="product-back" href={list || own} scroll={!list} onClick={(event) => {
    if (!list || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    markReturn(list);
    router.push(list, { scroll: false });
  }}><ArrowLeft />{list && list !== own ? toList[locale] : name}</Link>;
}
