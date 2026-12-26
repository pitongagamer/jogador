import { servePro } from "../../server/pro.mjs";
export { validPayment } from "../../server/pro.mjs";
export default function handler(req) {
  return servePro(req, {
    token: process.env.MP_ACCESS_TOKEN,
    secret: process.env.SUPABASE_SECRET_KEY,
    site: "https://jogador-pitonga.netlify.app",
    endpoint: "/.netlify/functions/pro",
  });
}
