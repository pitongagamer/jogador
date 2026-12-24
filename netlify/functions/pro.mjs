import { createClient } from "@supabase/supabase-js";
const site = "https://jogador-pitonga.netlify.app";
const api = "https://api.mercadopago.com";
const json = (body, status = 200) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
const unavailable = () =>
  json({ error: "Pagamento temporariamente indisponível." }, 503);
async function mercado(path, body) {
  const r = await fetch(api + path, {
    method: body ? "POST" : "GET",
    signal: AbortSignal.timeout(8500),
    headers: {
      Authorization: "Bearer " + process.env.MP_ACCESS_TOKEN,
      "Content-Type": "application/json",
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!r.ok) throw Error("Mercado Pago " + r.status);
  return r.json();
}
export function validPayment(p, order, seller) {
  return (
    p.live_mode === true &&
    String(p.collector_id) === String(seller) &&
    !!seller &&
    p.currency_id === "BRL" &&
    Number(p.transaction_amount) === 19.99 &&
    p.external_reference === order.id &&
    p.metadata?.product === "jogador_pro" &&
    !!p.date_last_updated &&
    (!order.payment_id || order.payment_id === String(p.id) || !order.paid)
  );
}
async function confirm(db, id) {
  if (!/^\d{1,20}$/.test(id)) return json({ received: true });
  const p = await mercado("/v1/payments/" + id);
  if (
    String(p.id) !== id ||
    p.metadata?.product !== "jogador_pro" ||
    !p.external_reference
  )
    return json({ received: true });
  const { data: order, error } = await db
    .from("pro_orders")
    .select("*")
    .eq("id", p.external_reference)
    .maybeSingle();
  if (error) throw error;
  if (!order) return json({ received: true });
  const { id: seller } = await mercado("/users/me");
  if (!validPayment(p, order, seller)) return json({ received: true });
  const paid =
    p.status === "approved" && Number(p.transaction_amount_refunded || 0) === 0;
  if (!paid && order.payment_id !== id) return json({ received: true });
  let update = db
    .from("pro_orders")
    .update({ paid, payment_id: id, payment_updated: p.date_last_updated })
    .eq("id", order.id);
  update = order.payment_id
    ? update.eq("payment_id", order.payment_id)
    : update.is("payment_id", null);
  if (order.payment_updated)
    update = update.lte("payment_updated", p.date_last_updated);
  const result = await update;
  if (result.error) throw result.error;
  return json({ received: true });
}
export default async function handler(req) {
  const enabled = !!(
    process.env.MP_ACCESS_TOKEN && process.env.SUPABASE_SECRET_KEY
  );
  if (req.method === "GET") return json({ enabled });
  if (req.method !== "POST") return json({}, 405);
  if (!enabled) return unavailable();
  try {
    const db = createClient(
      "https://zierjtacgmampicregxt.supabase.co",
      process.env.SUPABASE_SECRET_KEY,
      { auth: { persistSession: false, autoRefreshToken: false } },
    );
    const query = new URL(req.url).searchParams;
    if (query.has("notify")) {
      const body = await req.json().catch(() => ({}));
      if ((body.type || query.get("topic") || query.get("type")) !== "payment")
        return json({ received: true });
      return await confirm(
        db,
        String(query.get("data.id") || body.data?.id || query.get("id") || ""),
      );
    }
    const jwt = req.headers.get("authorization")?.match(/^Bearer (.+)$/i)?.[1];
    if (!jwt) return json({ error: "Entre novamente." }, 401);
    const {
      data: { user },
      error,
    } = await db.auth.getUser(jwt);
    if (error || !user) return json({ error: "Entre novamente." }, 401);
    const client = createClient(
      "https://zierjtacgmampicregxt.supabase.co",
      "sb_publishable_GBXcmwfJeOyagx06g221dQ_FS6D-XzQ",
      { accessToken: async () => jwt },
    );
    const plan = await client.rpc("my_plan");
    if (plan.error) throw plan.error;
    if (plan.data !== "FREE")
      return json({ error: "Acesso já liberado." }, 409);
    const member = await client
      .from("team_members")
      .select("id")
      .eq("player", user.id)
      .is("left_at", null)
      .maybeSingle();
    if (member.error) throw member.error;
    if (member.data)
      return json({ error: "Sua conta já integra um elenco." }, 409);
    const table = () => db.from("pro_orders");
    const first = await table().upsert(
      { player: user.id },
      { onConflict: "player", ignoreDuplicates: true },
    );
    if (first.error) throw first.error;
    const { data: order, error: err } = await table()
      .select("*")
      .eq("player", user.id)
      .single();
    if (err) throw err;
    if (order.paid) return json({ error: "Pro já ativo." }, 409);
    if (order.checkout_url && Date.parse(order.expires_at) > Date.now())
      return json({ url: order.checkout_url });
    const expires = new Date(Date.now() + 3600000).toISOString();
    const back = site + "/pro?retorno=1";
    const pref = await mercado("/checkout/preferences", {
      items: [
        {
          id: "jogador_pro",
          title: "Jogador Pro · acesso único",
          quantity: 1,
          currency_id: "BRL",
          unit_price: 19.99,
        },
      ],
      external_reference: order.id,
      metadata: { product: "jogador_pro" },
      payment_methods: {
        installments: 1,
        excluded_payment_types: [{ id: "ticket" }],
      },
      back_urls: { success: back, pending: back, failure: back },
      auto_return: "approved",
      notification_url:
        site + "/.netlify/functions/pro?notify=1&source_news=webhooks",
      expires: true,
      expiration_date_from: new Date().toISOString(),
      expiration_date_to: expires,
    });
    const url = new URL(pref.init_point);
    if (
      url.protocol !== "https:" ||
      !/(^|\.)mercadopago\.com(\.br)?$/.test(url.hostname)
    )
      throw Error("URL");
    let save = table()
      .update({ checkout_url: url.href, expires_at: expires })
      .eq("id", order.id)
      .eq("paid", false);
    save = order.checkout_url
      ? save.eq("checkout_url", order.checkout_url)
      : save.is("checkout_url", null);
    const saved = await save.select("id").maybeSingle();
    if (saved.error || !saved.data) throw Error("Preferência em atualização");
    return json({ url: url.href });
  } catch {
    return unavailable();
  }
}
