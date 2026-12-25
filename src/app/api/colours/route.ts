import { NextResponse } from "next/server";
import { getSeedProductBySlug } from "@/data/catalog";
import { getCatalogProductBySlug } from "@/lib/catalog-api";

/* Pictures of a product's first colours. Lists carry only one, so a card asks when it is about to play them. */
export async function GET(request: Request) {
  const slug = new URL(request.url).searchParams.get("slug")?.slice(0, 160) || "";
  if (!/^[a-z0-9-]+$/.test(slug)) return NextResponse.json({ data: [] }, { status: 400 });
  const product = getSeedProductBySlug("en", slug) || await getCatalogProductBySlug("en", slug);
  const images = [...new Set((product?.variants || []).map((variant) => variant.image))].slice(0, 6);
  return NextResponse.json({ data: images }, { headers: { "Cache-Control": "public, max-age=86400" } });
}
