import { PGlite } from "@electric-sql/pglite";
import fs from "node:fs";
import assert from "node:assert/strict";
const db = new PGlite();
const sql = async (q, p = []) => (await db.query(q, p)).rows;
const login = async (id) =>
  db.exec("reset role;set app.uid='" + id + "';set role authenticated");
await db.exec(`create role service_role;create role anon;create role authenticated;
create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql as $$select nullif(current_setting('app.uid',true),'')::uuid$$;grant usage on schema auth to authenticated;
create schema storage;create table storage.buckets(id text,name text,public boolean,file_size_limit int,allowed_mime_types text[]);create table storage.objects(name text,bucket_id text);create publication supabase_realtime;
alter table storage.objects enable row level security;grant usage on schema storage to authenticated;grant select,insert,delete on storage.objects to authenticated;`);
for (const file of [
  "schema.sql",
  "002_clubes.sql",
  "003_social.sql",
  "004_team_social.sql",
  "012_stories.sql",
])
  await db.exec(fs.readFileSync("supabase/" + file, "utf8"));
const users = [
  crypto.randomUUID(),
  crypto.randomUUID(),
  crypto.randomUUID(),
  crypto.randomUUID(),
];
const [author, follower, stranger, captain] = users;
for (let i = 0; i < users.length; i++) {
  const id = users[i];
  await sql("insert into auth.users values($1)", [id]);
  await login(id);
  await sql(
    "insert into profiles(id,username,name,photo,city,uf,age,height,sport,pos,dominant,availability) values($1,$2,$2,$3,'Tatuí','SP',25,180,'Futebol','Meia','Direito','Disponível')",
    [id, "teste" + i, id + "/photo"],
  );
  await db.exec("reset role");
}
await sql("insert into jogador.administrators values($1),($2)", [
  author,
  captain,
]);
await login(author);
const team = (
  await sql("select action('team',$1) id", [
    {
      name: "Time teste",
      slug: "time-teste",
      badge: author + "/badge",
      city: "Tatuí",
      uf: "SP",
      sport: "Futebol",
    },
  ])
)[0].id;
await db.exec("reset role");
await sql(
  "insert into team_members(team,player,role) values($1,$2,'Capitão')",
  [team, captain],
);
await login(author);
async function makeStory(audience, publisher = null) {
  const m = author + "/" + crypto.randomUUID() + ".png";
  await sql(
    "insert into storage.objects(name,bucket_id) values($1,'stories')",
    [m],
  );
  return (
    await sql(
      "insert into public.stories(actor,publisher,media,video,caption,audience) values($1,$2,$3,false,'teste',$4) returning id,media,created,expires_at",
      [author, publisher, m, audience],
    )
  )[0];
}
const pub = await makeStory("public"),
  privateStory = await makeStory("followers"),
  club = await makeStory("followers", team);
assert.equal(new Date(pub.expires_at) - new Date(pub.created), 86400000);
await assert.rejects(
  sql("insert into public.stories(actor,media,video) values($1,$2,false)", [
    author,
    author + "/missing.png",
  ]),
);
await assert.rejects(
  sql("insert into public.story_views(story_id,viewer) values($1,$2)", [
    pub.id,
    author,
  ]),
);
await assert.rejects(
  sql(
    "update public.stories set expires_at=now()+interval '7 days' where id=$1",
    [pub.id],
  ),
);
await login(follower);
assert.equal((await sql("select id from stories")).length, 1);
assert.equal(
  (await sql("select name from storage.objects where bucket_id='stories'"))
    .length,
  1,
);
await assert.rejects(
  sql("insert into public.story_views(story_id,viewer) values($1,$2)", [
    privateStory.id,
    follower,
  ]),
);
await sql("insert into follows(actor,target) values($1,$2)", [
  follower,
  author,
]);
await sql("insert into team_follows(actor,team) values($1,$2)", [
  follower,
  team,
]);
assert.equal((await sql("select id from stories")).length, 3);
assert.equal(
  (await sql("select name from storage.objects where bucket_id='stories'"))
    .length,
  3,
);
await sql(
  "insert into public.story_views(story_id,viewer) values($1,$2),($3,$2),($4,$2)",
  [pub.id, follower, privateStory.id, club.id],
);
await sql(
  "insert into public.story_views(story_id,viewer) values($1,$2) on conflict do nothing",
  [pub.id, follower],
);
assert.equal((await sql("select story_id from story_views")).length, 3);
await assert.rejects(
  sql("insert into public.story_views(story_id,viewer) values($1,$2)", [
    pub.id,
    stranger,
  ]),
);
assert.equal(
  (await sql("delete from stories where id=$1 returning id", [pub.id])).length,
  0,
);
await login(stranger);
assert.equal((await sql("select id from stories")).length, 1);
assert.equal((await sql("select story_id from story_views")).length, 0);
await sql("insert into story_views(story_id,viewer) values($1,$2)", [
  pub.id,
  stranger,
]);
await assert.rejects(
  sql("insert into storage.objects(name,bucket_id) values($1,'stories')", [
    author + "/forged.png",
  ]),
);
const outsiderPath = stranger + "/unauthorized.png";
await sql("insert into storage.objects(name,bucket_id) values($1,'stories')", [
  outsiderPath,
]);
await assert.rejects(
  sql(
    "insert into stories(actor,publisher,media,video) values($1,$2,$3,false)",
    [stranger, team, outsiderPath],
  ),
);
await login(author);
assert.equal(
  (await sql("select story_id from story_views where story_id=$1", [pub.id]))
    .length,
  2,
);
await login(captain);
assert.equal(
  (await sql("select story_id from story_views where story_id=$1", [club.id]))
    .length,
  1,
);
assert.equal(
  (await sql("delete from stories where id=$1 returning id", [club.id])).length,
  1,
);
await login(follower);
assert.equal(
  (await sql("select story_id from story_views where story_id=$1", [club.id]))
    .length,
  0,
);
assert.equal(
  (await sql("select name from storage.objects where name=$1", [club.media]))
    .length,
  0,
);
await db.exec("reset role");
await sql(
  "update stories set created=now()-interval '25 hours',expires_at=now()-interval '1 hour' where id=$1",
  [pub.id],
);
await login(stranger);
assert.equal((await sql("select id from stories")).length, 0);
assert.equal(
  (await sql("select name from storage.objects where name=$1", [pub.media]))
    .length,
  0,
);
assert.equal((await sql("select story_id from story_views")).length, 0);
await login(author);
assert.equal(
  (await sql("select id from stories where id=$1", [pub.id])).length,
  0,
);
// Limit active capacity even when inserting through the database directly.
for (let i = 0; i < 19; i++) await makeStory("public");
await assert.rejects(makeStory("public"), /Limite de 20 stories ativos/);
await db.exec("reset role;set role anon");
await assert.rejects(sql("select * from stories"));
await assert.rejects(sql("select * from story_views"));
await db.close();
console.log(
  "OK: private Stories storage, 24h server expiry, followers/team audience, single view per viewer, owner/captain restrictions, expired media blocked, own deletion",
);
