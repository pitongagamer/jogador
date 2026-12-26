import { useEffect, useMemo, useState } from "react";
import {
  ArrowRight,
  Goal,
  MapPin,
  Search,
  Shield,
  SlidersHorizontal,
  Users,
} from "lucide-react";
import { href, pic, positions, sports, states, type Row } from "./core";
import { defaults, filterPlayers, normalize } from "./playerDirectory.mjs";

type City = [string, string, number, number];
type Filters = {
  query: string;
  sport: string;
  position: string;
  uf: string;
  city: string;
  radius: string;
  fee: string;
  available: boolean;
  foot: string;
  minAge: string;
  maxAge: string;
  sort: string;
};
const PAGE_SIZE = 24;
function filtersFromUrl(): Filters {
  const search = new URLSearchParams(location.search);
  const initial: Filters = { ...defaults };
  for (const key of Object.keys(defaults) as (keyof Filters)[]) {
    const val = search.get(key);
    if (val === null) continue;
    if (key === "available") initial.available = val === "1";
    else if (key === "radius")
      initial.radius = [
        "0",
        "10",
        "25",
        "50",
        "100",
        "150",
        "250",
        "500",
      ].includes(val)
        ? val
        : "0";
    else if (key === "minAge" || key === "maxAge")
      initial[key] = /^\d{1,3}$/.test(val) ? val : "";
    else initial[key] = val.slice(0, 100);
  }
  return initial;
}
function storeFilters(filters: Filters) {
  if (location.pathname !== "/jogadores") return;
  const query = new URLSearchParams();
  for (const key of Object.keys(defaults) as (keyof Filters)[]) {
    if (filters[key] !== defaults[key])
      query.set(key, filters[key] === true ? "1" : String(filters[key]));
  }
  const next = query.toString();
  history.replaceState(
    history.state,
    "",
    "/jogadores" + (next ? "?" + next : ""),
  );
}
const fee = (c: number | null | undefined) =>
  c == null
    ? "A combinar"
    : c === 0
      ? "Grátis"
      : (c / 100).toLocaleString("pt-BR", {
          style: "currency",
          currency: "BRL",
        });
const worth = (v: number) => "J$ " + Number(v || 0).toLocaleString("pt-BR");
const listOptions = (values: string[]) =>
  values.map((v) => (
    <option key={v} value={v}>
      {v}
    </option>
  ));

export default function PlayersDirectory({
  athletes,
  teams,
  memberships,
  me,
}: {
  athletes: Row[];
  teams: Row[];
  memberships: Row[];
  me?: Row;
}) {
  const [filters, setFilters] = useState<Filters>(filtersFromUrl);
  const [cities, setCities] = useState<City[]>([]);
  const [cityStatus, setCityStatus] = useState<"loading" | "ready" | "error">(
    "loading",
  );
  const [retry, setRetry] = useState(0);
  const [limit, setLimit] = useState(PAGE_SIZE);
  useEffect(() => storeFilters(filters), [filters]);
  useEffect(() => {
    const controller = new AbortController();
    setCityStatus("loading");
    fetch("/data/municipios.json", { signal: controller.signal })
      .then((r) => {
        if (!r.ok) throw Error("Municípios indisponíveis");
        return r.json();
      })
      .then((data) => {
        if (!controller.signal.aborted) {
          setCities(data);
          setCityStatus("ready");
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) setCityStatus("error");
      });
    return () => controller.abort();
  }, [retry]);
  const change = <K extends keyof Filters>(key: K, value: Filters[K]) => {
    setFilters((previous) => ({
      ...previous,
      [key]: value,
      ...(key === "radius" && Number(value) > 0 ? { sort: "distance" } : {}),
    }));
    setLimit(PAGE_SIZE);
  };
  const clear = () => {
    setFilters({ ...defaults });
    setLimit(PAGE_SIZE);
  };
  const { rows, origin } = useMemo(
    () => filterPlayers(athletes, filters, cities, memberships, teams),
    [athletes, filters, cities, memberships, teams],
  );
  const cityOptions = useMemo(() => {
    const q = normalize(filters.city);
    return cities
      .filter(
        (c) =>
          (!filters.uf || filters.uf === c[1]) &&
          (!q || normalize(c[0]).includes(q)),
      )
      .slice(0, 80);
  }, [cities, filters.city, filters.uf]);
  const radius = Number(filters.radius);
  const badAge =
    filters.minAge !== "" &&
    filters.maxAge !== "" &&
    Number(filters.minAge) > Number(filters.maxAge);
  const locationInvalid = radius > 0 && !origin;
  return (
    <>
      <div className="directoryHero">
        <div className="row">
          <span className="tile">
            <Users />
          </span>
          <small>CENTRAL DE ATLETAS</small>
        </div>
        <h1>Jogadores</h1>
        <p>
          Descubra talentos, compare estatísticas e encontre jogadores para o
          seu time.
        </p>
        <div className="directoryMetrics">
          <span>
            <b>{athletes.length}</b> atletas cadastrados
          </span>
          <span>
            <b>{rows.length}</b> resultados
          </span>
          <a href="/explorar">
            Explorar rede <ArrowRight size={14} />
          </a>
        </div>
      </div>
      <section className="directoryFilters">
        <div className="spread">
          <h2>
            <SlidersHorizontal size={19} /> Pesquisa de jogadores
          </h2>
          <button type="button" onClick={clear}>
            Limpar
          </button>
        </div>
        <label className="directorySearch">
          <span className="srOnly">Nome, usuário ou time</span>
          <Search size={18} />
          <input
            placeholder="Nome, @usuário, posição ou time"
            aria-label="Nome, usuário ou time"
            value={filters.query}
            onChange={(e) => change("query", e.target.value.replace(/^@/, ""))}
          />
        </label>
        <div className="directoryLocation">
          <div className="spread">
            <b className="row">
              <MapPin size={17} /> Localização
            </b>
            {me?.city && me?.uf && (
              <button
                type="button"
                onClick={() => {
                  setFilters((f) => ({ ...f, city: me.city, uf: me.uf }));
                  setLimit(PAGE_SIZE);
                }}
              >
                Minha cidade
              </button>
            )}
          </div>
          <div className="directoryFields">
            <label>
              UF
              <select
                aria-label="UF"
                value={filters.uf}
                onChange={(e) => change("uf", e.target.value)}
              >
                <option value="">Todas</option>
                {listOptions(states)}
              </select>
            </label>
            <label>
              Cidade
              <input
                list="directoryMunicipalities"
                placeholder="Ex.: Tatuí"
                aria-label="Cidade"
                value={filters.city}
                onChange={(e) => change("city", e.target.value)}
              />
              <datalist id="directoryMunicipalities">
                {cityOptions.map((c) => (
                  <option key={c[0] + c[1]} value={c[0]}>
                    {c[1]}
                  </option>
                ))}
              </datalist>
            </label>
            <label>
              Raio
              <select
                aria-label="Raio em quilômetros"
                value={filters.radius}
                onChange={(e) => change("radius", e.target.value)}
              >
                <option value="0">Somente cidade</option>
                {[10, 25, 50, 100, 150, 250, 500].map((k) => (
                  <option key={k} value={k}>
                    Até {k} km
                  </option>
                ))}
              </select>
            </label>
          </div>
          <small>
            {radius > 0
              ? "Distância aproximada em linha reta entre cidades, inclusive de outros estados."
              : "Pesquise por cidade/UF ou escolha um raio ao redor dela."}
          </small>
          {radius > 0 && cityStatus === "loading" && (
            <small role="status">Carregando municípios…</small>
          )}
          {radius > 0 && cityStatus === "error" && (
            <small role="alert">
              Não foi possível carregar as coordenadas.{" "}
              <button onClick={() => setRetry((x) => x + 1)}>
                Tentar novamente
              </button>
            </small>
          )}
          {locationInvalid && cityStatus === "ready" && (
            <small role="alert">
              Selecione a UF e digite uma cidade válida para calcular a
              distância.
            </small>
          )}
          {origin && radius > 0 && (
            <small>
              Referência: {origin[0]} / {origin[1]}
            </small>
          )}
        </div>
        <div className="directoryFields">
          <label>
            Esporte
            <select
              aria-label="Esporte"
              value={filters.sport}
              onChange={(e) => change("sport", e.target.value)}
            >
              <option value="">Todos</option>
              {listOptions(sports)}
            </select>
          </label>
          <label>
            Posição
            <select
              aria-label="Posição"
              value={filters.position}
              onChange={(e) => change("position", e.target.value)}
            >
              <option value="">Todas</option>
              {listOptions(positions)}
            </select>
          </label>
          <label>
            Cachê
            <select
              aria-label="Cachê"
              value={filters.fee}
              onChange={(e) => change("fee", e.target.value)}
            >
              <option value="">Todos</option>
              <option value="free">Grátis</option>
              <option value="paid">Com cachê</option>
              <option value="negotiable">A combinar</option>
            </select>
          </label>
        </div>
        <details className="directoryAdvanced">
          <summary>Mais filtros</summary>
          <div className="directoryFields">
            <label>
              Idade mínima
              <input
                type="number"
                min="13"
                max="100"
                placeholder="13"
                aria-label="Idade mínima"
                value={filters.minAge}
                onChange={(e) => change("minAge", e.target.value)}
              />
            </label>
            <label>
              Idade máxima
              <input
                type="number"
                min="13"
                max="100"
                placeholder="100"
                aria-label="Idade máxima"
                value={filters.maxAge}
                onChange={(e) => change("maxAge", e.target.value)}
              />
            </label>
            <label>
              Pé dominante
              <select
                aria-label="Pé dominante"
                value={filters.foot}
                onChange={(e) => change("foot", e.target.value)}
              >
                <option value="">Todos</option>
                {listOptions(["Direito", "Esquerdo", "Ambidestro"])}
              </select>
            </label>
          </div>
        </details>
        <label className="directoryCheck">
          <input
            type="checkbox"
            checked={filters.available}
            onChange={(e) => change("available", e.target.checked)}
          />{" "}
          Somente disponíveis para contratação
        </label>
        {badAge && (
          <small role="alert">
            A idade mínima não pode ser maior do que a máxima.
          </small>
        )}
      </section>
      <div className="spread directoryResultHead">
        <div>
          <h2>
            {rows.length} {rows.length === 1 ? "jogador" : "jogadores"}
          </h2>
          <small>Dados registrados no Jogador</small>
        </div>
        <label>
          Ordenar por
          <select
            aria-label="Ordenar jogadores"
            value={filters.sort}
            onChange={(e) => change("sort", e.target.value)}
          >
            <option value="worth">Valor J$</option>
            <option value="distance" disabled={!origin}>
              Distância
            </option>
            <option value="goals">Gols</option>
            <option value="assists">Assistências</option>
            <option value="games">Jogos</option>
            <option value="age">Menor idade</option>
            <option value="fee">Menor cachê</option>
            <option value="name">Nome</option>
          </select>
        </label>
      </div>
      <section className="directoryResults" aria-label="Lista de jogadores">
        {rows
          .slice(0, limit)
          .map(({ p, club, m, distance, available }: any) => (
            <article className="directoryPlayer" key={p.id}>
              <div className="directoryPlayerTop">
                <a href={href(p)} className="directoryPerson">
                  {p.photo ? (
                    <img
                      className="avatar"
                      src={pic(p.photo)}
                      alt=""
                      loading="lazy"
                    />
                  ) : (
                    <span className="directoryAvatar">
                      <Users />
                    </span>
                  )}
                  <span>
                    <strong>{p.name}</strong>
                    <small>
                      @{p.username} · {p.age} anos · {p.height} cm
                    </small>
                    <small>
                      {p.pos} · {p.sport}
                    </small>
                  </span>
                </a>
                <div className="directoryValue">
                  <small>Valor de mercado</small>
                  {p.market_unlocked === true && p.worth != null ? (
                    <b>{worth(p.worth)}</b>
                  ) : (
                    <b className="directoryLocked">🔒 Pro</b>
                  )}
                </div>
              </div>
              <div className="directoryMeta">
                <span>
                  <MapPin size={15} />
                  {p.city}/{p.uf}
                  {distance != null && <b> · {Math.round(distance)} km</b>}
                </span>
                <span>
                  <Shield size={15} />
                  {club ? (
                    <a href={"/times/" + club.slug}>{club.name}</a>
                  ) : m ? (
                    "Com time"
                  ) : (
                    "Sem time"
                  )}
                </span>
              </div>
              <div className="directoryStats">
                {[
                  ["Jogos", p.games],
                  ["Gols", p.goals],
                  ["Assist.", p.assists],
                  ["Vitórias", p.wins],
                ].map(([label, v]) => (
                  <span key={label}>
                    <b>{v ?? 0}</b>
                    <small>{label}</small>
                  </span>
                ))}
              </div>
              <div className="directoryPlayerFooter">
                <div>
                  <small>Cachê por partida</small>
                  <strong>{fee(p.fee_cents)}</strong>
                </div>
                <span
                  className={
                    "directoryStatus " + (available ? "available" : "")
                  }
                >
                  {available
                    ? "Disponível"
                    : p.availability === "Indisponível"
                      ? "Indisponível"
                      : "Com time"}
                </span>
                <a className="btn dark" href={href(p) + "?aba=ficha"}>
                  Ver ficha <ArrowRight size={14} />
                </a>
              </div>
            </article>
          ))}
        {!rows.length && (
          <div className="directoryEmpty">
            <Goal size={32} />
            <h3>
              {locationInvalid
                ? "Informe uma cidade de referência"
                : "Nenhum jogador encontrado"}
            </h3>
            <p>
              {locationInvalid
                ? "Escolha cidade, UF e raio para encontrar atletas próximos."
                : "Experimente ampliar o raio ou remover alguns filtros."}
            </p>
            <button className="btn" onClick={clear}>
              Limpar filtros
            </button>
          </div>
        )}
        {rows.length > limit && (
          <button
            className="btn"
            onClick={() => setLimit((n) => n + PAGE_SIZE)}
          >
            Ver mais ({rows.length - limit})
          </button>
        )}
      </section>
      <small>
        J$ é a pontuação esportiva de perfis Pro e ADM, não um valor em reais.
        Cachê é o valor por jogo informado pelo atleta.
      </small>
    </>
  );
}
