// Distance is calculated between municipality reference points, not homes or GPS locations.
export const normalize = (value) =>
  String(value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase();
export const cityKey = (city, uf) => normalize(city) + "|" + normalize(uf);
export function cityIndex(cities) {
  return new Map(cities.map((c) => [cityKey(c[0], c[1]), c]));
}
export function resolveCity(cities, city, uf) {
  if (!normalize(city)) return null;
  const matches = cities.filter(
    (c) =>
      normalize(c[0]) === normalize(city) &&
      (!uf || normalize(c[1]) === normalize(uf)),
  );
  return matches.length === 1 ? matches[0] : null;
}
export function distanceKm(a, b) {
  const radians = (degrees) => (degrees * Math.PI) / 180;
  const p = radians(b[2] - a[2]);
  const q = radians(b[3] - a[3]);
  const h =
    Math.sin(p / 2) ** 2 +
    Math.cos(radians(a[2])) * Math.cos(radians(b[2])) * Math.sin(q / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(Math.min(1, Math.max(0, h))));
}
export const defaults = {
  query: "",
  sport: "",
  position: "",
  uf: "",
  city: "",
  radius: "0",
  fee: "",
  available: false,
  foot: "",
  minAge: "",
  maxAge: "",
  sort: "worth",
};
export function filterPlayers(players, filters, cities, memberships, teams) {
  const index = cityIndex(cities);
  const origin = resolveCity(cities, filters.city, filters.uf);
  const radius = Number(filters.radius);
  const query = normalize(filters.query);
  const number = (p, key) => Number(p[key] ?? 0);
  const rows = [];
  if (radius > 0 && !origin) return { rows, origin };
  const activeMemberships = new Map(
    memberships.filter((m) => !m.left_at).map((m) => [m.player, m]),
  );
  const teamById = new Map(teams.map((t) => [t.id, t]));
  for (const p of players) {
    const m = activeMemberships.get(p.id);
    const club = m && teamById.get(m.team);
    const location = index.get(cityKey(p.city, p.uf));
    const distance = origin && location ? distanceKm(origin, location) : null;
    const available = !m && p.availability !== "Indisponível";
    if (
      query &&
      !normalize(
        [
          p.name,
          p.username,
          p.city,
          p.uf,
          p.sport,
          p.pos,
          ...(p.secondary || []),
          club?.name,
        ].join(" "),
      ).includes(query)
    )
      continue;
    if (filters.sport && p.sport !== filters.sport) continue;
    if (
      filters.position &&
      p.pos !== filters.position &&
      !(p.secondary || []).includes(filters.position)
    )
      continue;
    if (filters.foot && p.dominant !== filters.foot) continue;
    if (filters.minAge !== "" && number(p, "age") < Number(filters.minAge))
      continue;
    if (filters.maxAge !== "" && number(p, "age") > Number(filters.maxAge))
      continue;
    if (filters.available && !available) continue;
    if (filters.fee === "free" && p.fee_cents !== 0) continue;
    if (filters.fee === "paid" && !(p.fee_cents > 0)) continue;
    if (filters.fee === "negotiable" && p.fee_cents != null) continue;
    // A radius can cross UF boundaries; the selected UF identifies the reference city.
    if (radius > 0) {
      if (distance === null || distance > radius) continue;
    } else {
      if (filters.uf && p.uf !== filters.uf) continue;
      if (filters.city && normalize(p.city) !== normalize(filters.city))
        continue;
    }
    rows.push({ p, club, m, distance, available });
  }
  const compare = (a, b) => {
    const num = (key) => number(b.p, key) - number(a.p, key);
    const market = () =>
      Number(a.p.worth == null) - Number(b.p.worth == null) || num("worth");
    switch (filters.sort) {
      case "distance":
        return (a.distance ?? Infinity) - (b.distance ?? Infinity) || market();
      case "age":
        return number(a.p, "age") - number(b.p, "age");
      case "goals":
        return num("goals");
      case "games":
        return num("games");
      case "assists":
        return num("assists");
      case "fee":
        return (a.p.fee_cents ?? Infinity) - (b.p.fee_cents ?? Infinity);
      case "name":
        return a.p.name.localeCompare(b.p.name, "pt-BR");
      default:
        return market();
    }
  };
  rows.sort(
    (a, b) =>
      compare(a, b) ||
      a.p.name.localeCompare(b.p.name, "pt-BR") ||
      String(a.p.id).localeCompare(String(b.p.id)),
  );
  return { rows, origin };
}
