import { servePro } from "../../server/pro.mjs";

// Use an explicit, fixed production origin. Never generate return URLs from a preview host.
export function onRequest({ request, env }) {
  const site = (env.JOGADOR_ORIGIN || "").trim().replace(/\/$/, "");
  return servePro(request, {
    token: env.MP_ACCESS_TOKEN,
    secret: env.SUPABASE_SECRET_KEY,
    site: site.startsWith("https://") ? site : "",
    endpoint: "/api/pro",
  });
}
