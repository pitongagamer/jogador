import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  defaults,
  resolveCity,
  distanceKm,
  filterPlayers,
} from "./src/playerDirectory.mjs";
const cities = JSON.parse(readFileSync("public/data/municipios.json", "utf8"));
assert(cities.length > 5500);
const tatui = resolveCity(cities, "tatui", "SP");
const boituva = resolveCity(cities, "Boituva", "SP");
const sorocaba = resolveCity(cities, "Sorocaba", "SP");
const campinas = resolveCity(cities, "Campinas", "SP");
assert(tatui && boituva && sorocaba && campinas);
assert.equal(distanceKm(tatui, tatui), 0);
assert(distanceKm(tatui, boituva) > 10 && distanceKm(tatui, boituva) < 30);
assert(distanceKm(tatui, sorocaba) > 30 && distanceKm(tatui, sorocaba) < 70);
assert.equal(resolveCity(cities, "São Domingos", ""), null);
const base = {
  sport: "Futebol",
  pos: "Meia",
  secondary: ["Volante"],
  availability: "Disponível",
  uf: "SP",
  age: 25,
  dominant: "Direito",
  height: 180,
  games: 10,
  goals: 7,
  assists: 3,
};
const players = [
  {
    ...base,
    id: "a",
    name: "João",
    username: "joao",
    city: "Tatuí",
    fee_cents: 0,
    worth: 2000,
  },
  {
    ...base,
    id: "b",
    name: "Bruno",
    username: "bruno",
    city: "Boituva",
    fee_cents: 10000,
    worth: 3500,
  },
  {
    ...base,
    id: "c",
    name: "Carlos",
    username: "carlos",
    city: "Sorocaba",
    fee_cents: null,
    worth: 3000,
  },
  {
    ...base,
    id: "d",
    name: "Davi",
    username: "davi",
    city: "Campinas",
    fee_cents: 10000,
    worth: 4000,
    availability: "Indisponível",
  },
  {
    ...base,
    id: "e",
    name: "Elton",
    username: "elton",
    city: "Cidade não cadastrada",
    fee_cents: 0,
    worth: 5000,
  },
];
const teams = [{ id: "club", name: "Atlético" }];
const memberships = [{ player: "b", team: "club", left_at: null }];
const get = (f = {}) =>
  filterPlayers(
    players,
    { ...defaults, ...f },
    cities,
    memberships,
    teams,
  ).rows.map((r) => r.p.id);
assert.deepEqual(get({ city: "tatui", uf: "SP" }), ["a"]);
assert.deepEqual(
  get({ city: "Tatuí", uf: "SP", radius: "25", sort: "distance" }),
  ["a", "b"],
);
assert.deepEqual(
  get({ city: "Tatuí", uf: "SP", radius: "50", sort: "distance" }),
  ["a", "b", "c"],
);
assert.deepEqual(get({ city: "Inexistente", radius: "25" }), []);
assert.deepEqual(get({ query: "joao" }), ["a"]);
assert.deepEqual(get({ query: "atletico" }), ["b"]);
assert.deepEqual(get({ available: true, fee: "free" }), ["e", "a"]);
assert.deepEqual(get({ fee: "negotiable" }), ["c"]);
assert.equal(get({ position: "Volante" }).length, 5);
assert.equal(get({ maxAge: "24" }).length, 0);
const parana = resolveCity(cities, "Foz do Iguaçu", "PR");
assert(parana);
const borderCities = [
  ["Referência", "SP", -22, -51],
  ["Vizinha", "PR", -22.1, -51],
];
const r = filterPlayers(
  [{ ...base, id: "pr", name: "P", city: "Vizinha", uf: "PR" }],
  { ...defaults, city: "Referência", uf: "SP", radius: "25" },
  borderCities,
  [],
  [],
);
assert.equal(r.rows.length, 1);
console.log(
  "OK: 5,571 municipalities, normalized search, city/radius, crossing state borders, availability, fee, team, age, position and sort",
);
