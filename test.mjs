import { PGlite } from "@electric-sql/pglite";
import fs from "node:fs";
import assert from "node:assert/strict";
const db = new PGlite();
await db.exec(`create role anon;create role authenticated;create schema auth;create table auth.users(id uuid primary key); create function auth.uid() returns uuid language sql as $$select current_setting('app.uid')::uuid$$;grant usage on schema auth to authenticated;
create schema storage;create table storage.buckets(id text,name text,public boolean,file_size_limit int,allowed_mime_types text[]);create table storage.objects(name text,bucket_id text); create publication supabase_realtime;`);
try {
  await db.exec(fs.readFileSync("supabase/schema.sql", "utf8"));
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
  const slug = "club" + teams.length;
  await sql(
    "insert into profiles(id,username,name,photo,city,uf,age,height,sport,pos,dominant,availability)values($1,$2,'Teste',$3,'Tatuí','SP',25,180,'Futebol','ATA','Direito','Livre')",
    [id, slug, id + "/photo"],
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
  stats: users
    .slice(0, 2)
    .map((player, i) => ({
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
