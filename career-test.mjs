import { PGlite } from "@electric-sql/pglite";
import fs from "node:fs";
import assert from "node:assert/strict";
const db = new PGlite();
await db.exec(`create role service_role;create role anon;create role authenticated;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql as $$ select nullif(current_setting('app.uid',true),'')::uuid $$;grant usage on schema auth to authenticated,anon;
create schema storage;create table storage.buckets(id text,name text,public boolean,file_size_limit int,allowed_mime_types text[]);create table storage.objects(name text,bucket_id text);create publication supabase_realtime;`);
for (const p of ["schema.sql", "002_clubes.sql", "014_career_history.sql"])
  await db.exec(fs.readFileSync("supabase/" + p, "utf8"));
const sql = async (q, p = []) => (await db.query(q, p)).rows;
const users = [crypto.randomUUID(), crypto.randomUUID(), crypto.randomUUID()],
  [pro, admin, free] = users;
const login = async (id) =>
  db.exec("reset role;set app.uid='" + id + "';set role authenticated");
const guest = async () => db.exec("reset role;set app.uid='';set role anon");
for (const [index, id] of users.entries()) {
  await sql("insert into auth.users values($1)", [id]);
  await login(id);
  await sql(
    "insert into profiles(id,username,name,photo,city,uf,age,height,sport,pos,dominant,availability)values($1,$2,'Teste',$3,'Tatuí','SP',25,180,'Futebol','Meia','Direito','Livre')",
    [id, "athlete" + index, id + "/photo"],
  );
  await db.exec("reset role");
}
await sql("insert into jogador.administrators values($1)", [admin]);
await sql(
  "insert into pro_orders(player,paid,payment_id,payment_updated)values($1,true,'fixture',now())",
  [pro],
);
const history = async (id) =>
  (await sql("select career_history($1) v", [id]))[0].v;
const manage = async (action, entry, payload) =>
  (await sql("select career_manage($1,$2,$3) v", [action, entry, payload]))[0]
    .v;
const entry = {
  club_name: "União Exemplo",
  start_year: 2020,
  end_year: 2022,
  season: "2020/22",
  position: "Meia",
  games: 30,
  goals: 0,
  assists: null,
};
await login(free);
assert.equal((await history(free)).available, false);
await assert.rejects(manage("create", null, entry), /exclusivo/);
await login(pro);
assert.equal((await history(pro)).available, true);
assert.equal((await history(pro)).is_public, false);
await assert.rejects(sql("select * from jogador.career_entries"));
let h = await manage("create", null, entry);
assert.equal(h.entries.length, 1);
assert.equal(h.entries[0].goals, 0);
assert.equal(h.entries[0].assists, null);
const id = h.entries[0].id;
await assert.rejects(
  manage("create", null, { ...entry, start_year: 2022, end_year: 2020 }),
  /Período inválido/,
);
await assert.rejects(manage("create", null, { ...entry, games: -1 }));
await assert.rejects(
  manage("create", null, {
    ...entry,
    start_year: 2021,
    start_month: 11,
    end_year: 2021,
    end_month: 2,
  }),
  /Período inválido/,
);
await guest();
assert.equal((await history(pro)).available, false);
await assert.rejects(manage("create", null, entry));
await login(admin);
assert.equal((await history(admin)).editable, true);
await assert.rejects(manage("update", id, entry), /indisponível/);
await assert.rejects(manage("remove", id), /indisponível/);
assert.equal(
  (await manage("create", null, { ...entry, club_name: "ADM Clube" })).entries
    .length,
  1,
);
await login(pro);
h = await manage("update", id, { ...entry, games: 44 });
assert.equal(h.entries[0].games, 44);
h = await manage("visibility", null, { public: true });
assert.equal(h.is_public, true);
await guest();
h = await history(pro);
assert.equal(h.available, true);
assert.equal(h.editable, false);
assert.equal(h.entries[0].club_name, entry.club_name);
// Downgrade removes access without deleting the athlete's history; reactivation restores it.
await db.exec("reset role");
await sql("update pro_orders set paid=false where player=$1", [pro]);
await login(pro);
assert.equal((await history(pro)).available, false);
await assert.rejects(manage("remove", id));
await guest();
assert.equal((await history(pro)).available, false);
await db.exec("reset role");
await sql("update pro_orders set paid=true where player=$1", [pro]);
await login(pro);
h = await history(pro);
assert.equal(h.entries[0].games, 44);
await manage("visibility", null, { public: false });
await guest();
assert.equal((await history(pro)).available, false);
await db.exec("reset role");
await db.exec("set app.uid='" + pro + "'");
const [team] = await sql(
  "insert into teams(name,slug,badge,city,uf,sport,owner_id) values('Clube oficial','official',$1,'Tatuí','SP','Futebol',$2) returning id",
  [pro + "/badge", pro],
);
await sql(
  "insert into team_members(team,player,role,joined) values($1,$2,'Atleta','2021-01-01')",
  [team.id, pro],
);
await db.exec("set app.uid='" + admin + "'");
const [opponent] = await sql(
  "insert into teams(name,slug,badge,city,uf,sport,owner_id) values('Outro clube','rival',$1,'Tatuí','SP','Futebol',$2) returning id",
  [admin + "/badge", admin],
);
const [challenge] = await sql(
  "insert into team_challenges(home,away,turn,sport,starts,venue,kind) values($1,$2,$1,'Futebol','2021-02-01','Campo','Amistoso') returning id",
  [team.id, opponent.id],
);
const [match] = await sql(
  "insert into matches(challenge,home_score,away_score,finished) values($1,2,1,'2021-02-01') returning id",
  [challenge.id],
);
await sql(
  "insert into match_stats(game,player,team,present,goals,assists,cards,mvp,win) values($1,$2,$3,true,2,1,0,false,true)",
  [match.id, pro, team.id],
);
await login(pro);
h = await manage("create", null, {
  ...entry,
  team_id: team.id,
  club_name: "fake name",
});
assert(
  h.entries.some(
    (e) => e.club_name === "Clube oficial" && e.team_id === team.id,
  ),
);
assert.equal(h.registered.length, 1);
assert.equal(h.registered[0].games, 1);
assert.equal(h.registered[0].goals, 2);
assert.equal(h.registered[0].assists, 1);
h = await manage("remove", id);
assert.equal(h.entries.length, 1);
assert.equal(h.registered.length, 1);
console.log(
  "OK: carreira CRUD, clube vinculado, estatísticas verdadeiras, períodos inválidos, transparência, RLS, dono PRO/ADM, Free/guest gate, privacidade e downgrade",
);
await db.close();
