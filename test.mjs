import { PGlite } from "@electric-sql/pglite";
import fs from "node:fs";
import assert from "node:assert/strict";
const db = new PGlite();
await db.exec(`create role service_role;create role anon;create role authenticated;create schema auth;create table auth.users(id uuid primary key); create function auth.uid() returns uuid language sql as $$select current_setting('app.uid')::uuid$$;grant usage on schema auth to authenticated;
create schema storage;create table storage.buckets(id text,name text,public boolean,file_size_limit int,allowed_mime_types text[]);create table storage.objects(name text,bucket_id text); create publication supabase_realtime;`);
try {
  await db.exec(fs.readFileSync("supabase/schema.sql", "utf8"));
  await db.exec(fs.readFileSync("supabase/002_clubes.sql", "utf8"));
  await db.exec(fs.readFileSync("supabase/003_social.sql", "utf8"));
  await db.exec(fs.readFileSync("supabase/004_team_social.sql", "utf8"));
  await db.exec(fs.readFileSync("supabase/005_recruitment_guard.sql", "utf8"));
  await db.exec(fs.readFileSync("supabase/006_bia_automation.sql", "utf8"));
  await db.exec(fs.readFileSync("supabase/007_post_reactions.sql", "utf8"));
  await db.exec(fs.readFileSync("supabase/008_push_notifications.sql", "utf8"));
} catch (e) {
  console.error(e.message, e.position);
  process.exit(1);
}
const sql = async (q, p = []) => (await db.query(q, p)).rows;
const act = async (op, d) =>
  (await sql("select action($1,$2) r", [op, d]))[0].r;
const login = async (id) =>
  db.exec("reset role; set app.uid='" + id + "';set role authenticated");
const users = [crypto.randomUUID(), crypto.randomUUID(), crypto.randomUUID()];
let teams = [];
for (let id of users) {
  await sql("insert into auth.users values($1)", [id]);
  await login(id);
  const teamInput = {
    name: "Clube",
    slug: "teste",
    badge: id + "/badge",
    city: "Tatuí",
    uf: "SP",
    sport: "Futebol",
  };
  const slug = "club" + teams.length;
  await sql(
    "insert into profiles(id,username,name,photo,city,uf,age,height,sport,pos,dominant,availability)values($1,$2,'Teste',$3,'Tatuí','SP',25,180,'Futebol','Meia','Direito','Livre')",
    [id, slug, id + "/photo"],
  );
  await assert.rejects(act("team", teamInput), /Jogador Pro/);
  await assert.rejects(
    sql("insert into pro_orders(player,paid) values($1,true)", [id]),
  );
  await db.exec("reset role");
  if (!teams.length)
    await sql("insert into jogador.administrators values($1)", [id]);
  else
    await sql(
      "insert into pro_orders(player,paid,payment_id,payment_updated) values($1,true,$2,now())",
      [id, id],
    );
  await login(id);
  assert.equal(
    (await sql("select my_plan() p"))[0].p,
    teams.length ? "PRO" : "ADM",
  );
  teams.push(
    await act("team", {
      name: slug,
      slug,
      badge: id + "/badge",
      city: "Tatuí",
      uf: "SP",
      sport: "Futebol",
    }),
  );
  await db.exec("reset role");
}
await login(users[0]);
let room = await act("dm", { player: users[1] });
await sql("insert into messages(actor,room,body) values($1,$2,'Olá')", [
  users[0],
  room,
]);
let id = await act("challenge", {
  team: teams[0],
  id: teams[1],
  starts: new Date(Date.now() + 3600000),
  venue: "Quadra",
  kind: "Copa",
});
await assert.rejects(act("Aceitar", { id }));
await login(users[2]);
assert.equal((await sql("select * from messages")).length, 0);
await assert.rejects(
  act("edit", { team: teams[0], name: "XX", city: "X", uf: "SP" }),
);
await login(users[1]);
assert.equal((await sql("select * from messages")).length, 1);
let game = await act("Aceitar", { id });
await db.exec("reset role;update team_challenges set starts=now();");
await login(users[0]);
const data = {
  id: game,
  home: 1,
  away: 0,
  stats: users.slice(0, 2).map((player, i) => ({
    player,
    present: true,
    goals: 1 - i,
    assists: 0,
    cards: 0,
    mvp: !i,
  })),
};
await act("finish", data);
await assert.rejects(act("finish", data));
assert.equal(
  Number(
    (await sql("select worth from athletes where id=$1", [users[0]]))[0].worth,
  ),
  1170,
);
console.log("OK: migration, RLS, DM, challenge, match, J$, replay");
await db.exec("reset role");
const extra = crypto.randomUUID();
await sql("insert into auth.users values($1)", [extra]);
await login(extra);
await sql(
  "insert into profiles(id,username,name,photo,city,uf,age,height,sport,pos,secondary,dominant,availability) values($1,'extra','Teste',$2,'Tatuí','SP',25,180,'Futebol','Meia',array['Volante','Zagueiro'],'Direito','Livre')",
  [extra, extra + "/photo"],
);
await assert.rejects(
  sql("update profiles set sport='Vôlei' where id=$1", [extra]),
);
await login(users[0]);
await login(extra);
await sql("update profiles set fee_cents=0 where id=$1", [extra]);
assert.equal(
  (await sql("select fee_cents from player_directory where id=$1", [extra]))[0]
    .fee_cents,
  0,
);
await login(extra);
await sql("update profiles set availability='Indisponível' where id=$1", [
  extra,
]);
await login(users[0]);
await assert.rejects(
  act("invite", { team: teams[0], player: extra, fee: 0, until: "2099-01-01" }),
  /indisponível/,
);
await login(extra);
await sql("update profiles set availability='Livre' where id=$1", [extra]);
await login(users[0]);
await assert.rejects(
  act("invite", { team: teams[0], player: extra, fee: 0 }),
  /data válida/,
);
await assert.rejects(
  act("invite", { team: teams[0], player: extra, fee: 100 }),
);
await act("invite", {
  team: teams[0],
  player: extra,
  fee: 0,
  until: "2099-01-01",
  terms: "Amistosos gratuitos",
});
await login(extra);
await act("join", { team: teams[0] });
const mid = (
  await sql("select id from team_members where player=$1", [extra])
)[0].id;
assert.equal(
  (await sql("select fee_cents from agreed_fees where membership=$1", [mid]))[0]
    .fee_cents,
  0,
);
const rate = () =>
  sql("select club_record($1,'rate',array[9,10,8,7,8]::smallint[])", [mid]);
const contract = () =>
  sql("select club_record($1,'contract',null,current_date+60)", [mid]);
await assert.rejects(rate());
await assert.rejects(contract());
await login(users[1]);
assert.equal(
  (await sql("select * from agreed_fees where membership=$1", [mid])).length,
  0,
);
await assert.rejects(rate());
await assert.rejects(contract());
await db.exec("reset role;set role anon");
await assert.rejects(sql("select * from agreed_fees"));
await login(users[0]);
assert.deepEqual(
  (
    await sql("select fee_cents,terms from agreed_fees where membership=$1", [
      mid,
    ])
  )[0],
  { fee_cents: 0, terms: "Amistosos gratuitos" },
);
await rate();
await contract();
assert.equal(
  (
    await sql(
      "select score from team_members where id=$1 and contract_until is not null",
      [mid],
    )
  )[0].score,
  "8.4",
);
await assert.rejects(
  sql("select club_record($1,'rate',array[20,10,8,7,8]::smallint[])", [mid]),
);
await login(extra);
await act("leave", { team: teams[0] });
await login(users[0]);
await assert.rejects(rate());
console.log("OK: planos, modalidades, permissões, contrato, média e saída");
const { default: checkout, validPayment } =
  await import("./netlify/functions/pro.mjs");
const payment = {
  live_mode: true,
  collector_id: 10,
  currency_id: "BRL",
  transaction_amount: 19.99,
  external_reference: "order",
  metadata: { product: "jogador_pro" },
  date_last_updated: new Date().toISOString(),
  id: 123,
};
assert.ok(validPayment(payment, { id: "order" }, 10));
for (const x of [
  { live_mode: false },
  { collector_id: 99 },
  { currency_id: "USD" },
  { transaction_amount: 1 },
  { external_reference: "wrong" },
  { metadata: {} },
])
  assert.ok(!validPayment({ ...payment, ...x }, { id: "order" }, 10));
assert.ok(
  !validPayment(payment, { id: "order", payment_id: "42", paid: true }, 10),
);
delete process.env.MP_ACCESS_TOKEN;
assert.equal(
  (await checkout(new Request("https://example.test", { method: "POST" })))
    .status,
  503,
);
console.log(
  "OK: checkout bloqueado sem chave, destinatário, valor, pedido e moeda",
);

await login(users[0]);
const personal = (
  await sql(
    "insert into posts(actor,media,video,caption) values($1,$2,false,'Pessoal') returning id",
    [users[0], users[0] + "/one"],
  )
)[0].id;
const club = (
  await sql(
    "insert into posts(actor,media,video,caption,publisher,team,slides,design) values($1,$2,false,'Clube',$3,$3,$4,$5) returning id",
    [
      users[0],
      users[0] + "/two",
      teams[0],
      JSON.stringify([{ media: users[0] + "/three", video: false }]),
      JSON.stringify({ filter: "Cinema", text: "Gol" }),
    ],
  )
)[0].id;
await sql("update posts set caption='Editado' where id=$1", [personal]);
assert.equal(
  (await sql("select caption from posts where id=$1", [personal]))[0].caption,
  "Editado",
);
await assert.rejects(
  sql(
    "insert into posts(actor,media,video,publisher,team) values($1,$2,false,$3,$3)",
    [users[0], users[0] + "/fake", teams[1]],
  ),
);
await login(users[1]);
assert.equal(
  (
    await sql("update posts set caption='Invadido' where id=$1 returning id", [
      personal,
    ])
  ).length,
  0,
);
assert.equal(
  (
    await sql("update posts set caption='Invadido' where id=$1 returning id", [
      club,
    ])
  ).length,
  0,
);
await assert.rejects(
  sql("insert into posts(actor,media,video,slides) values($1,$2,false,$3)", [
    users[1],
    users[1] + "/four",
    JSON.stringify([{ media: users[0] + "/three", video: false }]),
  ]),
);
console.log(
  "OK: cachê gratuito, propostas, publicação pessoal e do time, edição e isolamento",
);

await sql("insert into team_follows(actor,team) values($1,$2)", [
  users[1],
  teams[0],
]);
await assert.rejects(
  sql("insert into team_follows(actor,team) values($1,$2)", [
    users[0],
    teams[1],
  ]),
);
assert.equal(
  (await sql("delete from posts where id=$1 returning id", [club])).length,
  0,
);
await login(users[0]);
assert.equal(
  (await sql("select * from team_follows where team=$1", [teams[0]])).length,
  1,
);
assert.equal(
  (await sql("delete from posts where id=$1 returning id", [club])).length,
  1,
);
console.log("OK: seguidores dos times e controle de exclusão");

// Bia: virtual demo cards remain completely separate from real posts and profiles.
await login(users[1]);
await assert.rejects(sql("select public.bia_admin()"));
await assert.rejects(sql("select jogador.bia_publish_due()"));
await assert.rejects(
  sql(
    "insert into public.bia_test_posts(caption,media_kind) values('forged','photo')",
  ),
);
await login(users[0]);
assert.equal(
  (await sql("select public.bia_admin() as cfg"))[0].cfg.enabled,
  false,
);
await assert.rejects(
  sql("select public.bia_admin('save',true,0,array['Invalid'],'photo')"),
);
await sql(
  "select public.bia_admin('save',true,2,array['Treino','Ficha'],'photo')",
);
await db.exec("reset role");
const trueNext = (await sql("select next_run from jogador.bia_settings"))[0]
  .next_run;
assert.equal(
  (
    await sql(
      "select jogador.bia_publish_due($1::timestamptz - interval '1 minute') as ran",
      [trueNext],
    )
  )[0].ran,
  false,
);
assert.equal(
  (
    await sql("select jogador.bia_publish_due($1::timestamptz) as ran", [
      trueNext,
    ])
  )[0].ran,
  true,
);
assert.equal(
  (
    await sql("select jogador.bia_publish_due($1::timestamptz) as ran", [
      trueNext,
    ])
  )[0].ran,
  false,
);
await login(users[0]);
await sql("select public.bia_admin('publish')");
await sql(
  "select public.bia_admin('save',false,2,array['Treino','Ficha'],'photo')",
);
await db.exec("reset role");
assert.equal(
  (
    await sql("select jogador.bia_publish_due(now()+interval '1 day') as ran")
  )[0].ran,
  false,
);
await db.exec("set role anon");
assert.deepEqual(
  (await sql("select caption from public.bia_test_posts"))
    .map((x) => x.caption)
    .sort(),
  ["Ficha", "Treino"],
);
await assert.rejects(sql("select public.bia_admin()"));
await login(users[0]);
await sql("select public.bia_admin('clear')");
assert.equal((await sql("select * from public.bia_test_posts")).length, 0);
assert.equal(
  (await sql("select public.bia_admin() as cfg"))[0].cfg.enabled,
  false,
);
console.log(
  "OK: Bia separada de contas e posts; ADM, agendamento, rotação, deduplicação e pausa",
);

// Legacy likes are hearts; one reaction per real publication; changes notify once.
await login(users[0]);
await sql("select push_device('register',$1,$2,$3)", [
  "https://fcm.googleapis.com/fcm/send/integrated",
  "A".repeat(87),
  "B".repeat(22),
]);
await login(users[1]);
await sql("insert into public.post_likes(actor,post) values($1,$2)", [
  users[1],
  personal,
]);
assert.equal(
  (
    await sql("select kind from public.post_likes where actor=$1 and post=$2", [
      users[1],
      personal,
    ])
  )[0].kind,
  "heart",
);
await assert.rejects(
  sql("insert into public.post_likes(actor,post,kind) values($1,$2,'fire')", [
    users[1],
    personal,
  ]),
);
await assert.rejects(
  sql(
    "update public.post_likes set kind='invalid' where actor=$1 and post=$2",
    [users[1], personal],
  ),
);
await sql(
  "update public.post_likes set kind='fire' where actor=$1 and post=$2",
  [users[1], personal],
);
await sql(
  "update public.post_likes set kind='fire' where actor=$1 and post=$2",
  [users[1], personal],
);
await login(users[2]);
assert.equal(
  (
    await sql(
      "update public.post_likes set kind='clap' where actor=$1 and post=$2 returning kind",
      [users[1], personal],
    )
  ).length,
  0,
);
await assert.rejects(
  sql("insert into public.post_likes(actor,post,kind) values($1,$2,'wow')", [
    users[1],
    personal,
  ]),
);
await sql(
  "insert into public.post_likes(actor,post,kind) values($1,$2,'clap')",
  [users[2], personal],
);
await login(users[0]);
assert.equal(
  (
    await sql(
      "select count(*)::int n from public.notifications where target=$1 and path=$2",
      [users[0], "/post/" + personal],
    )
  )[0].n,
  3,
);
await sql(
  "insert into public.post_likes(actor,post,kind) values($1,$2,'football')",
  [users[0], personal],
);
assert.equal(
  (
    await sql(
      "select count(*)::int n from public.notifications where target=$1 and path=$2",
      [users[0], "/post/" + personal],
    )
  )[0].n,
  3,
);
await login(users[1]);
await sql("delete from public.post_likes where actor=$1 and post=$2", [
  users[1],
  personal,
]);
await login(users[0]);
assert.deepEqual(
  await sql(
    "select kind,count(*)::int n from public.post_likes where post=$1 group by kind order by kind",
    [personal],
  ),
  [
    { kind: "clap", n: 1 },
    { kind: "football", n: 1 },
  ],
);
console.log(
  "OK: reações, legado coração, RLS, unicidade, remoção, notificação sem duplicação e auto-notificação bloqueada",
);

// Exactly the three existing reaction notices produce a single coalesced device signal.
await db.exec("reset role;set role service_role");
const [push] = await sql("select * from push_claim()");
assert.equal(Number(push.generation), 3);
assert.equal((await sql("select * from push_claim()")).length, 0);
await sql("select push_finish($1,$2,$3,'sent')", [
  push.id,
  push.lease_id,
  push.generation,
]);
assert.equal((await sql("select * from push_claim()")).length, 0);
console.log(
  "OK: integrated emoji to push queue, no duplicate signal or self alerts",
);

await login(users[0]);
await sql(
  "select public.bia_admin('save',true,24,array['Primeira antiga','Segunda antiga','Terceira antiga'],'photo')",
);
await sql("select public.bia_admin('publish')");
await db.exec("reset role");
const beforeBia = (await sql("select * from jogador.bia_settings"))[0];
const beforePosts = await sql("select id,caption from public.bia_test_posts");
await db.exec(fs.readFileSync("supabase/010_bia_campaigns.sql", "utf8"));
const cfg0 = (await sql("select * from jogador.bia_settings"))[0];
assert.equal(cfg0.interval_minutes, beforeBia.interval_hours * 60);
assert.equal(cfg0.enabled, true);
assert.equal(cfg0.enabled, beforeBia.enabled);
assert.equal(cfg0.post_count, 3);
assert.equal(cfg0.published_count, 1);
assert.equal(cfg0.cursor_index, beforeBia.cursor_index);
assert.equal(String(cfg0.next_run), String(beforeBia.next_run));
assert.deepEqual(cfg0.captions, beforeBia.captions);
assert.equal(
  (
    await sql(
      "select jogador.bia_publish_due($1::timestamptz-interval '1 minute') ran",
      [cfg0.next_run],
    )
  )[0].ran,
  false,
);
assert.deepEqual(
  await sql("select id,caption from public.bia_test_posts"),
  beforePosts,
);
assert.equal(
  (
    await sql("select jogador.bia_publish_due($1::timestamptz) ran", [
      cfg0.next_run,
    ])
  )[0].ran,
  true,
);
const middle = (await sql("select * from jogador.bia_settings"))[0];
assert.equal(middle.published_count, 2);
assert.equal(
  (
    await sql("select jogador.bia_publish_due($1::timestamptz) ran", [
      middle.next_run,
    ])
  )[0].ran,
  true,
);
const migratedDone = (await sql("select * from jogador.bia_settings"))[0];
assert.equal(migratedDone.enabled, false);
assert.equal(migratedDone.published_count, 3);
assert.equal(
  (
    await sql(
      "select count(distinct caption)::int n from public.bia_test_posts where caption like '% antiga'",
    )
  )[0].n,
  3,
);
const campaign = async (action) =>
  (await sql("select public.bia_campaign_admin($1) as cfg", [action]))[0].cfg;
const saveCampaign = async (
  count,
  random,
  captions = null,
  minutes = 5,
  enabled = true,
) =>
  (
    await sql(
      "select public.bia_campaign_admin('save',$1,$2,$3,$4,$5,'photo') cfg",
      [enabled, minutes, count, random, captions],
    )
  )[0].cfg;
await login(users[1]);
await assert.rejects(campaign("read"));
await assert.rejects(saveCampaign(2, true));
await login(users[0]);
await assert.rejects(saveCampaign(3, false, ["Primeira", "Segunda"]));
await assert.rejects(saveCampaign(2, false, ["Primeira", " primeira "]));
await assert.rejects(saveCampaign(2, true, null, 4));
let trial = await saveCampaign(2, false, ["Primeira", "Segunda"]);
assert.equal(trial.published_count, 0);
const manual = await campaign("publish");
assert.equal(manual.published_count, 0);
assert.equal(String(manual.next_run), String(trial.next_run));
assert.equal(manual.manual_success, true);
await db.exec("reset role");
async function due() {
  const r = (await sql("select next_run from jogador.bia_settings"))[0]
    .next_run;
  assert(r);
  return (
    await sql("select jogador.bia_publish_due($1::timestamptz) ran", [r])
  )[0].ran;
}
assert.equal(await due(), true);
await login(users[0]);
assert.equal((await campaign("pause")).enabled, false);
await db.exec("reset role");
assert.equal(
  (await sql("select jogador.bia_publish_due(now()+interval '1 day') ran"))[0]
    .ran,
  false,
);
await login(users[0]);
assert.equal((await campaign("resume")).published_count, 1);
await db.exec("reset role");
assert.equal(await due(), true);
await login(users[0]);
trial = await campaign("read");
assert.equal(trial.enabled, false);
assert.equal(trial.published_count, 2);
assert.equal(trial.stop_reason, "quota");
await assert.rejects(campaign("resume"));
await campaign("publish");
assert.equal((await campaign("read")).enabled, false);
await campaign("clear");
let randomStart = await saveCampaign(35, true);
assert.equal(randomStart.random_remaining, 800);
await db.exec("reset role");
for (let i = 0; i < 35; i++) assert.equal(await due(), true);
assert.equal(
  (await sql("select count(*)::int n from public.bia_test_posts"))[0].n,
  30,
);
assert.equal(
  (
    await sql(
      "select count(distinct caption)::int n from public.bia_test_posts",
    )
  )[0].n,
  30,
);
assert.equal(
  (
    await sql(
      "select count(*)::int n from jogador.bia_caption_history where digest in (select jogador.bia_text_digest(caption) from jogador.bia_caption_pool())",
    )
  )[0].n,
  35,
);
await login(users[0]);
await campaign("clear");
randomStart = await saveCampaign(5, true);
assert.equal(randomStart.random_remaining, 765);
await db.exec("reset role");
for (let i = 0; i < 5; i++) assert.equal(await due(), true);
assert.equal(
  (
    await sql(
      "select count(*)::int n from jogador.bia_caption_history where digest in (select jogador.bia_text_digest(caption) from jogador.bia_caption_pool())",
    )
  )[0].n,
  40,
);
await login(users[0]);
assert.equal((await campaign("read")).random_remaining, 760);
// Fill the finite pool to one unused phrase to verify depletion behavior.
await db.exec("reset role");
await sql(`insert into jogador.bia_caption_history(digest)
select jogador.bia_text_digest(caption) from jogador.bia_caption_pool() p
where not exists(select 1 from jogador.bia_caption_history h where h.digest=jogador.bia_text_digest(p.caption))
order by caption limit 759 on conflict do nothing`);
await login(users[0]);
await assert.rejects(saveCampaign(2, true));
await saveCampaign(1, true);
assert.equal((await campaign("publish")).manual_success, true);
const depleted = await campaign("publish");
assert.equal(depleted.manual_success, false);
assert.equal(depleted.enabled, false);
assert.equal(depleted.stop_reason, "exhausted");
assert.equal(depleted.random_remaining, 0);
console.log(
  "OK: Bia campanhas preservam migração, quantidade, intervalo, pausa, teste manual, 40 frases inéditas após poda/limpeza, esgotamento",
);

// Individual moderation is limited to the system administrator.
await db.exec("reset role");
await db.exec(fs.readFileSync("supabase/011_bia_delete_post.sql", "utf8"));
const removable = (await sql("select id from public.bia_test_posts limit 1"))[0]
  .id;
const settingsBeforeDelete = (
  await sql("select * from jogador.bia_settings")
)[0];
const historyBeforeDelete = await sql(
  "select count(*)::int n from jogador.bia_caption_history",
);
const postCountBeforeDelete = (
  await sql("select count(*)::int n from public.bia_test_posts")
)[0].n;
await login(users[1]);
await assert.rejects(
  sql("select public.bia_delete_post($1)", [removable]),
  /Apenas administradores do sistema/,
);
await assert.rejects(
  sql("delete from public.bia_test_posts where id=$1", [removable]),
);
await db.exec("reset role; set role anon");
await assert.rejects(sql("select public.bia_delete_post($1)", [removable]));
await login(users[0]);
assert.equal(
  (await sql("select public.bia_delete_post($1) as deleted", [removable]))[0]
    .deleted,
  true,
);
assert.equal(
  (await sql("select public.bia_delete_post($1) as deleted", [removable]))[0]
    .deleted,
  false,
);
await db.exec("reset role");
assert.equal(
  (await sql("select count(*)::int n from public.bia_test_posts"))[0].n,
  postCountBeforeDelete - 1,
);
assert.deepEqual(
  (await sql("select * from jogador.bia_settings"))[0],
  settingsBeforeDelete,
);
assert.deepEqual(
  await sql("select count(*)::int n from jogador.bia_caption_history"),
  historyBeforeDelete,
);
console.log(
  "OK: exclusão individual Bia exclusiva do ADM, sem alterar campanha ou histórico",
);
// Mention notifications: player/team collisions are explicit, repeat edits do not re-notify.
await db.exec("reset role");
await db.exec(fs.readFileSync("supabase/013_post_mentions.sql", "utf8"));
await login(users[0]);
const mentionPost = (
  await sql(
    "insert into posts(actor,media,video,caption) values($1,$2,false,$3) returning id",
    [
      users[0],
      users[0] + "/mention",
      "@club1 @time:club2 @club1 @club0 @inexistente email@club2.com",
    ],
  )
)[0].id;
await db.exec("reset role");
let mentioned = await sql(
  "select target from public.notifications where path=$1 and body like '%mencionou%'",
  ["/post/" + mentionPost],
);
assert.deepEqual(mentioned.map((x) => x.target).sort(), users.slice(1).sort());
await login(users[0]);
await sql("update posts set caption='Sem marcações' where id=$1", [
  mentionPost,
]);
await sql(
  "update posts set caption='@club1 @time:club2 novamente' where id=$1",
  [mentionPost],
);
await assert.rejects(sql("select * from jogador.post_mention_notices"));
await db.exec("reset role");
assert.equal(
  (
    await sql(
      "select count(*)::int n from public.notifications where path=$1 and body like '%mencionou%'",
      ["/post/" + mentionPost],
    )
  )[0].n,
  2,
);
console.log(
  "OK: menções a jogador/time, sem autoaviso, e-mail falso ou duplicidade na edição",
);
await db.exec("reset role");
await db.exec(fs.readFileSync("supabase/015_pro_market.sql", "utf8"));
await sql("update public.pro_orders set paid=false where player=$1", [
  users[1],
]);
await sql(
  "insert into public.market_value_history(player,game,delta) values($1,$2,120) on conflict(player,game) do nothing",
  [users[1], game],
);
await login(users[1]);
let locked = (
  await sql(
    "select worth,market_unlocked from public.player_directory where id=$1",
    [users[1]],
  )
)[0];
assert.equal(locked.worth, null);
assert.equal(locked.market_unlocked, false);
assert.equal(
  (
    await sql("select delta from public.market_value_history where player=$1", [
      users[1],
    ])
  ).length,
  0,
);
assert.equal(
  (
    await sql("select market_unlocked from public.athletes where id=$1", [
      users[0],
    ])
  )[0].market_unlocked,
  true,
);
await db.exec("reset role; set role anon");
assert.equal(
  (
    await sql("select worth from public.player_directory where id=$1", [
      users[1],
    ])
  )[0].worth,
  null,
);
assert.equal(
  (
    await sql("select delta from public.market_value_history where player=$1", [
      users[1],
    ])
  ).length,
  0,
);
await db.exec("reset role");
await sql("update public.pro_orders set paid=true where player=$1", [users[1]]);
await login(users[1]);
const unlocked = (
  await sql(
    "select worth,market_unlocked from public.player_directory where id=$1",
    [users[1]],
  )
)[0];
assert.equal(unlocked.market_unlocked, true);
assert(unlocked.worth >= 1000);
assert.equal(
  (
    await sql("select delta from public.market_value_history where player=$1", [
      users[1],
    ])
  ).length,
  1,
);
console.log(
  "OK: valor e histórico J$ ocultos no banco para perfil Free, ADM e PRO habilitados; upgrade preserva evolução",
);
await db.close();
