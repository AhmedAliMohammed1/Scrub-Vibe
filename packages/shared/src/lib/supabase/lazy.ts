// The Supabase library is large, so the browser fetches it after the page is up.
export async function loadClient() {
  const { createClient } = await import("./client");
  return createClient();
}
