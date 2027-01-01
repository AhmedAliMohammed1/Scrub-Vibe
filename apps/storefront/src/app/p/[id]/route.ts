import { createPublicClient } from "@/lib/supabase/public";

/** No SVG: it can run script, and this is served from the shop's own address. */
const PICTURE_TYPES = /^image\/(jpeg|png|webp|gif|avif)$/;
/**
 * A picture file that ships with the shop. Only plain letters, so that nothing the
 * browser drops or rewrites (a tab, a new line, a backslash) can turn it into
 * the address of another site.
 */
const SHIPPED_PICTURE = /^\/images\/[\w./-]+\.(jpe?g|png|webp|gif|avif)$/i;

const notFound = () => new Response("Not found", { status: 404, headers: { "Cache-Control": "no-store" } });

/**
 * A short address for a product picture on the shop's own domain, for the order
 * message staff send on WhatsApp. It reads as a visitor would, so only pictures
 * of products the shop shows are served.
 */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^\d{1,12}$/.test(id)) return notFound();

  const { data, error } = await createPublicClient().from("product_images").select("storage_path").eq("id", Number(id)).maybeSingle();
  if (error || !data) return notFound();

  const path = data.storage_path;
  // A picture that ships with the shop is already on this domain.
  if (SHIPPED_PICTURE.test(path)) return Response.redirect(new URL(path, request.url), 307);

  // Only the shop's own picture store is fetched; any other address is not.
  const store = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!store || !URL.canParse(path) || new URL(path).origin !== new URL(store).origin) return notFound();

  const picture = await fetch(path, { cache: "no-store", signal: AbortSignal.timeout(10_000) }).catch(() => null);
  const type = picture?.headers.get("content-type")?.split(";")[0].trim() ?? "";
  if (!picture?.ok || !PICTURE_TYPES.test(type)) return notFound();

  return new Response(picture.body, {
    headers: {
      "Content-Type": type,
      "Cache-Control": "public, max-age=86400, s-maxage=86400",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
