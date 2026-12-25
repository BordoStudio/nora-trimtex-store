import { adminRelay } from "@/lib/admin-api";
import { getSeedColours } from "@/data/catalog";

type Properties = { data: { id: string; categoryId: string; variants: Array<{ id: string; image: string; colours: string | null }> } };

/* Type, size and colours of one product. Colours nobody has edited yet come from the photo reading. */
export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const response = await adminRelay(`/api/v1/admin/products/${encodeURIComponent(id)}/properties`);
  if (!response.ok) return response;
  const payload = await response.json() as Properties;
  const seeded = getSeedColours(id);
  payload.data.variants = payload.data.variants.map((variant) => ({ ...variant, colours: variant.colours ?? seeded[variant.id] ?? null }));
  return Response.json(payload, { headers: { "cache-control": "private, no-store" } });
}

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  return adminRelay(`/api/v1/admin/products/${encodeURIComponent((await context.params).id)}/properties`, { method: "PATCH", body: await request.text() });
}
