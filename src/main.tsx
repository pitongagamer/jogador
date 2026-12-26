import CareerHistory from "./CareerHistory";
import { StoryComposer, StoriesBar } from "./Stories";
import InstagramShare from "./InstagramShare";
import { MentionEditor, MentionText } from "./Mentions";
import PushSettings, { signOutWithPush } from "./PushSettings";
import { AuthScreen } from "./AuthScreen";
import { safeReturnPath } from "./authPolicy.mjs";
import {
  normalize,
  resolveCity,
  cityIndex,
  cityKey,
  distanceKm,
} from "./playerDirectory.mjs";
import { Photo, type Crop } from "./Photo";
import React, {
  useState as state,
  useEffect as effect,
  createContext,
  useContext,
  lazy,
  Suspense,
} from "react";
import { createRoot } from "react-dom/client";
import {
  Home,
  Users,
  Plus,
  MessagesSquare,
  Shield,
  CalendarDays,
  Bell,
  ArrowUpRight,
  LogOut,
  LockKeyhole,
  History,
  Search,
  ArrowRight,
  Bookmark,
  Heart,
  Send,
  MessageCircle,
  Share2,
  MapPin,
  ImagePlus,
  Goal,
  Trophy,
  UserRound,
  ChevronRight,
  CheckCheck,
  Check,
  Compass,
  Camera,
  Settings,
  Flag,
  Grid3X3,
  ClipboardList,
  Clapperboard,
  VolumeX,
  Volume2,
  ChevronUp,
  ChevronDown,
  Play,
  Menu,
  X,
} from "lucide-react";
import {
  db,
  go,
  read,
  rpc,
  form,
  pic,
  upload,
  validateMedia,
  loadAll,
  sports,
  positions,
  states,
  date,
  href,
  type Row,
} from "./core";
import "./style.css";
const PlayersDirectory = lazy(() => import("./PlayersDirectory"));
const MarketChart = lazy(() => import("./MarketChart"));
const C = createContext<Row>({});
const ctx = () => useContext(C);
const find = (list: Row[], id: string) => list?.find((x) => x.id === id);
const options = (xs: string[]) => xs.map((x) => <option key={x}>{x}</option>);
const feeLabel = (x: number | null | undefined) =>
  x == null
    ? "Valor a combinar"
    : x === 0
      ? "Joga gratuitamente"
      : (x / 100).toLocaleString("pt-BR", {
          style: "currency",
          currency: "BRL",
        }) + " por jogo";
const money = (x: number) => "J$ " + Number(x).toLocaleString("pt-BR");
const marketUnlocked = (p: Row | undefined) =>
  p?.market_unlocked === true && p.worth != null;
function MarketLock({
  own = false,
  compact = false,
}: {
  own?: boolean;
  compact?: boolean;
}) {
  return (
    <div className={"marketLock " + (compact ? "compact" : "")}>
      <span className="marketLockIcon">
        <LockKeyhole size={compact ? 16 : 24} />
      </span>
      <div>
        <small>Valor de mercado • PRO</small>
        <b>Valor bloqueado</b>
        {!compact && (
          <p>
            Desbloqueie seu valor J$, gráfico de evolução e destaque na busca de
            atletas.
          </p>
        )}
        {own && (
          <a href="/pro" className={compact ? "" : "btn green"}>
            Desbloquear com Pro <ArrowUpRight size={15} />
          </a>
        )}
      </div>
    </div>
  );
}
const when = (s: string) => new Date(s).toLocaleDateString("pt-BR");
const navigate = (e: any) => {
  const a = e.target.closest("a");
  if (a && a.origin === location.origin && !e.ctrlKey && !e.metaKey) {
    e.preventDefault();
    go(a.pathname + a.search);
  }
};
function useRows(key: string, fn: () => Promise<any>, scope = key) {
  const [result, setResult] = state<{
    scope: string;
    value: any;
    error: boolean;
    loading: boolean;
  }>({ scope, value: null, error: false, loading: true });
  const [attempt, setAttempt] = state(0);
  effect(() => {
    let active = true;
    setResult((previous) => ({
      scope,
      value: previous.scope === scope ? previous.value : null,
      error: false,
      loading: true,
    }));
    Promise.resolve()
      .then(fn)
      .then((value) => {
        if (active) setResult({ scope, value, error: false, loading: false });
      })
      .catch(() => {
        if (active)
          setResult({ scope, value: null, error: true, loading: false });
      });
    return () => {
      active = false;
    };
  }, [key, scope, attempt]);
  return {
    ...(result.scope === scope
      ? result
      : { value: null, error: false, loading: true }),
    retry: () => setAttempt((v) => v + 1),
  };
}
class ChunkBoundary extends React.Component<
  { children: React.ReactNode },
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? (
      <ReadFailure
        title="Não foi possível carregar este recurso"
        retry={() => location.reload()}
      />
    ) : (
      this.props.children
    );
  }
}
function App() {
  const [session, setSession] = state<any>(undefined),
    [url, setUrl] = state(location.pathname + location.search),
    [storedData, setData] = state<Row>({}),
    [revision, rev] = state(0),
    [globalRevision, globalRev] = state(0),
    [msg, tell] = state(""),
    [busy, setBusy] = state(false),
    [fault, fail] = state(false),
    [publisher, setPublisher] = state(""),
    [mobileMenu, openMobileMenu] = state(false);
  const actionLock = React.useRef(false);
  effect(() => {
    openMobileMenu(false);
  }, [url]);
  effect(() => {
    if (!mobileMenu) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") openMobileMenu(false);
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, [mobileMenu]);
  const uid = session?.user.id || "",
    refresh = () => {
      rev((x) => x + 1);
      globalRev((x) => x + 1);
    };
  const data = storedData.uid === uid ? storedData : {};
  const path = url.split("?")[0],
    [, page, sub] = path.split("/");
  const guest =
    [
      "",
      "explorar",
      "jogadores",
      "atleta",
      "times",
      "post",
      "entrar",
      "cadastro",
      "desafios",
    ].includes(page) && path !== "/times/novo";
  const authOnly = !uid && (!guest || ["entrar", "cadastro"].includes(page));
  function report(e: any) {
    tell(
      e.code === "23505"
        ? "Registro já existente. Confira o nome, o convite ou seu vínculo com outro time."
        : e.message === "Invalid login credentials"
          ? "E-mail ou senha incorretos."
          : e.message === "Failed to fetch"
            ? "Falha de conexão. Tente novamente."
            : e.message || "Não foi possível concluir.",
    );
  }
  effect(() => {
    if (msg) {
      const t = setTimeout(() => tell(""), 6000);
      return () => clearTimeout(t);
    }
  }, [msg]);
  effect(() => {
    const on = () => setUrl(location.pathname + location.search);
    addEventListener("popstate", on);
    db.auth
      .getSession()
      .then(({ data, error }) => {
        if (error) report(error);
        setSession(data.session);
      })
      .catch((e) => {
        report(e);
        setSession(null);
      });
    const { data } = db.auth.onAuthStateChange((ev, s) => {
      setSession(s);
      if (ev === "SIGNED_OUT") {
        setData({});
        go("/");
      }
      if (ev === "PASSWORD_RECOVERY") go("/senha");
    });
    return () => {
      removeEventListener("popstate", on);
      data.subscription.unsubscribe();
    };
  }, []);
  effect(() => {
    if (session === undefined || authOnly) return;
    let active = true;
    fail(false);
    loadAll(uid)
      .then((d) => {
        if (active) setData({ ...d, uid });
      })
      .catch((e) => {
        if (active) {
          fail(true);
          report(e);
        }
      });
    return () => {
      active = false;
    };
  }, [uid, globalRevision, session === undefined, authOnly]);
  effect(() => {
    if (!uid) return;
    let ch = db.channel("alerts" + uid);
    for (let table of [
      "notifications",
      "conversations",
      "team_challenges",
      "matches",
    ])
      ch = ch.on(
        "postgres_changes",
        { event: "*", schema: "public", table },
        refresh,
      );
    ch.subscribe();
    return () => {
      db.removeChannel(ch);
    };
  }, [uid]);
  async function run(fn: () => Promise<any>, reloadGlobals = true) {
    if (actionLock.current) return;
    actionLock.current = true;
    setBusy(true);
    tell("");
    try {
      await fn();
      if (reloadGlobals) refresh();
      else rev((x) => x + 1);
    } catch (e) {
      report(e);
    } finally {
      actionLock.current = false;
      setBusy(false);
    }
  }
  const player = (id: string) => find(data.athletes, id),
    team = (id: string) => find(data.teams, id),
    me = player(uid);
  const members = (id: string) =>
    data.team_members?.filter((x: Row) => x.team === id && !x.left_at) || [];
  const current = (id: string) =>
    data.team_members?.find((x: Row) => x.player === id && !x.left_at);
  const mine = current(uid)?.team,
    cap = (id: string) =>
      !!uid &&
      !!id &&
      (team(id)?.owner_id === uid ||
        members(id).some((x: Row) => x.player === uid && x.role === "Capitão"));
  const teamProfile = publisher && cap(publisher) ? team(publisher) : undefined;
  const activeProfile = teamProfile || me;
  effect(() => {
    setPublisher("");
  }, [uid]);
  const switchProfile = (id: string) => {
    setPublisher(id);
    if (id) go("/times/" + team(id)?.slug);
    else if (me) go(href(me));
  };
  const versus = (h: Row) => team(h.home)?.name + " × " + team(h.away)?.name;
  const requireUser = () => {
    if (!me) go("/entrar?voltar=" + encodeURIComponent(safeReturnPath(url)));
    return !!me;
  };
  const value = {
    ...data,
    me,
    mine,
    uid,
    members,
    current,
    cap,
    versus,
    team,
    player,
    page,
    sub,
    url,
    refresh,
    run,
    report,
    busy,
    tell,
    msg,
    revision,
    requireUser,
    teamProfile,
    activeProfile,
    switchProfile,
  };
  const links = [
    ["", "Início", Home],
    ["explorar", "Explorar", Compass],
    ["jogadores", "Jogadores", Users],
    ["times", "Times", Shield],
    ["desafios", "Jogos", CalendarDays],
    ["mensagens", "Mensagens", MessagesSquare],
    ["propostas", "Propostas", Trophy],
    ["salvos", "Salvos", Bookmark],
  ];
  const ready = data.uid === uid && session !== undefined;
  const content =
    session !== undefined && authOnly ? (
      <Auth />
    ) : session !== undefined && page === "senha" ? (
      <Auth />
    ) : !ready ? (
      fault ? (
        <ReadFailure
          title="Não foi possível carregar o Jogador"
          retry={refresh}
        />
      ) : (
        <Loading />
      )
    ) : (uid && !me) || (uid && page === "editar") ? (
      <Onboarding />
    ) : page === "pro" ? (
      <Pro />
    ) : page === "painel" ? (
      <ClubMenu />
    ) : page === "atleta" ? (
      <Player key={url} />
    ) : page === "jogadores" ? (
      <Suspense fallback={<Loading />}>
        <PlayersDirectory
          athletes={data.athletes || []}
          teams={data.teams || []}
          memberships={data.team_members || []}
          me={me}
        />
      </Suspense>
    ) : page === "explorar" ? (
      <Explore />
    ) : page === "postar" ? (
      <PostForm />
    ) : page === "times" ? (
      sub === "novo" ? (
        <TeamForm />
      ) : sub ? (
        <Team />
      ) : (
        <Explore clubs />
      )
    ) : page === "desafios" ? (
      <Games />
    ) : page === "mensagens" ? (
      <Inbox />
    ) : page === "propostas" ? (
      <Offers />
    ) : page === "avisos" ? (
      <Notices />
    ) : (
      <Feed />
    );
  return (
    <C.Provider value={value}>
      <div onClick={navigate}>
        <header>
          <div>
            <a className="brand" href="/">
              <img src="/icon.svg" />
              jogador<span>.</span>
            </a>
            <div className="row">
              <a
                href="/explorar"
                className="round headerSearch"
                aria-label="Buscar"
              >
                <Search />
              </a>
              {me ? (
                <>
                  <a href="/avisos" className="round" aria-label="Avisos">
                    <Bell />
                    {data.notifications?.some((x: Row) => !x.seen) && <i />}
                  </a>
                  <a
                    href={teamProfile ? "/times/" + teamProfile.slug : href(me)}
                    aria-label="Perfil ativo"
                  >
                    <Avatar p={activeProfile} />
                  </a>
                  {data.teams?.some((t: Row) => cap(t.id)) && (
                    <select
                      className="profileSwitcher desktopProfileSwitcher"
                      aria-label="Alternar perfil"
                      value={teamProfile?.id || ""}
                      onChange={(e) => switchProfile(e.target.value)}
                    >
                      <option value="">Meu perfil</option>
                      {data.teams
                        .filter((t: Row) => cap(t.id))
                        .map((t: Row) => (
                          <option key={t.id} value={t.id}>
                            {t.name}
                          </option>
                        ))}
                    </select>
                  )}
                  <button
                    type="button"
                    className="mobileMenuButton round"
                    aria-expanded={mobileMenu}
                    aria-controls="mobileShortcutMenu"
                    aria-label={mobileMenu ? "Fechar menu" : "Abrir menu"}
                    onClick={() => openMobileMenu((v) => !v)}
                  >
                    {mobileMenu ? <X /> : <Menu />}
                  </button>
                </>
              ) : uid ? (
                <div className="row">
                  <small className="signedInPending">Seu perfil</small>
                  <button
                    type="button"
                    onClick={() => run(() => signOutWithPush())}
                  >
                    Sair
                  </button>
                </div>
              ) : (
                <>
                  <a
                    href={
                      page && !["entrar", "cadastro"].includes(page)
                        ? "/entrar?voltar=" +
                          encodeURIComponent(safeReturnPath(url))
                        : "/entrar"
                    }
                  >
                    Entrar
                  </a>
                  <a href="/cadastro" className="btn green">
                    Criar conta <ArrowUpRight size={16} />
                  </a>
                </>
              )}
            </div>
          </div>
        </header>
        {me && mobileMenu && (
          <>
            <button
              className="mobileMenuScrim"
              aria-label="Fechar menu de atalhos"
              onClick={() => openMobileMenu(false)}
            />
            <div
              id="mobileShortcutMenu"
              className="mobileShortcutMenu"
              role="navigation"
              aria-label="Atalhos da conta"
            >
              <div className="spread">
                <Person p={activeProfile} />
                <small>
                  {teamProfile ? "Perfil do time" : "Perfil pessoal"}
                </small>
              </div>
              {data.teams?.some((t: Row) => cap(t.id)) && (
                <label>
                  Alternar perfil
                  <select
                    aria-label="Alternar perfil no celular"
                    value={teamProfile?.id || ""}
                    onChange={(e) => {
                      switchProfile(e.target.value);
                      openMobileMenu(false);
                    }}
                  >
                    <option value="">Meu perfil pessoal</option>
                    {data.teams
                      .filter((t: Row) => cap(t.id))
                      .map((t: Row) => (
                        <option key={t.id} value={t.id}>
                          {t.name} · time
                        </option>
                      ))}
                  </select>
                </label>
              )}
              <a href={href(me)}>
                <UserRound /> Meu perfil pessoal
              </a>
              <a href={teamProfile ? "/painel/" + teamProfile.slug : "/painel"}>
                <Shield />{" "}
                {teamProfile
                  ? "Painel do time"
                  : data.plan === "ADM"
                    ? "Painel ADM"
                    : mine
                      ? "Painel do time"
                      : "Jogador Pro"}
              </a>
              <a href="/propostas">
                <Trophy /> Propostas{" "}
                {(data.invitations || []).filter((x: Row) => x.player === uid)
                  .length > 0 && (
                  <span className="mobileMenuBadge">
                    {
                      data.invitations.filter((x: Row) => x.player === uid)
                        .length
                    }
                  </span>
                )}
              </a>
              <a href="/salvos">
                <Bookmark /> Publicações salvas
              </a>
              <a href="/desafios">
                <CalendarDays /> Agenda de jogos
              </a>
              <a href="/explorar">
                <Compass /> Explorar rede
              </a>
              <button
                type="button"
                onClick={() => {
                  openMobileMenu(false);
                  run(() => signOutWithPush());
                }}
              >
                <LogOut /> Sair
              </button>
            </div>
          </>
        )}
        <div className="layout">
          <nav>
            {me && (
              <a href="/painel">
                <Trophy />
                {data.plan === "ADM"
                  ? "Painel ADM"
                  : mine
                    ? "Meu time"
                    : "Jogador Pro"}
              </a>
            )}
            {links.map(([slug, label, Icon]: any) => (
              <a
                key={slug}
                href={"/" + slug}
                className={page === slug ? "active" : ""}
              >
                <Icon />
                {label}
              </a>
            ))}
            <a href="/postar" className="btn dark">
              <Plus /> Publicar
            </a>
            {me && (
              <>
                <a href={href(me)}>
                  <UserRound />
                  Meu perfil
                </a>
                {teamProfile && (
                  <a href={"/painel/" + teamProfile.slug}>
                    <Shield /> Gestão do time
                  </a>
                )}
                <button onClick={() => run(() => signOutWithPush())}>
                  <LogOut /> Sair
                </button>
              </>
            )}
          </nav>
          <main key={url}>
            {ready && fault && (
              <ReadFailure
                title="Não foi possível atualizar os dados. Exibindo a última versão."
                retry={refresh}
              />
            )}{" "}
            {content}
          </main>
          <aside>
            {me ? (
              <section>
                <Person p={activeProfile} />
                {teamProfile ? (
                  <a href={"/painel/" + teamProfile.slug}>Gerenciar time ↗</a>
                ) : (
                  <>
                    <AthleteInfo p={me} compact />
                    {marketUnlocked(me) ? (
                      <h2>{money(me.worth)}</h2>
                    ) : (
                      <MarketLock own compact />
                    )}
                    <a href={href(me)}>Ver ficha completa ↗</a>
                    <a
                      className="careerShortcut"
                      href={href(me) + "?aba=historico"}
                    >
                      <History size={16} /> Histórico jogador
                    </a>
                  </>
                )}
              </section>
            ) : (
              <section className="join">
                <div className="tile">
                  <Trophy />
                </div>
                <h2>Seu perfil de atleta</h2>
                <p>
                  Registre seus jogos, mostre seus lances e desbloqueie o valor
                  de mercado com o Pro.
                </p>
                <a className="btn green" href="/cadastro">
                  Criar meu perfil <ArrowRight />
                </a>
              </section>
            )}
            <section>
              <h3>Fora das quatro linhas</h3>
              <a className="item" href="/times">
                <Shield />
                Encontrar times
                <ChevronRight />
              </a>
              <a className="item" href="/desafios">
                <CalendarDays />
                Agenda de jogos
                <ChevronRight />
              </a>
            </section>
            <small>© Jogador · Rede de futebol</small>
          </aside>
        </div>
        <footer>
          {[
            links[0],
            links[2],
            ["postar", "Publicar", Plus],
            links[3],
            links[5],
          ].map(([slug, label, I]: any) => (
            <a
              key={slug}
              className={page === slug ? "active" : ""}
              href={"/" + slug}
            >
              <I />
              {label}
            </a>
          ))}
        </footer>
        {busy && <div className="progress" />}
        {msg && (
          <button className="toast" role="status" onClick={() => tell("")}>
            {msg} ×
          </button>
        )}
      </div>
    </C.Provider>
  );
}
function Loading() {
  return <p role="status">Carregando…</p>;
}
function ReadFailure({
  title = "Não foi possível carregar os dados",
  retry,
}: {
  title?: string;
  retry: () => void;
}) {
  return (
    <div className="readFailure" role="alert">
      <b>{title}</b>
      <small>Confira sua conexão e tente novamente.</small>
      <button type="button" className="btn" onClick={retry}>
        Tentar novamente
      </button>
    </div>
  );
}
function Empty({ title, children }: any) {
  return (
    <section className="empty">
      <Goal />
      <h3>{title}</h3>
      {children}
    </section>
  );
}
function Avatar({ p }: any) {
  const path = p?.photo || p?.badge;
  const [failed, setFailed] = state("");
  if (!p) return null;
  return path && failed !== path ? (
    <img
      className="avatar"
      src={pic(path)}
      alt={p.name}
      loading="lazy"
      decoding="async"
      onError={() => setFailed(path)}
    />
  ) : (
    <span className="avatar avatarFallback" role="img" aria-label={p.name}>
      <UserRound size={20} />
    </span>
  );
}
function Person({ p }: any) {
  return !p ? null : (
    <a className="row" href={p.slug ? "/times/" + p.slug : href(p)}>
      <Avatar p={p} />
      <div>
        <strong>{p.name}</strong>
        <small>
          {p.slug ? p.city + " · " + p.sport : "@" + p.username + " · " + p.pos}
        </small>
      </div>
    </a>
  );
}
function Field({
  label,
  name,
  items,
  type = "text",
  v,
  optional,
  ...rest
}: any) {
  return (
    <label>
      {label}
      {items ? (
        <select name={name} defaultValue={v} required={!optional}>
          {optional && <option value="">Nenhum</option>}
          {items.map((i: any) => (
            <option key={i.id || i} value={i.id || i}>
              {i.name || i}
            </option>
          ))}
        </select>
      ) : (
        <input
          name={name}
          type={type}
          required={!optional}
          defaultValue={v}
          {...rest}
        />
      )}
    </label>
  );
}
function Submit({ children }: any) {
  return (
    <button disabled={ctx().busy} className="btn dark">
      {children}
      <ArrowRight />
    </button>
  );
}
function Auth() {
  const { page, tell, uid, url } = ctx();
  const direct = ["entrar", "cadastro"].includes(page);
  const destination = direct
    ? new URLSearchParams(url.split("?")[1] || "").get("voltar")
    : url;
  return (
    <AuthScreen
      key={page + ":" + String(!!uid)}
      page={page}
      tell={tell}
      returnTo={safeReturnPath(destination)}
      resetAllowed={!!uid}
    />
  );
}
const imageTypes = "image/png,image/jpeg,image/webp";
function LocationFields({ p }: any) {
  const datalistId = React.useId();
  const [city, setCity] = state(p.city || ""),
    [uf, setUf] = state(p.uf || "SP"),
    [cities, setCities] = state<[string, string, number, number][]>([]);
  effect(() => {
    const controller = new AbortController();
    fetch("/data/municipios.json", { signal: controller.signal })
      .then((r) => {
        if (!r.ok) throw Error("Municípios");
        return r.json();
      })
      .then((rows) => setCities(rows))
      .catch(() => {});
    return () => controller.abort();
  }, []);
  const canonical = resolveCity(cities, city, uf);
  const matches = cities
    .filter((c) => c[1] === uf && normalize(c[0]).includes(normalize(city)))
    .slice(0, 90);
  return (
    <div className="locationFields">
      <div className="grid">
        <label>
          UF
          <select
            name="uf"
            aria-label="UF"
            value={uf}
            onChange={(e) => setUf(e.target.value)}
            required
          >
            {options(states)}
          </select>
        </label>
        <label>
          Cidade
          <input
            name="city"
            aria-label="Cidade"
            list={datalistId}
            value={city}
            onChange={(e) => setCity(e.target.value)}
            onBlur={() => {
              if (canonical) setCity(canonical[0]);
            }}
            required
            maxLength={100}
            placeholder="Ex.: Tatuí"
          />
          <datalist id={datalistId}>
            {matches.map((c) => (
              <option key={c[0] + c[1]} value={c[0]} />
            ))}
          </datalist>
        </label>
      </div>
      <small>
        {city.trim() && cities.length && !canonical
          ? "Confira o nome do município e a UF para aparecer na busca por distância."
          : "Informe apenas município e UF, sem endereço ou localização exata."}
      </small>
    </div>
  );
}
function Onboarding() {
  const { uid, run, me = {} } = ctx();
  const output = React.useRef<Crop>(async () => undefined);
  const [feeMode, setFeeMode] = state(
    me.fee_cents == null ? "negotiable" : me.fee_cents === 0 ? "free" : "paid",
  );
  const [preferred, prefer] = state(
    positions.includes(me.pos) ? me.pos : positions[0],
  );
  const [extra, selectExtra] = state<string[]>(
    (me.secondary || []).filter((x: string) => positions.includes(x)),
  );
  return (
    <section>
      <h1>{me.id ? "Editar ficha de atleta" : "Complete seu perfil"}</h1>
      <p>
        {me.id
          ? "Atualize seus dados para os times encontrarem você."
          : "Compartilhe sua ficha esportiva, encontre times e publique seus lances."}
      </p>
      <small>
        Seu nome esportivo, cidade/UF, idade, foto e estatísticas ficam
        públicos. Seu endereço e e-mail não aparecem na ficha.
      </small>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          let f = form(e),
            sec = new FormData(e.currentTarget).getAll("secondary");
          run(async () => {
            const { profile } = await import("./profileValidation");
            const result = profile.safeParse(f);
            if (!result.success) throw Error(result.error.issues[0].message);
            const fee =
              feeMode === "free"
                ? 0
                : feeMode === "paid"
                  ? Math.round(Number(f.fee) * 100)
                  : null;
            if (
              feeMode === "paid" &&
              (fee === null ||
                !Number.isInteger(fee) ||
                fee < 1 ||
                fee > 99999999)
            )
              throw Error("Informe um valor válido por partida.");
            const cropped = await output.current();
            const photo = cropped ? await upload(cropped, uid) : me.photo;
            await read(
              db.from("profiles").upsert({
                ...result.data,
                id: uid,
                photo,
                secondary: sec.filter((x) => x !== f.pos),
                fee_cents: fee,
              }),
            );
            go("/atleta/" + f.username);
          });
        }}
      >
        <h2 className="onboardingStep">
          <span>1</span> Identidade e localização
        </h2>
        <Photo path={me.photo} output={output} />
        <Field label="Nome" name="name" v={me.name} />
        <Field
          name="username"
          label="@username · minúsculas, números e _"
          pattern="[a-z0-9_]{3,30}"
          v={me.username}
        />
        <LocationFields p={me} />
        <div className="grid">
          <Field
            name="age"
            label="Idade"
            type="number"
            min={13}
            max={100}
            v={me.age}
          />
          <Field
            name="height"
            label="Altura (cm)"
            type="number"
            min={80}
            max={250}
            v={me.height}
          />
        </div>
        <h2 className="onboardingStep">
          <span>2</span> Sua ficha esportiva
        </h2>
        <Field
          label="Modalidade principal"
          items={sports}
          name="sport"
          v={me.sport}
        />
        <label>
          Posição preferencial
          <select
            name="pos"
            value={preferred}
            onChange={(e) => {
              const v = e.target.value;
              selectExtra((prev) =>
                prev.includes(v)
                  ? [...prev.filter((x) => x !== v), preferred]
                  : prev,
              );
              prefer(v);
            }}
          >
            {options(positions)}
          </select>
        </label>
        <div>
          <b>Também jogo como</b>
          <small>Marque quantas posições quiser.</small>
          <div className="chips">
            {positions
              .filter((x) => x !== preferred)
              .map((x) => (
                <label key={x}>
                  <input
                    type="checkbox"
                    name="secondary"
                    value={x}
                    checked={extra.includes(x)}
                    onChange={(e) =>
                      selectExtra(
                        e.target.checked
                          ? [...extra, x]
                          : extra.filter((a) => a !== x),
                      )
                    }
                  />
                  {x}
                </label>
              ))}
          </div>
        </div>
        <details open>
          <summary>Mapa de posições</summary>
          <div className="miniPitch">
            <PitchMap p={{ pos: preferred, secondary: extra }} />
          </div>
        </details>
        <Field
          label="Pé dominante"
          name="dominant"
          items={["Direito", "Esquerdo", "Ambidestro"]}
          v={me.dominant}
        />
        <h2 className="onboardingStep">
          <span>3</span> Disponibilidade e cachê
        </h2>
        <Field
          label="Disponibilidade"
          name="availability"
          items={["Disponível", "Buscando time", "Indisponível"]}
          v={me.availability}
        />
        <label>
          Cachê por partida
          <select value={feeMode} onChange={(e) => setFeeMode(e.target.value)}>
            <option value="negotiable">Valor a combinar</option>
            <option value="free">Jogo gratuitamente</option>
            <option value="paid">Jogo mediante pagamento</option>
          </select>
        </label>
        {feeMode === "paid" && (
          <Field
            name="fee"
            label="Valor por partida (R$)"
            type="number"
            min={0.01}
            max={999999.99}
            step={0.01}
            v={me.fee_cents ? me.fee_cents / 100 : undefined}
          />
        )}
        <small>
          O cachê é opcional e pode ser alterado depois. Ele não é cobrado
          automaticamente pelo Jogador.
        </small>
        <Submit>{me.id ? "Salvar perfil" : "Concluir cadastro"}</Submit>
      </form>
      <button onClick={() => signOutWithPush()}>Sair</button>
    </section>
  );
}
function Hero() {
  return (
    <div className="hero">
      <div>
        <b>● &nbsp; REDE DE FUTEBOL</b>
        <h1>
          Seu jogo.
          <br />
          <em>Sua história.</em>
        </h1>
        <a href="/cadastro" className="btn green">
          Entrar em campo <ArrowUpRight />
        </a>
      </div>
      <svg viewBox="0 0 320 310" aria-hidden="true">
        <defs>
          <radialGradient id="ball" cx=".33" cy=".26" r=".73">
            <stop stopColor="#fffff6" />
            <stop offset=".55" stopColor="#ecefdc" />
            <stop offset="1" stopColor="#8b9d80" />
          </radialGradient>
          <clipPath id="clip">
            <circle cx="173" cy="151" r="98" />
          </clipPath>
        </defs>
        <g transform="rotate(-27 160 155)">
          {Array.from({ length: 25 }, (_, i) => (
            <path
              key={i}
              d={"M-55 " + (54 + i * 9) + "H420"}
              stroke="#b5fa42"
              strokeWidth={i % 7 === 0 ? 5 : 1}
              opacity={i % 7 === 0 ? 0.7 : 0.25}
            />
          ))}
          <path d="M-10 110H400V199H0L75 148Z" fill="#b6fa40" />
        </g>
        <circle
          cx="173"
          cy="151"
          r="112"
          fill="none"
          stroke="white"
          strokeDasharray="1 5"
        />
        <g clipPath="url(#clip)" transform="rotate(12 173 151)">
          <circle cx="173" cy="151" r="98" fill="url(#ball)" />
          <g stroke="#13201d" strokeWidth="2" fill="none">
            <path d="M149 124L136 83L181 62L217 95L207 132L177 163L135 160L105 135L117 91L136 83 M217 95L246 103L259 148L230 171L207 132 M230 171L220 217L175 225L148 196L164 157 M148 196L107 196L88 162L105 135 M175 225L169 249M181 62L190 46M107 196L98 221M259 148L277 156" />
          </g>
          <path
            fill="#14201e"
            d="M143 120L182 111L207 135L172 170L135 160Z M135 84L106 88L114 57L160 47L182 62Z M216 95L211 62L252 79L266 115Z M230 171L260 147L278 170L253 208L224 200Z M149 196L176 225L165 253L122 240L111 195Z M70 108L106 133L88 166L66 162Z"
          />
        </g>
      </svg>
    </div>
  );
}
function NearbyClips() {
  const c = ctx(),
    profile = c.activeProfile || c.me;
  const [open, show] = state(false);
  if (!profile?.city || !profile.uf) return null;
  return (
    <>
      <button className="nearClips row" onClick={() => show(true)}>
        <Clapperboard /> Vídeos de atletas até 50 km de {profile.city}
      </button>
      {open && <Clips close={() => show(false)} nearby={profile} />}
    </>
  );
}
function Explore({ clubs = false }) {
  const { athletes, teams, plan, mine, current } = ctx(),
    [q, set] = state(""),
    [isTeam, choose] = state(clubs),
    [available, setAvailable] = state(false),
    [feeFilter, setFeeFilter] = state("");
  const list = (isTeam ? teams : athletes).filter(
    (x: Row) =>
      [x.name, x.username, x.sport, x.city, x.pos, ...(x.secondary || [])]
        .join(" ")
        .toLowerCase()
        .includes(q.toLowerCase()) &&
      (isTeam ||
        ((!available ||
          (!current(x.id) && x.availability !== "Indisponível")) &&
          (!feeFilter ||
            (feeFilter === "free"
              ? x.fee_cents === 0
              : feeFilter === "paid"
                ? x.fee_cents > 0
                : x.fee_cents == null)))),
  );
  return (
    <>
      <div className="spread">
        <h1>{clubs ? "Times" : "Explorar"}</h1>
        <a href="/painel" className="btn dark">
          {plan === "ADM" ? "Painel ADM" : mine ? "Meu time" : "+ Criar time"}
        </a>
      </div>
      {!clubs && <NearbyClips />}
      <input
        placeholder="Buscar por nome, cidade ou posição"
        value={q}
        onChange={(e) => set(e.target.value)}
      />
      <div className="tabs">
        <button className={!isTeam ? "on" : ""} onClick={() => choose(false)}>
          Atletas
        </button>
        <button className={isTeam ? "on" : ""} onClick={() => choose(true)}>
          Times
        </button>
        <a href="/jogadores">Jogadores</a>
        <a href="/desafios">Jogos</a>
      </div>
      {!isTeam && (
        <div className="row marketFilters">
          <label>
            <input
              type="checkbox"
              checked={available}
              onChange={(e) => setAvailable(e.target.checked)}
            />{" "}
            Apenas disponíveis
          </label>
          <select
            aria-label="Filtrar cachê"
            value={feeFilter}
            onChange={(e) => setFeeFilter(e.target.value)}
          >
            <option value="">Todos os valores</option>
            <option value="free">Gratuitos</option>
            <option value="paid">Com cachê</option>
            <option value="negotiable">A combinar</option>
          </select>
        </div>
      )}
      {list.length ? (
        <section>
          {list.map((p: Row) => (
            <div className="spread line" key={p.id}>
              <Person p={p} />
              {!isTeam && (
                <div>
                  <small>{feeLabel(p.fee_cents)}</small>
                  <FollowButton p={p} />
                </div>
              )}
            </div>
          ))}
        </section>
      ) : (
        <Empty
          title={
            q
              ? "Nenhum resultado"
              : isTeam
                ? "Ainda não há times"
                : "Ainda não há atletas"
          }
        >
          <a href={isTeam ? "/times/novo" : "/cadastro"}>
            {isTeam ? "Cadastrar time" : "Criar perfil"}
          </a>
        </Empty>
      )}
    </>
  );
}
function toggle(table: string, col: string, id: string, c: Row, on: boolean) {
  if (c.requireUser())
    c.run(
      () =>
        read(
          on
            ? db.from(table).delete().eq("actor", c.uid).eq(col, id)
            : db.from(table).insert({ actor: c.uid, [col]: id }),
        ),
      !["post_likes", "team_follows"].includes(table),
    );
}
function FollowButton({ p }: any) {
  const c = ctx(),
    on = c.follows?.some((x: Row) => x.target === p.id);
  return p.id === c.uid ? null : (
    <button
      className={"btn " + (on ? "" : "green")}
      onClick={() => toggle("follows", "target", p.id, c, on)}
    >
      {on ? "Seguindo" : "+ Seguir"}
    </button>
  );
}
function Media({ p, mini = false }: any) {
  const ref = React.useRef<HTMLVideoElement>(null);
  effect(() => {
    if (!ref.current || mini) return;
    let el = ref.current;
    const obs = new IntersectionObserver(
      ([x]) => {
        if (
          !document.querySelector(".clips[open]") &&
          x.isIntersecting &&
          x.intersectionRatio >= 0.55
        )
          el.play().catch(() => {});
        else el.pause();
      },
      { threshold: [0, 0.55] },
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, [p.media]);
  return p.video ? (
    <video
      src={pic(p.media)}
      ref={ref}
      muted
      loop
      playsInline
      controls={!mini}
      preload="metadata"
    />
  ) : (
    <img
      loading="lazy"
      alt={p.caption || "Foto da publicação"}
      src={pic(p.media)}
    />
  );
}
const filters: Record<string, string> = {
  Original: "none",
  Vibrante: "saturate(1.5) contrast(1.08)",
  Cinema: "contrast(1.2) sepia(.2)",
  "P&B": "grayscale(1)",
  Quente: "sepia(.3) saturate(1.2)",
};
function PostForm() {
  const c = ctx(),
    id = c.sub;
  const resource = useRows(id || "new", async () =>
    id
      ? (await read(db.from("posts").select("*").eq("id", id).maybeSingle())) ||
        {}
      : {},
  );
  const existing = resource.value;
  if (id && resource.error)
    return (
      <ReadFailure
        title="Não foi possível carregar a publicação"
        retry={resource.retry}
      />
    );
  if (id && existing === null) return <Loading />;
  if (
    id &&
    (!existing?.id ||
      !(existing.publisher
        ? c.cap(existing.publisher)
        : existing.actor === c.uid))
  )
    return <Empty title="Publicação indisponível para edição" />;
  if (id) return <PostEditor key={id} previous={existing} />;
  const story =
    new URLSearchParams(c.url.split("?")[1] || "").get("tipo") === "story";
  return (
    <>
      <div className="publishKind" role="group" aria-label="Tipo de publicação">
        <button
          type="button"
          aria-pressed={!story}
          onClick={() => go("/postar")}
        >
          Feed
        </button>
        <button
          type="button"
          aria-pressed={story}
          onClick={() => go("/postar?tipo=story")}
        >
          Story
        </button>
      </div>
      {story ? (
        <StoryComposer
          uid={c.uid}
          me={c.me}
          defaultPublisher={c.teamProfile?.id || ""}
          teams={c.teams.filter((t: Row) => c.cap(t.id))}
          onPublished={() => {
            c.tell("Story publicado!");
            go("/");
          }}
          onCancel={() => go("/postar")}
          renderCaption={(value, onChange) => (
            <MentionEditor
              value={value}
              onChange={onChange}
              players={c.athletes || []}
              teams={c.teams || []}
              label="Legenda do Story"
              maxLength={500}
            />
          )}
        />
      ) : (
        <PostEditor key="new" />
      )}
    </>
  );
}
function PostEditor({ previous }: { previous?: Row }) {
  const c = ctx();
  const mediaInput = React.useRef<HTMLInputElement>(null),
    trackInput = React.useRef<HTMLInputElement>(null);
  const [files, setFiles] = state<File[]>([]),
    [urls, setUrls] = state<string[]>([]),
    [author, setAuthor] = state(
      previous ? previous.publisher || "" : c.teamProfile?.id || "",
    ),
    [text, setText] = state(previous?.design?.text || ""),
    [caption, setCaption] = state(previous?.caption || ""),
    filter = previous?.design?.filter || "Original",
    ratio = previous?.design?.ratio || "original",
    [track, setTrack] = state<File>(),
    [trackUrl, setTrackUrl] = state(""),
    [keepTrack, setKeepTrack] = state(!!previous?.soundtrack);
  effect(() => {
    const u = files.map((f) => URL.createObjectURL(f));
    setUrls(u);
    return () => u.forEach(URL.revokeObjectURL);
  }, [files]);
  effect(() => {
    if (!track) {
      setTrackUrl("");
      return;
    }
    const u = URL.createObjectURL(track);
    setTrackUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [track]);
  const games = c.matches.flatMap((m: Row) => {
    const h = find(c.team_challenges, m.challenge);
    return h && [h.home, h.away].includes(c.mine)
      ? [{ id: m.id, name: c.versus(h) + " · " + when(h.starts) }]
      : [];
  });
  const current = previous
    ? [
        { media: previous.media, video: previous.video },
        ...(previous.slides || []),
      ]
    : [];
  const setSelection = (list: FileList | null) => {
    if (!list) return;
    if (list.length > 5) {
      c.tell("Selecione até cinco mídias.");
      return;
    }
    setFiles(Array.from(list));
  };
  return (
    <section>
      <h1>{previous ? "Editar publicação" : "Nova publicação"}</h1>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const d = form(e);
          c.run(async () => {
            if (!previous && !files.length)
              throw Error("Adicione uma foto ou vídeo.");
            if (author && !c.cap(author))
              throw Error("Você não administra este time.");
            // Validate the entire selection before any network uploads.
            if (
              track &&
              (!d.rights ||
                !track.size ||
                track.size > 12 * 1048576 ||
                ![
                  "audio/mpeg",
                  "audio/mp4",
                  "audio/ogg",
                  "audio/wav",
                  "audio/x-wav",
                  "audio/webm",
                  "audio/aac",
                ].includes(track.type))
            )
              throw Error(
                !d.rights
                  ? "Confirme que você tem autorização para usar a faixa."
                  : "Áudio incompatível ou maior que 12 MB.",
              );
            await Promise.all(files.map((f) => validateMedia(f, "", true)));
            const items = files.length
              ? await Promise.all(
                  files.map(async (f) => ({
                    media: await upload(f, c.uid, "", true),
                    video: f.type.startsWith("video"),
                  })),
                )
              : current;
            let soundtrack = keepTrack ? previous?.soundtrack : null;
            if (track) {
              soundtrack =
                c.uid +
                "/" +
                crypto.randomUUID() +
                "." +
                (track.name.split(".").pop() || "audio").replace(
                  /[^a-z0-9]/gi,
                  "",
                );
              await read(db.storage.from("tracks").upload(soundtrack, track));
            }
            const payload = {
              media: items[0].media,
              video: items[0].video,
              slides: items.slice(1),
              caption,
              design: { filter, text, ratio },
              soundtrack,
              team: author || previous?.team || null,
              game: (d.game === undefined ? previous?.game : d.game) || null,
            };
            if (previous)
              await read(
                db
                  .from("posts")
                  .update(payload)
                  .eq("id", previous.id)
                  .select("id")
                  .single(),
              );
            else
              await read(
                db.from("posts").insert({
                  ...payload,
                  actor: c.uid,
                  publisher: author || null,
                }),
              );
            c.tell(previous ? "Publicação atualizada" : "Publicado!");
            go(previous ? "/post/" + previous.id : "/");
          }, false);
        }}
      >
        <label>
          Publicar como
          <select
            value={author}
            disabled={!!previous}
            onChange={(e) => setAuthor(e.target.value)}
          >
            <option value="">{c.me.name} · perfil pessoal</option>
            {c.teams
              .filter((t: Row) => c.cap(t.id))
              .map((t: Row) => (
                <option key={t.id} value={t.id}>
                  {t.name} · time
                </option>
              ))}
          </select>
        </label>
        <label className="uploadBox">
          <ImagePlus />{" "}
          {previous
            ? "Substituir mídias (opcional)"
            : "Adicionar fotos ou vídeos"}
          <small>Até 5 arquivos · vídeos de até 90 s</small>
          <input
            type="file"
            ref={mediaInput}
            multiple
            accept={imageTypes + ",video/mp4,video/webm"}
            onChange={(e) => setSelection(e.target.files)}
          />
        </label>
        <div className="editorPreview">
          {(files.length
            ? files.map((f, i) => ({
                src: urls[i],
                video: f.type.startsWith("video"),
              }))
            : current.map((x: Row) => ({ src: pic(x.media), video: x.video }))
          ).map((x, i) => (
            <div className={"mediaCanvas format-" + ratio} key={i}>
              {x.video ? (
                <video
                  controls
                  src={x.src}
                  style={{ filter: filters[filter] || "none" }}
                />
              ) : (
                <img
                  src={x.src}
                  alt={"Prévia " + (i + 1)}
                  style={{ filter: filters[filter] || "none" }}
                />
              )}
              {text && <span className="mediaOverlay">{text}</span>}
            </div>
          ))}
        </div>
        {files.length > 0 && (
          <>
            <small>
              {files.length}{" "}
              {files.length === 1
                ? "arquivo selecionado"
                : "arquivos selecionados"}
              . Organize a ordem do carrossel.
            </small>
            <div className="mediaOrder">
              {files.map((file, i) => (
                <div className="spread" key={i + "-" + file.name}>
                  <small>
                    {i + 1}. {file.name}
                  </small>
                  <div className="row">
                    <button
                      type="button"
                      className="btn"
                      aria-label={"Mover mídia " + (i + 1) + " para trás"}
                      disabled={i === 0}
                      onClick={() =>
                        setFiles((prev) => {
                          const next = [...prev];
                          [next[i - 1], next[i]] = [next[i], next[i - 1]];
                          return next;
                        })
                      }
                    >
                      ↑
                    </button>
                    <button
                      type="button"
                      className="btn"
                      aria-label={"Mover mídia " + (i + 1) + " para frente"}
                      disabled={i === files.length - 1}
                      onClick={() =>
                        setFiles((prev) => {
                          const next = [...prev];
                          [next[i + 1], next[i]] = [next[i], next[i + 1]];
                          return next;
                        })
                      }
                    >
                      ↓
                    </button>
                    <button
                      type="button"
                      className="btn"
                      aria-label={"Remover mídia " + (i + 1)}
                      onClick={() => {
                        setFiles((prev) => prev.filter((_, j) => j !== i));
                        if (mediaInput.current) mediaInput.current.value = "";
                      }}
                    >
                      ×
                    </button>
                  </div>
                </div>
              ))}
            </div>
            <button
              className="btn"
              type="button"
              onClick={() => {
                setFiles([]);
                if (mediaInput.current) mediaInput.current.value = "";
              }}
            >
              Limpar seleção
            </button>
          </>
        )}
        <label>
          Texto sobre a mídia
          <input
            value={text}
            maxLength={120}
            onChange={(e) => setText(e.target.value)}
            placeholder="Ex.: Golaço no último minuto"
          />
        </label>
        <label>
          Trilha sonora (opcional)
          <input
            type="file"
            ref={trackInput}
            accept="audio/mpeg,audio/mp4,audio/ogg,audio/wav,audio/x-wav,audio/webm,audio/aac"
            onChange={(e) => setTrack(e.target.files?.[0])}
          />
        </label>
        {track && (
          <>
            <label className="row">
              <input type="checkbox" name="rights" required /> Tenho os direitos
              ou autorização para publicar esta faixa.
            </label>
            {trackUrl && <audio controls src={trackUrl} />}
            <button
              type="button"
              onClick={() => {
                setTrack(undefined);
                if (trackInput.current) trackInput.current.value = "";
              }}
            >
              Remover nova trilha
            </button>
          </>
        )}
        {previous?.soundtrack && !track && (
          <label className="row">
            <input
              type="checkbox"
              checked={keepTrack}
              onChange={(e) => setKeepTrack(e.target.checked)}
            />{" "}
            Manter trilha atual
          </label>
        )}
        <MentionEditor
          value={caption}
          onChange={setCaption}
          players={c.athletes || []}
          teams={c.teams || []}
        />
        {games.length > 0 && (
          <Field
            name="game"
            label="Partida"
            items={games}
            v={previous?.game || ""}
            optional
          />
        )}
        <Submit>{previous ? "Salvar alterações" : "Publicar"}</Submit>
      </form>
    </section>
  );
}
function PostMedia({ p, like }: { p: Row; like: () => void }) {
  const start = React.useRef([0, 0]);
  const [index, setIndex] = state(0);
  const items = [{ media: p.media, video: p.video }, ...(p.slides || [])];
  const item = items[Math.min(index, items.length - 1)];
  return (
    <>
      <div
        className={"mediaCanvas format-" + (p.design?.ratio || "original")}
        onDoubleClick={like}
        onTouchStart={(e) => {
          const t = e.touches[0];
          start.current = [t.clientX, t.clientY];
        }}
        onTouchEnd={(e) => {
          const t = e.changedTouches[0],
            dx = start.current[0] - t.clientX,
            dy = start.current[1] - t.clientY;
          if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.5)
            setIndex((i) =>
              Math.max(0, Math.min(items.length - 1, i + Math.sign(dx))),
            );
        }}
      >
        {items.length > 1 && (
          <b className="slideCount">
            {index + 1}/{items.length}
          </b>
        )}
        <div style={{ filter: filters[p.design?.filter] || "none" }}>
          <Media p={{ ...p, ...item }} />
        </div>
        {p.design?.text && (
          <span className="mediaOverlay">{p.design.text}</span>
        )}
      </div>
      {items.length > 1 && (
        <div className="spread">
          <button disabled={!index} onClick={() => setIndex((i) => i - 1)}>
            ← Anterior
          </button>
          <div
            className="slideDots"
            aria-label={`Mídia ${index + 1} de ${items.length}`}
          >
            {items.map((_: unknown, i: number) => (
              <button
                key={i}
                aria-label={"Ver mídia " + (i + 1)}
                aria-current={index === i}
                onClick={() => setIndex(i)}
              />
            ))}
          </div>
          <button
            disabled={index >= items.length - 1}
            onClick={() => setIndex((i) => i + 1)}
          >
            Próximo →
          </button>
        </div>
      )}
      {p.soundtrack && (
        <div>
          <small>♫ Trilha da publicação</small>
          <audio
            controls
            preload="none"
            src={
              db.storage.from("tracks").getPublicUrl(p.soundtrack).data
                .publicUrl
            }
          />
        </div>
      )}
    </>
  );
}
function SendPost({ post }: { post: Row }) {
  const c = ctx(),
    [query, setQuery] = state(""),
    [expanded, setExpanded] = state(false);
  const recipients = !expanded
    ? []
    : c.athletes
        .filter(
          (x: Row) =>
            x.id !== c.uid &&
            normalize(x.name + " " + x.username).includes(
              normalize(query.replace(/^@/, "")),
            ),
        )
        .slice(0, 20);
  return (
    <details onToggle={(e) => setExpanded(e.currentTarget.open)}>
      <summary>Enviar a alguém</summary>
      {expanded && (
        <>
          <input
            placeholder="Buscar atleta"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          {recipients.map((x: Row) => (
            <div className="spread line" key={x.id}>
              <Person p={x} />
              <button
                className="btn"
                disabled={c.busy}
                onClick={() =>
                  c.run(async () => {
                    const room = await rpc("dm", { player: x.id });
                    await read(
                      db.from("messages").insert({
                        actor: c.uid,
                        room,
                        body: "/post/" + post.id,
                      }),
                    );
                    c.tell("Publicação enviada para " + x.name);
                  })
                }
              >
                Enviar
              </button>
            </div>
          ))}
          {!recipients.length && <small>Nenhum atleta encontrado.</small>}
        </>
      )}
    </details>
  );
}
function Clips({ close, nearby }: { close: () => void; nearby?: Row }) {
  const c = ctx(),
    dialog = React.useRef<HTMLDialogElement>(null);
  const [limit, more] = state(10),
    [index, select] = state(0),
    [muted, mute] = state(true);
  const result = useRows(
    [limit, c.revision].join(":"),
    async () => {
      const query = () =>
        db
          .from("posts")
          .select("*,post_likes(*),post_comments(*)")
          .eq("video", true)
          .order("created", { ascending: false })
          .order("id");
      if (!nearby) return read(query().limit(limit));
      const res = await fetch("/data/municipios.json");
      if (!res.ok) throw Error("Municípios indisponíveis");
      const cities = cityIndex(await res.json());
      const origin = cities.get(cityKey(nearby.city, nearby.uf));
      if (!origin) throw Error("Cidade não identificada");
      const ids = c.athletes
        .filter((x: Row) => {
          const point = cities.get(cityKey(x.city, x.uf));
          return point && distanceKm(origin, point) <= 50;
        })
        .map((x: Row) => x.id);
      const matches: Row[] = [];
      for (let i = 0; i < ids.length; i += 50) {
        matches.push(
          ...(await read(
            query()
              .is("publisher", null)
              .in("actor", ids.slice(i, i + 50))
              .limit(limit),
          )),
        );
      }
      return matches
        .sort(
          (a, b) =>
            b.created.localeCompare(a.created) || a.id.localeCompare(b.id),
        )
        .slice(0, limit);
    },
    "clips",
  );
  const rows: Row[] = result.value || [],
    current = Math.min(index, Math.max(0, rows.length - 1));
  const post = rows[current];
  effect(() => {
    const el = dialog.current!;
    document
      .querySelectorAll<HTMLMediaElement>("video,audio")
      .forEach((m) => m.pause());
    el.showModal();
    return () => el.close();
  }, []);
  effect(() => {
    if (current >= limit - 3 && rows.length === limit && !result.loading)
      more(limit + 10);
  }, [current, limit, rows.length, result.loading]);
  function move(delta: number) {
    select(
      Math.min(Math.max(0, rows.length - 1), Math.max(0, current + delta)),
    );
  }
  effect(() => {
    function arrow(e: KeyboardEvent) {
      if (dialog.current?.querySelector(".clipPanel")) return;
      if (["ArrowDown", "ArrowUp"].includes(e.key)) {
        e.preventDefault();
        move(e.key === "ArrowDown" ? 1 : -1);
      }
    }
    window.addEventListener("keydown", arrow);
    return () => window.removeEventListener("keydown", arrow);
  }, [current, rows.length]);
  const wheel = React.useRef(0);
  return (
    <dialog
      ref={dialog}
      aria-label="Vídeos de lances"
      className="clips"
      onCancel={close}
      onWheel={(e) => {
        if (
          (e.target as HTMLElement).closest(".clipPanel,.clipCaption") ||
          Math.abs(e.deltaY) < 15
        )
          return;
        if (Date.now() - wheel.current > 500) {
          move(Math.sign(e.deltaY));
          wheel.current = Date.now();
        }
      }}
    >
      <div className="clipFrame">
        <div className="clipTop">
          <button aria-label="Fechar vídeos" onClick={close}>
            <X />
          </button>
          <strong>{nearby ? "Perto de você" : "Lances"}</strong>
          {post && (
            <button
              aria-label={muted ? "Ativar som" : "Silenciar"}
              onClick={() => mute(!muted)}
            >
              {muted ? <VolumeX /> : <Volume2 />}
            </button>
          )}
        </div>
        {result.error ? (
          <ReadFailure title="Erro ao buscar vídeos" retry={result.retry} />
        ) : post ? (
          <MediaFeed
            key={post.id}
            post={post}
            pending={result.loading}
            clip={{ muted, move }}
          />
        ) : result.loading ? (
          <Loading />
        ) : (
          <div className="clipEmpty">
            <Clapperboard size={44} />
            <h2>
              {nearby ? "Ainda não há vídeos por perto" : "Ainda não há vídeos"}
            </h2>
            <a href="/postar" className="btn green">
              Publicar lance
            </a>
          </div>
        )}
        {post && (
          <div className="clipNav">
            <button
              aria-label="Vídeo anterior"
              disabled={!current}
              onClick={() => move(-1)}
            >
              <ChevronUp />
            </button>
            <button
              aria-label="Próximo vídeo"
              disabled={current === rows.length - 1}
              onClick={() => move(1)}
            >
              <ChevronDown />
            </button>
          </div>
        )}
        {c.msg && (
          <div className="toast" role="status">
            {c.msg}
          </div>
        )}
      </div>
    </dialog>
  );
}

function ClipVideo({ p, clip, like, blocked }: any) {
  const ref = React.useRef<HTMLVideoElement>(null),
    start = React.useRef(0);
  const [paused, pause] = state(false),
    [failed, fail] = state(false);
  effect(() => {
    const video = ref.current!;
    if (!blocked && !paused && !document.hidden)
      video.play().catch((e) => {
        if (e.name !== "AbortError") pause(true);
      });
    else video.pause();
    function hide() {
      if (document.hidden) pause(true);
    }
    document.addEventListener("visibilitychange", hide);
    return () => {
      video.pause();
      document.removeEventListener("visibilitychange", hide);
    };
  }, [paused, blocked]);
  return (
    <div
      className="clipVideo"
      onTouchStart={(e) => (start.current = e.touches[0].clientY)}
      onTouchEnd={(e) => {
        const dy = start.current - e.changedTouches[0].clientY;
        if (Math.abs(dy) > 50) clip.move(Math.sign(dy));
      }}
      onDoubleClick={like}
    >
      <video
        ref={ref}
        playsInline
        loop
        muted={clip.muted}
        src={pic(p.media)}
        style={{ filter: filters[p.design?.filter] }}
        onError={() => fail(true)}
        onTimeUpdate={(e) => {
          const v = e.currentTarget;
          v.parentElement?.style.setProperty(
            "--played",
            ((100 * v.currentTime) / v.duration || 0) + "%",
          );
        }}
      />
      {p.design?.text && <span className="mediaOverlay">{p.design.text}</span>}
      {failed ? (
        <button
          className="clipRetry"
          onClick={() => {
            fail(false);
            ref.current?.load();
            pause(true);
          }}
        >
          Falha no vídeo · Tentar de novo
        </button>
      ) : (
        <button
          className="clipTap"
          aria-label={paused ? "Reproduzir" : "Pausar"}
          onClick={() => pause((x) => !x)}
        >
          {paused && <Play size={52} fill="white" />}
        </button>
      )}
    </div>
  );
}

const REACTIONS = [
  ["heart", "❤️", "Coração"],
  ["fire", "🔥", "Fogo"],
  ["clap", "👏", "Aplausos"],
  ["laugh", "😂", "Risada"],
  ["wow", "😮", "Surpresa"],
  ["sad", "😢", "Triste"],
  ["football", "⚽", "Futebol"],
] as const;
function ReactionControl({
  reactions,
  selected,
  choose,
  disabled,
}: {
  reactions: Row[];
  selected?: string;
  choose: (kind: string) => void;
  disabled: boolean;
}) {
  const [expanded, setExpanded] = state(false);
  const box = React.useRef<HTMLDivElement>(null);
  effect(() => {
    if (!expanded) return;
    const outside = (e: PointerEvent) => {
      if (!box.current?.contains(e.target as Node)) setExpanded(false);
    };
    const escape = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        setExpanded(false);
        box.current?.querySelector<HTMLButtonElement>("button")?.focus();
      }
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape, true);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape, true);
    };
  }, [expanded]);
  const active = REACTIONS.find(([kind]) => kind === selected);
  const kinds = REACTIONS.map(([kind, glyph]) => ({
    kind,
    glyph,
    count: reactions.filter((r) => (r.kind || "heart") === kind).length,
  }));
  const otherCount = reactions.filter(
    (r) => r.kind && r.kind !== "heart",
  ).length;
  return (
    <div className="reactionControl" ref={box}>
      <button
        aria-label="Reagir com emoji"
        aria-expanded={expanded}
        aria-pressed={!!active && active[0] !== "heart"}
        disabled={disabled}
        onClick={() => setExpanded((x) => !x)}
      >
        <span aria-hidden="true">
          {active && active[0] !== "heart" ? active[1] : "😊"}
        </span>
        {otherCount}
      </button>
      {expanded && (
        <div
          className="reactionMenu"
          role="group"
          aria-label="Escolha sua reação"
        >
          {REACTIONS.map(([kind, glyph, label]) => (
            <button
              type="button"
              key={kind}
              aria-label={
                label + " (" + kinds.find((x) => x.kind === kind)!.count + ")"
              }
              aria-pressed={selected === kind}
              disabled={disabled}
              onClick={() => {
                choose(kind);
                setExpanded(false);
              }}
            >
              <span aria-hidden="true">{glyph}</span>
              <span>{kinds.find((x) => x.kind === kind)!.count}</span>
            </button>
          ))}
          <small>Toque novamente para remover</small>
        </div>
      )}
    </div>
  );
}

function MediaFeed({ post: p, pending = false, clip }: any) {
  const [burst, animate] = state(0);
  const c = ctx(),
    [open, set] = state(c.page === "post"),
    reactions = p.post_likes || [],
    likes = reactions.filter((x: Row) => !x.kind || x.kind === "heart"),
    ownReaction = reactions.find((x: Row) => x.actor === c.uid),
    selectedReaction = ownReaction ? ownReaction.kind || "heart" : undefined,
    comments = p.post_comments || [],
    saved = c.saves?.some((x: Row) => x.post === p.id),
    liked = likes.some((x: Row) => x.actor === c.uid),
    game = find(c.matches, p.game),
    h = find(c.team_challenges, game?.challenge);
  const instagramShare = (compact = false) => (
    <InstagramShare
      compact={compact}
      postId={p.id}
      author={
        (p.publisher ? c.team(p.publisher) : c.player(p.actor))?.name ||
        "Jogador"
      }
      handle={
        p.publisher ? c.team(p.publisher)?.slug : c.player(p.actor)?.username
      }
      caption={p.caption}
      media={[
        { url: pic(p.media), video: !!p.video },
        ...(p.slides || []).map((m: Row) => ({
          url: pic(m.media),
          video: !!m.video,
        })),
      ]}
    />
  );
  function react(kind: string) {
    if (pending || c.busy || !c.requireUser()) return;
    c.run(
      () =>
        read(
          selectedReaction === kind
            ? db.from("post_likes").delete().eq("actor", c.uid).eq("post", p.id)
            : ownReaction
              ? db
                  .from("post_likes")
                  .update({ kind })
                  .eq("actor", c.uid)
                  .eq("post", p.id)
              : db.from("post_likes").insert({
                  actor: c.uid,
                  post: p.id,
                  ...(kind === "heart" ? {} : { kind }),
                }),
        ),
      false,
    );
  }
  function like() {
    if (pending || c.busy) return;
    animate((x) => x + 1);
    if (!liked) react("heart");
  }
  return (
    <section className={clip ? "clipPost" : "post"}>
      {clip ? <ClipVideo p={p} clip={clip} like={like} blocked={open} /> : null}
      {!!burst && (
        <Heart
          key={burst}
          className="likeBurst"
          fill="currentColor"
          onAnimationEnd={() => animate(0)}
        />
      )}
      <div className={clip ? "clipAuthor" : "spread"}>
        <Person p={p.publisher ? c.team(p.publisher) : c.player(p.actor)} />
        <small>
          {date(p.created)} {p.edited_at ? "· Editado" : ""}
        </small>
      </div>
      {!clip && <PostMedia p={p} like={like} />}
      {!clip && (p.publisher ? c.cap(p.publisher) : p.actor === c.uid) && (
        <div className="row">
          <a className="btn" href={"/postar/" + p.id}>
            Editar
          </a>
          <button
            className="btn"
            onClick={() =>
              confirm("Excluir esta publicação?") &&
              c.run(async () => {
                await read(
                  db
                    .from("posts")
                    .delete()
                    .eq("id", p.id)
                    .select("id")
                    .single(),
                );
                if (c.page === "post") go("/");
              }, false)
            }
          >
            Excluir
          </button>
        </div>
      )}
      <div className="row tools">
        <button
          aria-label="Curtir"
          aria-pressed={liked}
          disabled={pending || c.busy}
          onClick={() => react("heart")}
        >
          <Heart fill={liked ? "#eb543a" : "none"} />
          {likes.length}
        </button>
        <ReactionControl
          key={p.id}
          reactions={reactions}
          selected={selectedReaction}
          choose={react}
          disabled={pending || c.busy}
        />
        <button aria-label="Comentários" onClick={() => set(!open)}>
          <MessageCircle />
          {comments.length}
        </button>
        <button
          aria-label="Compartilhar"
          onClick={async () => {
            let url = location.origin + "/post/" + p.id;
            try {
              if (navigator.share) await navigator.share({ url });
              else {
                await navigator.clipboard.writeText(url);
                c.tell("Link copiado");
              }
            } catch {
              c.tell(url);
            }
          }}
        >
          <Share2 />
        </button>
        {clip && instagramShare(true)}
        <button
          aria-label="Salvar"
          aria-pressed={!!saved}
          disabled={pending || c.busy}
          onClick={() => toggle("saves", "post", p.id, c, saved)}
        >
          <Bookmark fill={saved ? "currentColor" : "none"} />
        </button>
      </div>
      {!clip && instagramShare()}
      {!clip && c.me && <SendPost post={p} />}
      {clip ? (
        <div className="clipCaption">
          <p>
            <MentionText
              text={p.caption}
              players={c.athletes || []}
              teams={c.teams || []}
            />
          </p>
          <a href={"/post/" + p.id}>Ver publicação ↗</a>
        </div>
      ) : (
        <p>
          <MentionText
            text={p.caption}
            players={c.athletes || []}
            teams={c.teams || []}
          />
        </p>
      )}
      {!clip && (
        <small>
          {p.sport && p.pos && (
            <>
              {p.sport} · {p.pos}{" "}
            </>
          )}
          {p.team && (
            <a href={"/times/" + c.team(p.team)?.slug}>
              {c.team(p.team)?.name}
            </a>
          )}{" "}
          {h && <a href="/desafios">{c.versus(h)}</a>}
        </small>
      )}
      {open && (
        <div className={clip ? "clipPanel" : undefined}>
          {clip && (
            <div className="spread">
              <b>Comentários</b>
              <button
                aria-label="Fechar comentários"
                onClick={() => set(false)}
              >
                <X />
              </button>
            </div>
          )}
          <div>
            {[...comments]
              .sort((a: Row, b: Row) => a.created.localeCompare(b.created))
              .map((x: Row) => (
                <p key={x.id}>
                  <b>{c.player(x.actor)?.name}</b> {x.body}
                </p>
              ))}
          </div>
          <form
            className="row"
            onSubmit={(e) => {
              e.preventDefault();
              const el = e.currentTarget,
                { body } = form(e);
              if (c.requireUser())
                c.run(async () => {
                  await read(
                    db
                      .from("post_comments")
                      .insert({ actor: c.uid, post: p.id, body }),
                  );
                  el.reset();
                }, false);
            }}
          >
            <input
              name="body"
              maxLength={600}
              required
              placeholder="Comente o lance"
            />
            <button aria-label="Enviar" disabled={pending || c.busy}>
              <Send />
            </button>
          </form>
        </div>
      )}
    </section>
  );
}
function HomeOpportunities() {
  const c = ctx();
  const profile = c.teamProfile || c.me;
  if (!profile) return null;
  const captain = c.cap(c.teamProfile?.id || c.mine);
  const place = profile.city && profile.uf;
  const filter = new URLSearchParams();
  if (profile.sport) filter.set("sport", profile.sport);
  if (place) {
    filter.set("city", profile.city);
    filter.set("uf", profile.uf);
    filter.set("radius", "50");
    filter.set("sort", "distance");
  }
  if (captain) filter.set("available", "1");
  const received = (c.invitations || []).filter(
    (x: Row) => x.player === c.uid,
  ).length;
  const sent = (c.invitations || []).filter(
    (x: Row) => x.player !== c.uid && c.cap(x.team),
  ).length;
  const proposalSummary = received
    ? received === 1
      ? "1 proposta recebida"
      : received + " propostas recebidas"
    : sent
      ? sent === 1
        ? "1 proposta enviada"
        : sent + " propostas enviadas"
      : "Nenhuma proposta pendente";
  return (
    <section className="opportunityCard" aria-label="Oportunidades">
      <div>
        <small>PERTO DE VOCÊ</small>
        <h2>Encontre sua próxima jogada</h2>
      </div>
      <a className="opportunityLink" href={"/jogadores?" + filter.toString()}>
        <span className="tile">
          <MapPin size={20} />
        </span>
        <span>
          <strong>
            {captain
              ? "Encontrar atletas disponíveis"
              : "Encontrar jogadores próximos"}
          </strong>
          <small>
            {place
              ? "Até 50 km de " + profile.city + ", " + profile.uf
              : "Explore por cidade, posição e modalidade"}
          </small>
        </span>
        <ChevronRight size={18} />
      </a>
      <a className="opportunityLink" href="/propostas">
        <span className="tile">
          <Trophy size={20} />
        </span>
        <span>
          <strong>Minhas propostas</strong>
          <small>{proposalSummary}</small>
        </span>
        {received ? (
          <span className="mobileMenuBadge">{received}</span>
        ) : (
          <ChevronRight size={18} />
        )}
      </a>
      {!captain && !c.mine && (
        <a className="opportunityLink" href="/editar">
          <span className="tile">
            <Settings size={20} />
          </span>
          <span>
            <strong>Disponibilidade e cachê</strong>
            <small>Atualize como você quer jogar</small>
          </span>
          <ChevronRight size={18} />
        </a>
      )}
    </section>
  );
}
const campaigns = [
  {
    brand: "Jogador Pro",
    image: "clube",
    title: "Seu time começa aqui.",
    body: "Crie seu time, monte o elenco e organize partidas. R$ 19,99 em pagamento único.",
    action: "Conhecer o Pro",
    url: "/pro",
  },
  {
    brand: "Nike",
    image: "nike",
    title: "Arranque na frente.",
    body: "Explore chuteiras e equipamentos de futebol no site da Nike.",
    action: "Visitar Nike",
    url: "https://www.nike.com.br/",
  },
  {
    brand: "Times de futebol",
    image: "clube",
    title: "Encontre sua camisa.",
    body: "Descubra clubes no Jogador, veja os elencos e acompanhe os lances da sua região.",
    action: "Explorar times",
    url: "/times",
  },
  {
    brand: "Adidas",
    image: "adidas",
    title: "Domine a bola.",
    body: "Conheça a linha de futebol no site da Adidas.",
    action: "Visitar Adidas",
    url: "https://www.adidas.com.br/futebol",
  },
];
function Campaign({ index }: { index: number }) {
  const c = ctx();
  const team =
    index === 2 &&
    c.teams?.find((t: Row) => t.slug && t.city === c.activeProfile?.city);
  const ad = team
      ? {
          ...campaigns[2],
          brand: "Time da região",
          title: team.name,
          body:
            team.sport +
            " · " +
            team.city +
            " — Veja o elenco e as publicações do time.",
          url: "/times/" + team.slug,
          action: "Ver time",
        }
      : campaigns[index],
    external = ad.url.startsWith("https:");
  const [expanded, expand] = state(false);
  const start = React.useRef(0);
  return (
    <article
      className={"campaign campaign" + index}
      aria-label={"Anúncio · " + ad.brand}
    >
      <img loading="lazy" alt="" src={"/campo/" + ad.image + ".webp"} />
      <div className="adLabel">
        {external
          ? "Anúncio demonstrativo · sem parceria"
          : "Divulgação · Jogador"}
      </div>
      <div className="adCopy">
        <b>{ad.brand}</b>
        <h2>{ad.title}</h2>
        {expanded ? (
          <div className="adDetail">
            <p>{ad.body}</p>
            <div className="spread">
              <a
                className="btn green"
                href={ad.url}
                target={external ? "_blank" : undefined}
                rel="noopener noreferrer"
              >
                {ad.action}
                <ArrowUpRight size={16} />
              </a>
              <button
                aria-label="Recolher anúncio"
                onClick={() => expand(false)}
              >
                <ChevronDown />
              </button>
            </div>
          </div>
        ) : (
          <button
            className="swipeUp"
            onTouchStart={(e) => (start.current = e.touches[0].clientY)}
            onTouchEnd={(e) => {
              if (start.current - e.changedTouches[0].clientY > 32)
                expand(true);
            }}
            onClick={() => expand(true)}
          >
            <ChevronUp /> Arraste para cima ou toque
          </button>
        )}
      </div>
    </article>
  );
}
const hosts = [
  {
    id: "caio",
    name: "Caio Lima",
    title: "Como publicar seu lance",
    path: "/postar",
    action: "Publicar um lance",
    tip: "Escolha uma foto ou um vídeo, escreva a legenda, mencione jogadores ou times com @ e toque em Publicar.",
    post: "Seu lance em três tempos",
    body: "Comece o vídeo um pouco antes do passe, mostre a jogada inteira e deixe a comemoração no final. Na legenda, conte de qual partida foi o lance.",
  },
  {
    id: "bia",
    name: "Bia Reis",
    title: "Quem joga perto de você?",
    path: "/jogadores",
    action: "Buscar jogadores",
    tip: "Em Jogadores, escolha a cidade e o raio. Use os filtros de posição e cachê para encontrar quem falta no seu time.",
    post: "Faltou alguém pro jogo?",
    body: "Procure atletas disponíveis na sua cidade. Confira o cachê na ficha e, se você for capitão, envie uma proposta com data e condições da partida.",
  },
];
let currentBiaSpeech: SpeechSynthesisUtterance | null = null;
let stopCurrentBiaSpeech: (() => void) | null = null;
function BiaVoice({ text }: { text: string }) {
  const supported =
    typeof window !== "undefined" &&
    "speechSynthesis" in window &&
    "SpeechSynthesisUtterance" in window;
  const [speaking, setSpeaking] = state(false);
  const [unavailable, setUnavailable] = state(false);
  const current = React.useRef<SpeechSynthesisUtterance | null>(null);
  function stop() {
    const own = current.current;
    current.current = null;
    if (own && currentBiaSpeech === own) {
      currentBiaSpeech = null;
      stopCurrentBiaSpeech = null;
      window.speechSynthesis.cancel();
    }
    setSpeaking(false);
  }
  effect(() => {
    const hide = () => {
      if (document.hidden) stop();
    };
    document.addEventListener("visibilitychange", hide);
    return () => {
      document.removeEventListener("visibilitychange", hide);
      const own = current.current;
      current.current = null;
      if (own && currentBiaSpeech === own) {
        currentBiaSpeech = null;
        stopCurrentBiaSpeech = null;
        window.speechSynthesis.cancel();
      }
    };
  }, [text]);
  function play() {
    if (!supported) return;
    if (speaking) {
      stop();
      return;
    }
    try {
      stopCurrentBiaSpeech?.();
      const utter = new SpeechSynthesisUtterance(text);
      utter.lang = "pt-BR";
      const pt = window.speechSynthesis
        .getVoices()
        .filter((v) => /^pt[-_]br$/i.test(v.lang));
      const female = (v: SpeechSynthesisVoice) =>
        /francisca|luciana|maria|fernanda|female|joana|helena/i.test(v.name);
      const voice =
        pt.find((v) => v.localService && female(v)) ||
        pt.find((v) => v.localService) ||
        pt.find(female) ||
        pt[0];
      if (voice) utter.voice = voice;
      function finished() {
        if (currentBiaSpeech === utter) {
          currentBiaSpeech = null;
          stopCurrentBiaSpeech = null;
        }
        if (current.current === utter) {
          current.current = null;
          setSpeaking(false);
        }
      }
      utter.onend = finished;
      utter.onerror = () => {
        const active = current.current === utter;
        finished();
        if (active) setUnavailable(true);
      };
      current.current = utter;
      currentBiaSpeech = utter;
      stopCurrentBiaSpeech = stop;
      setUnavailable(false);
      setSpeaking(true);
      window.speechSynthesis.speak(utter);
    } catch {
      stop();
      setUnavailable(true);
    }
  }
  if (!supported)
    return (
      <small>Áudio indisponível neste navegador. Leia a legenda acima.</small>
    );
  return (
    <div className="row biaVoice">
      <button
        className="btn"
        type="button"
        aria-pressed={speaking}
        onClick={play}
      >
        {speaking ? "Parar áudio da Bia" : "Ouvir a Bia"}
      </button>
      <small>
        {unavailable
          ? "Não foi possível reproduzir; leia a legenda."
          : "Voz sintetizada no dispositivo"}
      </small>
    </div>
  );
}

function Guide({ index, video }: { index: number; video: boolean }) {
  const host = hosts[index],
    ref = React.useRef<HTMLVideoElement>(null);
  effect(() => {
    const el = ref.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (
          entry.intersectionRatio >= 0.55 &&
          !document.hidden &&
          !document.querySelector("dialog[open]")
        )
          el.play().catch(() => {});
        else el.pause();
      },
      { threshold: [0, 0.55] },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  return (
    <article className="guide">
      <div className="row">
        <img src={"/campo/" + host.id + ".webp"} alt="" loading="lazy" />
        <div>
          <b>{host.name}</b>
          <small>Personagem virtual · Jogador</small>
        </div>
      </div>
      {video ? (
        <video
          aria-label={host.title}
          playsInline
          controls
          muted
          preload="none"
          poster={"/campo/" + host.id + ".webp"}
          ref={ref}
          src={"/campo/" + host.id + ".mp4"}
        />
      ) : null}
      <div className="guideText">
        <h3>{video ? host.title : host.post}</h3>
        <p>{video ? host.tip : host.body}</p>
        {host.id === "bia" && <BiaVoice text={video ? host.tip : host.body} />}
        <a href={host.path}>
          {host.action} <ArrowRight size={17} />
        </a>
      </div>
    </article>
  );
}
function BiaDeleteButton({
  post,
  onDeleted,
}: {
  post: Row;
  onDeleted: () => void;
}) {
  const c = ctx();
  const [confirm, setConfirm] = state(false);
  const [busy, setBusy] = state(false);
  const [error, setError] = state("");
  const pending = React.useRef(false);
  if (c.plan !== "ADM" || c.teamProfile) return null;
  async function remove() {
    if (pending.current || c.plan !== "ADM" || c.teamProfile) return;
    pending.current = true;
    setBusy(true);
    setError("");
    try {
      await read(db.rpc("bia_delete_post", { p_post_id: post.id }));
      onDeleted();
    } catch {
      setError("Não foi possível excluir a publicação. Tente novamente.");
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }
  return (
    <div className="biaDelete">
      {confirm ? (
        <>
          <small>
            Excluir esta publicação? O agendamento não será alterado.
          </small>
          <button
            type="button"
            className="btn biaDeleteDanger"
            disabled={busy}
            onClick={remove}
          >
            {busy ? "Excluindo…" : "Confirmar exclusão"}
          </button>
          <button
            type="button"
            className="btn"
            disabled={busy}
            onClick={() => {
              setConfirm(false);
              setError("");
            }}
          >
            Cancelar
          </button>
        </>
      ) : (
        <button
          type="button"
          className="btn biaDeleteDanger"
          onClick={() => setConfirm(true)}
        >
          Excluir publicação
        </button>
      )}
      {error && <small role="alert">{error}</small>}
    </div>
  );
}
function BiaTestFeed({
  manage = false,
  refresh = 0,
}: {
  manage?: boolean;
  refresh?: number;
}) {
  const c = ctx();
  const [tick, setTick] = state(0);
  const [removed, setRemoved] = state<string[]>([]);
  effect(() => {
    const timer = setInterval(() => setTick((n) => n + 1), 60000);
    return () => clearInterval(timer);
  }, []);
  const resource = useRows(
    "bia-public:" + c.revision + ":" + tick + ":" + refresh + ":" + manage,
    () =>
      read(
        db
          .from("bia_test_posts")
          .select("*")
          .order("created", { ascending: false })
          .limit(manage ? 30 : 3),
      ),
    "bia-public",
  );
  if (manage && (c.plan !== "ADM" || c.teamProfile)) return null;
  if (resource.error)
    return manage ? (
      <p role="alert">
        Falha ao carregar as publicações.{" "}
        <button onClick={resource.retry}>Tentar novamente</button>
      </p>
    ) : null;
  if (!resource.value) return manage ? <Loading /> : null;
  const posts = resource.value.filter(
    (post: Row) => !removed.includes(post.id),
  );
  if (!posts.length)
    return manage ? <p>Nenhuma publicação de teste da Bia.</p> : null;
  return (
    <>
      {posts.map((post: Row) => (
        <article className={manage ? "biaManagedPost" : "guide"} key={post.id}>
          <div className="row">
            <img src="/campo/bia.webp" alt="" loading="lazy" />
            <div>
              <b>Bia Reis</b>
              <small>Personagem IA · Publicação de teste</small>
            </div>
          </div>
          {manage ? null : post.media_kind === "video" ? (
            <video
              aria-label="Apresentação narrada da Bia (teste)"
              src="/campo/bia-intro.mp4"
              controls
              playsInline
              preload="none"
              poster="/campo/bia.webp"
            />
          ) : (
            <img
              className="biaPostPhoto"
              src="/campo/bia.webp"
              alt="Bia Reis, personagem virtual do Jogador"
              loading="lazy"
            />
          )}
          <div className="guideText">
            <p>{post.caption}</p>
            {!manage && <BiaVoice text={post.caption} />}
            <small>
              {post.manual_test ? "Teste manual · " : ""}
              {new Date(post.created).toLocaleString("pt-BR")}
            </small>
            {c.plan === "ADM" && (
              <BiaDeleteButton
                post={post}
                onDeleted={() => {
                  setRemoved((ids) => [...ids, post.id]);
                  resource.retry();
                }}
              />
            )}
          </div>
        </article>
      ))}
    </>
  );
}

function Timeline({ list, pending, discover, following }: any) {
  const c = ctx();
  const items: React.ReactNode[] = [];
  const cards = [
    <Campaign key="pro" index={0} />,
    <Guide key="caio" index={0} video />,
    <Campaign key="nike" index={1} />,
    <Guide key="bia" index={1} video />,
    <Campaign key="club" index={2} />,
    <Guide key="caio-tip" index={0} video={false} />,
    <Campaign key="adidas" index={3} />,
    <Guide key="bia-tip" index={1} video={false} />,
  ].filter((x) => x.key !== "pro" || !c.me || (!c.mine && c.plan === "FREE"));
  let slot = 0;
  let ordered: Row[] = list;
  if (following) {
    const videos = list.filter((p: Row) => p.video),
      photos = list.filter((p: Row) => !p.video);
    const first = list[0]?.video ? videos : photos,
      second = first === videos ? photos : videos;
    ordered = first
      .flatMap((p: Row, i: number) => (second[i] ? [p, second[i]] : [p]))
      .concat(second.slice(first.length));
  }
  ordered.forEach((p: Row, i: number) => {
    items.push(<MediaFeed key={p.id} post={p} pending={pending} />);
    if (discover && i === 0) items.push(<BiaTestFeed key="bia-test-posts" />);
    if (discover && i % 3 === 0 && slot < cards.length)
      items.push(cards[slot++]);
  });
  if (discover && !list.length)
    items.push(<BiaTestFeed key="bia-test-posts" />);
  if (discover && list.length < 10) items.push(...cards.slice(slot));
  return <>{items}</>;
}
function Feed() {
  const [clips, showClips] = state(false);
  const c = ctx(),
    [following, set] = state(false),
    [limit, more] = state(10),
    saved = c.page === "salvos",
    one = c.page === "post";
  const discover = !saved && !one && !following;
  const scope = [c.page, c.sub, following, c.uid].join();
  const followKeys =
    (saved
      ? c.saves?.map((x: Row) => x.post)
      : following
        ? c.follows?.map((x: Row) => x.target)
        : []) || [];
  const resource = useRows(
    [scope, c.revision, limit, [...followKeys].sort().join(",")].join(":"),
    async () => {
      let q = db
        .from("posts")
        .select("*,post_likes(*),post_comments(*)")
        .order("created", { ascending: false })
        .limit(limit);
      if (one) q = q.eq("id", c.sub);
      if (saved || following) {
        const ids = saved
          ? c.saves?.map((x: Row) => x.post)
          : c.follows?.map((x: Row) => x.target);
        if (saved) {
          if (!ids?.length) return [];
          q = q.in("id", ids);
        } else {
          const clubs = await teamFollowers(
            db.from("team_follows").select("team").eq("actor", c.uid),
          );
          const conditions: string[] = [];
          if (ids?.length)
            conditions.push(
              "and(publisher.is.null,actor.in.(" + ids.join(",") + "))",
            );
          if (clubs?.length)
            conditions.push(
              "publisher.in.(" + clubs.map((x: Row) => x.team).join(",") + ")",
            );
          if (!conditions.length) return [];
          q = q.or(conditions.join(","));
        }
      }
      return read(q);
    },
    scope,
  );
  const list = resource.value;
  return (
    <>
      {!c.me && !one && <Hero />}
      {saved || one ? (
        <h1>{saved ? "Salvos" : "Publicação"}</h1>
      ) : (
        <>
          {clips && <Clips close={() => showClips(false)} />}
          <div className="tabs feedTabs">
            <button
              className={!following ? "on" : ""}
              onClick={() => set(false)}
            >
              Para você
            </button>
            <button
              className={following ? "on" : ""}
              onClick={() => c.requireUser() && set(true)}
            >
              Seguindo
            </button>
            <button className="clipsButton" onClick={() => showClips(true)}>
              <Clapperboard size={17} />
              Vídeos
            </button>
            <a href="/desafios">Agenda</a>
          </div>
          {c.me && (
            <StoriesBar
              uid={c.uid}
              me={c.me}
              player={c.player}
              team={c.team}
              cap={c.cap}
              refreshKey={c.revision}
              onCreate={() => go("/postar?tipo=story")}
              renderCaptionText={(caption) => (
                <MentionText
                  text={caption}
                  players={c.athletes || []}
                  teams={c.teams || []}
                />
              )}
            />
          )}
          {discover && !c.page && c.me && <HomeOpportunities />}
          {discover && c.me && (
            <a href="/postar" className="composer row">
              <Avatar p={c.activeProfile} />
              <span>
                Publicar como <b>{c.activeProfile?.name}</b>
              </span>
              <ImagePlus />
            </a>
          )}
        </>
      )}
      {resource.error ? (
        <ReadFailure
          title="Não foi possível carregar as publicações"
          retry={resource.retry}
        />
      ) : !list ? (
        <Loading />
      ) : list.length || discover ? (
        <Timeline
          list={list}
          pending={resource.loading}
          discover={discover}
          following={following}
        />
      ) : (
        <Empty
          title={
            one
              ? "Publicação não encontrada"
              : saved
                ? "Sem publicações salvas"
                : following
                  ? "Nenhum lance de quem você segue"
                  : "O primeiro lance é seu"
          }
        >
          <p>
            {following
              ? "Encontre atletas para acompanhar."
              : saved
                ? "Toque no marcador de uma publicação para guardar."
                : one
                  ? "Volte ao início para ver outros lances."
                  : "Compartilhe uma foto ou um vídeo da partida."}
          </p>
          <a
            className="btn"
            href={following ? "/explorar" : saved || one ? "/" : "/postar"}
          >
            {following ? (
              "Buscar atletas"
            ) : saved || one ? (
              "Ir ao início"
            ) : (
              <>
                <Camera />
                Publicar lance
              </>
            )}
          </a>
        </Empty>
      )}
      {list?.length === limit && (
        <button
          className="btn"
          disabled={resource.loading}
          onClick={() => more(limit + 10)}
        >
          Carregar mais
        </button>
      )}
    </>
  );
}
function SocialProfile({
  p,
  set,
  count,
}: {
  p: Row;
  set: (tab: string) => void;
  count: number | null;
}) {
  const c = ctx(),
    t = c.team(c.current(p.id)?.team);
  return (
    <section className="player socialProfile">
      <div className="spread">
        <strong>@{p.username}</strong>
        <button
          aria-label="Compartilhar perfil"
          onClick={async () => {
            const url = location.origin + href(p);
            try {
              if (navigator.share) await navigator.share({ url });
              else {
                await navigator.clipboard.writeText(url);
                c.tell("Link copiado");
              }
            } catch (e: any) {
              if (e.name !== "AbortError") c.tell(url);
            }
          }}
        >
          <Share2 size={21} />
        </button>
      </div>
      <div className="profileNumbers">
        <div className="portrait">
          <Avatar p={p} />
        </div>
        <button onClick={() => set("Mídia")}>
          <b>{count ?? "–"}</b>posts
        </button>
        <button
          aria-label={"Seguidores " + p.followers}
          onClick={() => set("Seguidores")}
        >
          <b>{p.followers}</b>seguidores
        </button>
        <button
          aria-label={"Seguindo " + p.following}
          onClick={() => set("Seguindo")}
        >
          <b>{p.following}</b>seguindo
        </button>
      </div>
      <div className="profileBio">
        <h1>{p.name}</h1>
        <small>
          {p.pos} · {p.sport} · {p.age} anos
        </small>
        <div>
          {p.city}, {p.uf}{" "}
          {t && (
            <>
              {" "}
              · <a href={"/times/" + t.slug}>{t.name}</a>
            </>
          )}
        </div>
        <div>
          {p.availability} · {feeLabel(p.fee_cents)}
        </div>
      </div>
      <div className="row profileActions">
        {p.id === c.uid ? (
          <>
            <a className="btn" href="/editar">
              Editar perfil
            </a>
            <a href="/painel" className="btn green">
              {c.plan === "ADM"
                ? "Painel ADM"
                : c.mine
                  ? "Meu time"
                  : "Jogador Pro"}
            </a>
            <button onClick={() => signOutWithPush()}>Sair</button>
          </>
        ) : (
          <>
            <FollowButton p={p} />
            <button
              className="btn"
              onClick={() =>
                c.requireUser() &&
                c.run(async () =>
                  go("/mensagens/" + (await rpc("dm", { player: p.id }))),
                )
              }
            >
              Mensagem
            </button>
          </>
        )}
      </div>
      {p.id !== c.uid &&
        c.cap(c.mine) &&
        !c.current(p.id) &&
        p.availability !== "Indisponível" &&
        !c.invitations?.some(
          (x: Row) => x.team === c.mine && x.player === p.id,
        ) && (
          <details className="profileOffer">
            <summary>Fazer proposta</summary>
            <OfferForm teamId={c.mine} athletes={[p]} />
          </details>
        )}
    </section>
  );
}
function PitchMap({ p }: any) {
  const coords = [
    [50, 88],
    [50, 73],
    [15, 66],
    [85, 66],
    [50, 59],
    [50, 39],
    [17, 22],
    [83, 22],
    [50, 12],
    [68, 77],
    [18, 48],
    [65, 26],
    [50, 60],
    [50, 37],
    [50, 80],
    [24, 35],
    [77, 35],
    [50, 50],
  ];
  return (
    <div>
      <svg className="pitch" viewBox="0 0 100 100">
        <path
          fill="none"
          stroke="#fff9"
          strokeWidth=".6"
          d="M5 5H95V95H5Z M5 50H95 M27 5V20H73V5 M27 95V80H73V95 M40 50a10 10 0 1 0 20 0a10 10 0 1 0 -20 0"
        />
        {[...p.secondary, p.pos].map((x) => {
          const [cx, cy] = coords[positions.indexOf(x)] || [50, 50];
          return (
            <circle
              key={x}
              cx={cx}
              cy={cy}
              r="5"
              fill={x === p.pos ? "#bbff3c" : "white"}
              stroke="#13251c"
            >
              <title>{x}</title>
            </circle>
          );
        })}
      </svg>
      <b>Preferencial · {p.pos}</b>
      <small>{p.secondary.join(" · ")}</small>
    </div>
  );
}
function Player() {
  const c = ctx(),
    p = c.athletes.find((x: Row) => x.username === c.sub),
    [tab, set] = state(
      c.url.includes("aba=historico")
        ? "Histórico"
        : c.url.includes("aba=ficha")
          ? "Ficha"
          : "Mídia",
    );
  const total = useRows("count:" + p?.id + ":" + c.revision, async () => {
    if (!p) return null;
    const { count, error } = await db
      .from("posts")
      .select("id", { head: true, count: "exact" })
      .eq("actor", p.id)
      .is("publisher", null);
    return error ? null : count;
  });
  const scope = [p?.id, tab].join(":");
  const resource = useRows(
    scope + ":" + c.revision,
    async () => {
      if (!p || tab === "Histórico") return [];
      if (tab === "Ficha")
        return Promise.all([
          marketUnlocked(p)
            ? read(
                db
                  .from("market_value_history")
                  .select("*")
                  .eq("player", p.id)
                  .order("created"),
              )
            : Promise.resolve([]),
          read(
            db
              .from("match_stats")
              .select("*")
              .eq("player", p.id)
              .eq("present", true),
          ),
        ]);
      if (tab === "Mídia" || tab === "Vídeos")
        return read(
          db
            .from("posts")
            .select("*")
            .eq("actor", p.id)
            .is("publisher", null)
            .order("created", { ascending: false }),
        );
      return read(
        db
          .from("follows")
          .select("*")
          .eq(tab === "Seguidores" ? "target" : "actor", p.id),
      );
    },
    scope,
  );
  if (!p) return <Empty title="Atleta não encontrado" />;
  const [history = [], stats = []] =
    tab === "Ficha" ? resource.value || [] : [];
  const allPosts = ["Mídia", "Vídeos"].includes(tab) ? resource.value : null;
  const posts: Row[] =
    tab === "Vídeos"
      ? (allPosts || []).filter((x: Row) => x.video)
      : allPosts || [];
  const links = ["Seguidores", "Seguindo"].includes(tab)
    ? resource.value || []
    : [];
  return (
    <>
      <SocialProfile
        p={p}
        set={set}
        count={total.value ?? allPosts?.length ?? null}
      />
      <div className="profileTabs">
        {["Mídia", "Vídeos", "Ficha", "Histórico"].map((x, i) => {
          const Icon = [Grid3X3, Clapperboard, ClipboardList, History][i];
          return (
            <button
              key={x}
              aria-label={x}
              aria-pressed={tab === x}
              onClick={() => set(x)}
            >
              <Icon size={22} />
              {["Ficha", "Histórico"].includes(x) && x}
            </button>
          );
        })}
      </div>
      {tab === "Histórico" ? (
        <CareerHistory
          playerId={p.id}
          own={p.id === c.uid}
          plan={c.plan}
          enabled={p.market_unlocked}
          teams={c.teams || []}
        />
      ) : resource.error ? (
        <ReadFailure
          title="Não foi possível carregar esta seção do perfil"
          retry={resource.retry}
        />
      ) : resource.value === null ? (
        <Loading />
      ) : tab === "Ficha" ? (
        <>
          <section>
            <h2>{p.sport}</h2>
            <p>
              {p.height} cm · Pé dominante: {p.dominant}
            </p>
            <AthleteInfo p={p} />
            <Contract p={p} />
            <div className="grid">
              <PitchMap p={p} />
              <div className="marketChartSlot">
                {!marketUnlocked(p) ? (
                  <MarketLock own={p.id === c.uid} />
                ) : history.length ? (
                  <ChunkBoundary>
                    <Suspense
                      fallback={
                        <div>
                          <small>Valor de mercado</small>
                          <h2>{money(p.worth)}</h2>
                          <Loading />
                        </div>
                      }
                    >
                      <MarketChart rows={history} worth={p.worth} />
                    </Suspense>
                  </ChunkBoundary>
                ) : (
                  <div>
                    <small>Valor de mercado</small>
                    <h2>{money(p.worth)}</h2>
                    <p>O gráfico aparece quando o atleta registra partidas.</p>
                    <small>J$ virtuais · sem valor financeiro</small>
                  </div>
                )}
              </div>
            </div>
            {marketUnlocked(p) && (
              <details>
                <summary>Como funciona o J$?</summary>Início em 1.000. Presença
                +20, gol +50, assistência +30, MVP +100, cartão −15, ausência
                −40. Fair play começa em 10 e desconta duas vezes a média de
                cartões.
              </details>
            )}
          </section>
          <section>
            <h2>Estatísticas</h2>
            <div className="stats">
              {[
                "Jogos",
                "Vitórias",
                "Gols",
                "Assistências",
                "Cartões",
                "Fair play",
              ].map((x, i) => (
                <div key={x}>
                  <h2>
                    {[p.games, p.wins, p.goals, p.assists, p.cards, p.fair][i]}
                  </h2>
                  <small>{x}</small>
                </div>
              ))}
            </div>
          </section>
          <section>
            <div className="spread">
              <h2>Clubes registrados no Jogador</h2>
              <button onClick={() => set("Histórico")} className="btn">
                Histórico completo <ArrowRight size={16} />
              </button>
            </div>
            {!c.current(p.id) && <p>Sem time</p>}
            {c.team_members
              .filter((m: Row) => m.player === p.id)
              .sort((a: Row, b: Row) => b.joined.localeCompare(a.joined))
              .map((m: Row) => (
                <div key={m.id} className="line">
                  <Person p={c.team(m.team)} />
                  <p>
                    {when(m.joined)} — {m.left_at ? when(m.left_at) : "Atual"} ·{" "}
                    {
                      stats.filter((s: Row) => {
                        const h = find(
                          c.team_challenges,
                          find(c.matches, s.game)?.challenge,
                        );
                        return (
                          s.team === m.team &&
                          h &&
                          h.starts >= m.joined &&
                          (!m.left_at || h.starts < m.left_at)
                        );
                      }).length
                    }{" "}
                    jogos
                  </p>
                </div>
              ))}
          </section>
        </>
      ) : ["Mídia", "Vídeos"].includes(tab) ? (
        posts.length ? (
          <div className="gallery profileGallery">
            {posts.map((x: Row) => (
              <a key={x.id} href={"/post/" + x.id}>
                <Media mini p={x} />
                {x.video && <b>▶</b>}
              </a>
            ))}
          </div>
        ) : (
          <Empty title={tab === "Vídeos" ? "Sem vídeos" : "Sem publicações"} />
        )
      ) : (
        <section>
          {links
            .filter(
              (x: Row) => x[tab === "Seguidores" ? "target" : "actor"] === p.id,
            )
            .map((x: Row) => (
              <Person
                key={x.actor + x.target}
                p={c.player(tab === "Seguidores" ? x.actor : x.target)}
              />
            ))}
          {!(tab === "Seguidores" ? p.followers : p.following) && (
            <p>Nenhum atleta nesta lista.</p>
          )}
        </section>
      )}
    </>
  );
}
function TeamForm({ t = {} }: any) {
  const c = ctx();
  if (!t.id && !c.mine && c.plan === "FREE") return <Pro />;
  if (!t.id && c.mine)
    return (
      <Empty title="Você já faz parte de um time">
        <Person p={c.team(c.mine)} />
      </Empty>
    );
  return (
    <section>
      <h2>{t.id ? "Editar time" : "Criar time"}</h2>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          let d = form(e);
          c.run(async () => {
            d.badge = d.badge.size ? await upload(d.badge, c.uid) : t.badge;
            await rpc(t.id ? "edit" : "team", { ...d, team: t.id });
            go("/times/" + (t.slug || d.slug));
            c.tell("Time salvo.");
          });
        }}
      >
        <Field label="Nome oficial" name="name" v={t.name} />
        {!t.id && (
          <>
            <Field
              label="Endereço · letras minúsculas, números e hífen"
              pattern="[a-z0-9\-]{3,50}"
              name="slug"
            />
            <Field
              label="Modalidade"
              name="sport"
              items={sports}
              v={c.me.sport}
            />
          </>
        )}
        <Field
          label="Escudo · até 5 MB"
          name="badge"
          type="file"
          accept={imageTypes}
          optional={!!t.id}
        />
        <LocationFields p={t.id ? t : c.me} />
        <Submit>Salvar time</Submit>
      </form>
    </section>
  );
}
function ChallengeTeamModal({ t, h }: any) {
  const c = ctx();
  return (
    <details>
      <summary>{h ? "Contrapropor" : "Desafiar para jogo"}</summary>
      <h3>
        {c.team(c.mine)?.sport} · {t?.name || c.versus(h)}
      </h3>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const d = form(e);
          c.run(async () => {
            await rpc(h ? "Contrapropor" : "challenge", {
              ...d,
              team: c.mine,
              id: h?.id || t.id,
              starts: new Date(d.starts).toISOString(),
            });
            go("/desafios");
            c.tell("Proposta enviada.");
          });
        }}
      >
        <Field type="datetime-local" name="starts" label="Data e hora local" />
        <Field name="venue" label="Local ou quadra" v={h?.venue} />
        {!h && (
          <>
            <Field
              name="kind"
              label="Tipo"
              items={["Amistoso", "Treino", "Copa"]}
            />
            <textarea name="notes" placeholder="Regras e observações" />
          </>
        )}
        <Submit>Enviar proposta</Submit>
      </form>
    </details>
  );
}
function RoomLink({ type, id }: any) {
  let room = ctx().conversations?.find((x: Row) => x[type] === id);
  return room ? (
    <a className="btn" href={"/mensagens/" + room.id}>
      <MessagesSquare />
      Chat {type === "team" ? "do time" : "do jogo"}
    </a>
  ) : null;
}
function Team() {
  const c = ctx(),
    t = c.teams.find((x: Row) => x.slug === c.sub);
  if (!t) return <Empty title="Time não encontrado" />;
  const roster = c.members(t.id),
    admin = c.cap(t.id),
    others = c.athletes.filter(
      (p: Row) =>
        !c.current(p.id) &&
        !c.invitations?.some((x: Row) => x.team === t.id && x.player === p.id),
    );
  const change = (op: string, player?: string, role?: string) =>
    c.run(() => rpc(op, { player, team: t.id, role }));
  return (
    <>
      <section className="player">
        <div className="row">
          <Avatar p={t} />
          <div>
            <h1>{t.name}</h1>
            <p>
              {t.city} · {t.uf} · {t.sport}
            </p>
            {roster.some((m: Row) => marketUnlocked(c.player(m.player))) && (
              <b>
                {money(
                  roster.reduce(
                    (sum: number, m: Row) =>
                      sum +
                      (marketUnlocked(c.player(m.player))
                        ? Number(c.player(m.player).worth)
                        : 0),
                    0,
                  ),
                )}{" "}
                em valores de atletas Pro
              </b>
            )}
          </div>
        </div>
        <TeamFollow id={t.id} />
        <RoomLink type="team" id={t.id} />
        {(c.mine === t.id || c.plan === "ADM") && (
          <a className="btn green" href={"/painel/" + t.slug}>
            Painel do time <ArrowRight />
          </a>
        )}
        {c.mine === t.id && t.owner_id !== c.uid && (
          <button onClick={() => confirm("Sair do elenco?") && change("leave")}>
            Sair do time
          </button>
        )}
        {c.invitations?.some(
          (x: Row) => x.team === t.id && x.player === c.uid,
        ) &&
          !c.mine && (
            <a className="btn green" href="/propostas">
              Ver proposta recebida
            </a>
          )}
        {admin && (
          <button className="btn" onClick={() => c.switchProfile(t.id)}>
            Usar perfil do time
          </button>
        )}
        {c.mine !== t.id &&
          c.cap(c.mine) &&
          c.team(c.mine)?.sport === t.sport && <ChallengeTeamModal t={t} />}
      </section>
      {admin && (
        <section>
          <div className="row teamRecruitLinks">
            <a className="btn green" href="/jogadores?available=1">
              <Users size={18} /> Buscar jogadores
            </a>
            <a className="btn" href="/propostas">
              <Trophy size={18} /> Propostas
            </a>
          </div>
          <details>
            <summary>Editar dados do time</summary>
            <TeamForm t={t} />
          </details>
          {others.length > 0 ? (
            <OfferForm
              teamId={t.id}
              athletes={others.filter(
                (x: Row) => x.availability !== "Indisponível",
              )}
            />
          ) : (
            <p>Nenhum atleta livre para convidar.</p>
          )}
        </section>
      )}
      <section>
        <h2>Elenco · {roster.length}</h2>
        {roster.map((m: Row) => (
          <div key={m.id} className="spread line">
            <Person p={c.player(m.player)} />
            <span className="grade">{rating(m)}</span>
            {admin && m.player !== t.owner_id ? (
              <div className="row">
                <select
                  aria-label="Cargo"
                  value={m.role}
                  onChange={(e) => change("role", m.player, e.target.value)}
                >
                  {options(["Atleta", "Capitão", "Técnico"])}
                </select>
                <button
                  aria-label="Remover"
                  onClick={() =>
                    confirm("Retirar do elenco?") && change("remove", m.player)
                  }
                >
                  ×
                </button>
              </div>
            ) : (
              m.role
            )}
          </div>
        ))}
      </section>
      <TeamGallery id={t.id} />
      <Games teamId={t.id} />
    </>
  );
}
function Report({ m, h }: any) {
  const c = ctx(),
    roster = c.team_members.filter(
      (x: Row) =>
        [h.home, h.away].includes(x.team) &&
        x.joined <= h.starts &&
        (!x.left_at || x.left_at > h.starts),
    );
  return (
    <details>
      <summary>Registrar súmula</summary>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          let d = form(e);
          const stats = roster.map(({ player }: Row) => ({
            player,
            present: !!d[player],
            goals: +d[player + "g"],
            assists: +d[player + "a"],
            cards: +d[player + "c"],
            mvp: d.mvp === player,
          }));
          if (
            confirm("Finalizar partida? A súmula só pode ser enviada uma vez.")
          )
            c.run(() =>
              rpc("finish", { id: m.id, home: +d.home, away: +d.away, stats }),
            );
        }}
      >
        <div className="grid">
          {["home", "away"].map((x) => (
            <Field
              key={x}
              name={x}
              label={c.team(h[x]).name}
              type="number"
              min={0}
            />
          ))}
        </div>
        {roster.map(({ player, team }: Row) => (
          <div key={player} className="line">
            <b>
              {c.player(player)?.name} · {c.team(team).name}
            </b>
            <div className="row">
              <label>
                <input name={player} type="checkbox" defaultChecked />
                Presente
              </label>
              <label>
                <input type="radio" name="mvp" value={player} />
                MVP
              </label>
            </div>
            <div className="stats">
              {["Gols", "Assistências", "Cartões"].map((x, i) => (
                <Field
                  key={x}
                  name={player + "gac"[i]}
                  label={x}
                  type="number"
                  min={0}
                  v={0}
                />
              ))}
            </div>
          </div>
        ))}
        <Submit>Encerrar partida</Submit>
      </form>
    </details>
  );
}
function Games({ teamId }: any) {
  const c = ctx(),
    [filter, set] = state("Agenda");
  const all = c.team_challenges.filter(
    (h: Row) => !teamId || [h.home, h.away].includes(teamId),
  );
  const match = (h: Row) => c.matches.find((m: Row) => m.challenge === h.id);
  const list = all
    .filter((h: Row) =>
      filter === "Desafios"
        ? h.status !== "Aceito"
        : filter === "Resultados"
          ? match(h)?.finished
          : h.status === "Aceito" && !match(h)?.finished,
    )
    .sort(
      (a: Row, b: Row) =>
        a.starts.localeCompare(b.starts) * (filter === "Agenda" ? 1 : -1),
    );
  return (
    <>
      <div className="spread">
        <h2>Jogos</h2>
        <a href="/times" className="btn">
          Ver times ↗
        </a>
      </div>
      <div className="tabs">
        {["Agenda", "Desafios", "Resultados"].map((x) => (
          <button
            key={x}
            className={x === filter ? "on" : ""}
            onClick={() => set(x)}
          >
            {x}
          </button>
        ))}
      </div>
      {!list.length && (
        <Empty
          title={
            filter === "Agenda"
              ? "Sem jogos marcados"
              : filter === "Desafios"
                ? "Sem desafios"
                : "Sem resultados"
          }
        >
          Capitães podem desafiar times da mesma modalidade pelo perfil do
          adversário.
        </Empty>
      )}
      {list.map((h: Row) => {
        let m = match(h),
          past = all.filter(
            (v: Row) =>
              [h.home, h.away].includes(v.home) &&
              [h.home, h.away].includes(v.away) &&
              match(v)?.finished,
          );
        return (
          <section key={h.id}>
            <small>
              {h.kind} · {h.sport} · {date(h.starts)}
            </small>
            <h2>{c.versus(h)}</h2>
            <p>
              {h.venue} ·{" "}
              {m?.finished ? m.home_score + " × " + m.away_score : h.status}
            </p>
            <p>{h.notes}</p>
            {h.status === "Pendente" && (
              <p>Aguardando {c.team(h.turn)?.name}</p>
            )}
            {h.status === "Pendente" && c.cap(h.turn) && (
              <>
                <div className="row">
                  {["Aceitar", "Recusar"].map((op) => (
                    <button
                      key={op}
                      className="btn"
                      onClick={() =>
                        c.run(async () => {
                          await rpc(op, { id: h.id });
                          if (op === "Aceitar") set("Agenda");
                        })
                      }
                    >
                      {op}
                    </button>
                  ))}
                </div>
                <ChallengeTeamModal h={h} />
              </>
            )}
            {m && <RoomLink type="game" id={m.id} />}
            {m &&
              !m.finished &&
              new Date(h.starts) <= new Date() &&
              (c.cap(h.home) || c.cap(h.away)) && <Report m={m} h={h} />}
            {!!past.length && (
              <details>
                <summary>Confrontos diretos · {past.length}</summary>
                {past.map((v: Row) => (
                  <p key={v.id}>
                    {when(v.starts)} · {c.team(v.home).name}{" "}
                    {match(v).home_score} × {match(v).away_score}{" "}
                    {c.team(v.away).name}
                  </p>
                ))}
              </details>
            )}
          </section>
        );
      })}
    </>
  );
}
function Notices() {
  const c = ctx();
  return (
    <>
      <PushSettings uid={c.uid} />
      <div className="spread">
        <h1>Notificações</h1>
        <button
          onClick={() =>
            c.run(() =>
              read(
                db
                  .from("notifications")
                  .update({ seen: true })
                  .eq("target", c.uid),
              ),
            )
          }
        >
          Marcar como lidas
        </button>
      </div>
      {!c.notifications.length ? (
        <Empty title="Tudo em dia" />
      ) : (
        <section>
          {c.notifications.map((x: Row) => (
            <a key={x.id} className="item" href={x.path}>
              {!x.seen && "● "}
              {x.body}
              <small>{date(x.created)}</small>
            </a>
          ))}
        </section>
      )}
    </>
  );
}
function PrivateImage({ path }: any) {
  const resource = useRows(path, () =>
    read(db.storage.from("chat").download(path)),
  );
  const [url, setUrl] = state("");
  effect(() => {
    if (!(resource.value instanceof Blob)) {
      setUrl("");
      return;
    }
    const next = URL.createObjectURL(resource.value);
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [resource.value]);
  if (resource.error)
    return (
      <button type="button" onClick={resource.retry}>
        Recarregar anexo
      </button>
    );
  return url ? (
    <img alt="Anexo da conversa" src={url} />
  ) : (
    <small>Carregando anexo…</small>
  );
}
function Inbox() {
  const c = ctx(),
    id = c.sub,
    room = find(c.conversations, id),
    [rev, update] = state(0),
    [count, set] = state(60);
  const resource = useRows(
    [id, rev, count].join(),
    async () =>
      Promise.all([
        read(
          id
            ? db
                .from("messages")
                .select("*")
                .eq("room", id)
                .order("created", { ascending: false })
                .limit(count)
            : db
                .from("messages")
                .select("*")
                .order("created", { ascending: false })
                .limit(250),
        ),
        read(db.from("receipts").select("*")),
      ]),
    "inbox:" + (id || ""),
  );
  const data = resource.value;
  effect(() => {
    let ch = db.channel("inbox" + c.uid);
    for (const table of ["messages", "receipts"])
      ch = ch.on(
        "postgres_changes",
        { event: "*", schema: "public", table },
        () => update((x) => x + 1),
      );
    ch.subscribe();
    return () => {
      db.removeChannel(ch);
    };
  }, [c.uid, id]);
  const [messages = [], receipts = []] = data || [];
  const latest = messages[0]?.id;
  effect(() => {
    if (room && latest) {
      const mark = () => {
        if (!document.hidden) rpc("seen", { id }).catch(c.report);
      };
      mark();
      document.addEventListener("visibilitychange", mark);
      document.getElementById("send")?.scrollIntoView({ block: "nearest" });
      return () => document.removeEventListener("visibilitychange", mark);
    }
  }, [latest, room?.id]);
  const label = (r: Row) =>
    r.team
      ? c.team(r.team)?.name
      : r.game
        ? c.versus(find(c.team_challenges, find(c.matches, r.game)?.challenge))
        : c.player(r.a === c.uid ? r.b : r.a)?.name;
  if (resource.error)
    return (
      <ReadFailure
        title="Não foi possível carregar as mensagens"
        retry={resource.retry}
      />
    );
  if (!data) return <Loading />;
  if (id && !room)
    return (
      <Empty title="Conversa não encontrada">
        <a href="/mensagens">Ver minhas conversas</a>
      </Empty>
    );
  if (!room) {
    const last = (r: Row) => messages.find((x: Row) => x.room === r.id);
    return (
      <>
        <h1>Mensagens</h1>
        <a className="btn" href="/explorar">
          Iniciar conversa
        </a>
        {c.conversations.length ? (
          <section>
            {[...c.conversations]
              .sort((a, b) =>
                (last(b)?.created || "").localeCompare(last(a)?.created || ""),
              )
              .map((r: Row) => {
                const x = last(r),
                  seen =
                    receipts.find(
                      (v: Row) => v.actor === c.uid && v.room === r.id,
                    )?.seen || "";
                return (
                  <a key={r.id} className="item" href={"/mensagens/" + r.id}>
                    <div>
                      <strong>
                        {x && x.actor !== c.uid && x.created > seen ? "● " : ""}
                        {label(r)}
                      </strong>
                      <small>
                        {x
                          ? date(x.created) +
                            " · " +
                            (x.body?.slice(0, 40) || "Foto")
                          : "Nova conversa"}
                      </small>
                    </div>
                    <ChevronRight />
                  </a>
                );
              })}
          </section>
        ) : (
          <Empty title="Nenhuma conversa ainda" />
        )}
      </>
    );
  }
  return (
    <section>
      <a href="/mensagens">← Conversas</a>
      <h2>{label(room)}</h2>
      {messages.length === count && (
        <button onClick={() => set(count + 60)}>Anteriores</button>
      )}
      {!messages.length && <p>Envie a primeira mensagem.</p>}
      {[...messages].reverse().map((x) => {
        const self = x.actor === c.uid;
        return (
          <div className={"bubble " + (self ? "self" : "")} key={x.id}>
            {!self && <b>{c.player(x.actor)?.name}</b>}
            {x.media && <PrivateImage path={x.media} />}
            <div>
              {/^\/post\/[0-9a-f-]{36}$/.test(x.body || "") ? (
                <a className="sharedPost" href={x.body}>
                  🖼 Ver publicação compartilhada ↗
                </a>
              ) : (
                x.body
              )}
            </div>
            <small>
              {date(x.created)}{" "}
              {self &&
                (receipts.some(
                  (v: Row) =>
                    v.room === id && v.actor !== c.uid && v.seen >= x.created,
                ) ? (
                  <CheckCheck size={14} />
                ) : (
                  <Check size={14} />
                ))}
            </small>
          </div>
        );
      })}
      <form
        id="send"
        onSubmit={(e) => {
          e.preventDefault();
          const el = e.currentTarget,
            { file, body } = form(e);
          if (!file.size && !body.trim()) return;
          c.run(async () => {
            const media = file.size ? await upload(file, c.uid, id) : null;
            await read(
              db
                .from("messages")
                .insert({ actor: c.uid, room: id, body, media }),
            );
            el.reset();
            update((v) => v + 1);
          });
        }}
      >
        <div className="row">
          <input name="body" maxLength={3000} placeholder="Mensagem" />
          <button disabled={c.busy} className="btn green" aria-label="Enviar">
            <Send />
          </button>
        </div>
        <Field
          optional
          type="file"
          label="Anexar foto · até 5 MB"
          name="file"
          accept={imageTypes}
        />
      </form>
    </section>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
if ("serviceWorker" in navigator && import.meta.env.PROD)
  navigator.serviceWorker.register("/sw.js").catch(() => {
    /* The web app still works without offline caching. */
  });

const criteria = [
  "Técnica",
  "Tática",
  "Preparo físico",
  "Disciplina",
  "Jogo coletivo",
];
const rating = (m?: Row) =>
  m?.score == null
    ? "Sem avaliação"
    : Number(m.score).toFixed(1).replace(".", ",") + " / 10";
function AthleteInfo({ p, compact }: any) {
  const c = ctx(),
    m = c.current(p.id),
    t = c.team(m?.team);
  return (
    <div className="fact">
      {compact ? (
        <a href={t ? "/times/" + t.slug : "/times"}>
          <Shield size={16} />
          {t?.name || "Sem time"}
        </a>
      ) : (
        <div>
          <b>{p.pos}</b> · Preferencial
          {p.secondary.length > 0 && (
            <small>Também joga como {p.secondary.join(", ")}</small>
          )}
        </div>
      )}
      <div className="spread">
        <small>Nota do time</small>
        <span className="grade">{rating(m)}</span>
      </div>
      {!compact && m?.skills && (
        <details>
          <summary>Critérios da avaliação</summary>
          {criteria.map((x, i) => (
            <div key={x} className="spread">
              <span>{x}</span>
              <b>{m.skills[i]}/10</b>
            </div>
          ))}
        </details>
      )}
    </div>
  );
}
function until(m: Row) {
  if (!m.contract_until) return "Prazo não informado";
  const today = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "America/Sao_Paulo",
  }).format(new Date());
  return (
    (m.contract_until < today ? "Vencido em " : "Até ") +
    m.contract_until.split("-").reverse().join("/")
  );
}
// Mount this component only for a participant or a current captain.
function PrivateDeal({ m }: { m: Row }) {
  const c = ctx();
  const scope = "agreed-fee:" + c.uid + ":" + m.id;
  const resource = useRows(
    scope + ":" + c.revision,
    () =>
      read(
        db
          .from("agreed_fees")
          .select("fee_cents,terms,agreed_at")
          .eq("membership", m.id),
      ),
    scope,
  );
  const deal = resource.value?.[0];
  return (
    <div className="privateDeal" aria-label="Condições privadas do contrato">
      <div className="spread">
        <strong>Condições acertadas</strong>
        <small>Privado</small>
      </div>
      <small>Visível somente ao atleta e aos capitães do time.</small>
      {resource.error ? (
        <ReadFailure
          title="Não foi possível consultar o acordo"
          retry={resource.retry}
        />
      ) : !resource.value ? (
        <Loading />
      ) : !deal ? (
        <small>Nenhum cachê ou condição foi registrado neste vínculo.</small>
      ) : (
        <>
          <b>{feeLabel(deal.fee_cents)}</b>
          {deal.terms ? (
            <p className="dealTerms">{deal.terms}</p>
          ) : (
            <small>Sem condições adicionais.</small>
          )}
          {deal.agreed_at && <small>Aceito em {when(deal.agreed_at)}</small>}
          <small>
            O cachê da ficha pública pode mudar. Aqui fica registrado o acordo
            aceito, sem pagamento pelo aplicativo.
          </small>
        </>
      )}
    </div>
  );
}
function AuthorizedDeal({ m }: { m: Row }) {
  const c = ctx();
  return c.uid && (m.player === c.uid || c.cap(m.team)) ? (
    <PrivateDeal key={c.uid + ":" + m.id} m={m} />
  ) : null;
}
function Contract({ p }: any) {
  const c = ctx(),
    m = c.current(p.id);
  return (
    <div className="fact">
      <b>Contrato com o time</b>
      {m ? (
        <>
          <a href={"/times/" + c.team(m.team)?.slug}>
            {c.team(m.team)?.name} · {m.role}
          </a>
          <small>Entrada em {when(m.joined)}</small>
          <strong>{until(m)}</strong>
          <AuthorizedDeal m={m} />
        </>
      ) : (
        <small>Sem time · Nenhum contrato ativo</small>
      )}
    </div>
  );
}
const checkoutEndpoint = location.hostname.endsWith(".netlify.app")
  ? "/.netlify/functions/pro"
  : "/api/pro";
function Pro() {
  const c = ctx(),
    [enabled, setEnabled] = state<boolean | null>(null);
  effect(() => {
    fetch(checkoutEndpoint)
      .then((r) => r.json())
      .then((d) => setEnabled(!!d.enabled))
      .catch(() => setEnabled(false));
    if (location.search.includes("retorno")) {
      const t = setInterval(c.refresh, 5000);
      const end = setTimeout(() => clearInterval(t), 60000);
      return () => {
        clearInterval(t);
        clearTimeout(end);
      };
    }
  }, []);
  if (c.plan !== "FREE") return <ClubMenu />;
  return (
    <section className="pro">
      <small>JOGADOR PRO</small>
      <h1>Seu futebol no próximo nível</h1>
      <p>
        Construa sua reputação esportiva, mostre sua trajetória e tenha mais
        ferramentas para encontrar oportunidades.
      </p>
      <div className="proBenefits">
        <div>
          <Trophy size={22} />
          <b>Valor de mercado J$</b>
          <small>
            Acompanhe sua pontuação, evolução por partida e destaque no
            diretório.
          </small>
        </div>
        <div>
          <History size={22} />
          <b>Histórico de carreira</b>
          <small>
            Organize os clubes, temporadas, posições e seus resultados no
            futebol.
          </small>
        </div>
        <div>
          <Shield size={22} />
          <b>Gestão de times</b>
          <small>
            Crie um time, gerencie elenco, contratos, convites, jogos e
            avaliações.
          </small>
        </div>
      </div>
      <div>
        <h1>R$ 19,99</h1>
        <p>Pagamento único · Sem mensalidade</p>
      </div>
      {location.search.includes("retorno") && (
        <div>
          O acesso é liberado após a aprovação. Se já pagou, aguarde e confira o
          status antes de tentar novamente.
          <button className="btn" onClick={c.refresh}>
            Consultar acesso
          </button>
        </div>
      )}
      {enabled === null ? (
        <Loading />
      ) : enabled ? (
        <button
          className="btn green"
          disabled={c.busy}
          onClick={() =>
            c.run(async () => {
              const { data } = await db.auth.getSession();
              const res = await fetch(checkoutEndpoint, {
                method: "POST",
                headers: {
                  Authorization: "Bearer " + data.session?.access_token,
                },
              });
              const json = await res.json();
              if (!res.ok || !json.url)
                throw Error(
                  json.error || "Não foi possível abrir o pagamento.",
                );
              location.assign(json.url);
            })
          }
        >
          Pagar com Mercado Pago <ArrowUpRight />
        </button>
      ) : (
        <p role="status">
          Pagamento temporariamente indisponível. Tente novamente mais tarde.
        </p>
      )}
      <small>
        Atletas podem entrar por convite gratuitamente. A conta pode integrar um
        time por vez.
      </small>
    </section>
  );
}
function RecordEditor({ m, contract }: any) {
  const c = ctx(),
    [marks, change] = state<number[]>(m.skills || [5, 5, 5, 5, 5]),
    [expanded, setExpanded] = state(false);
  const can = contract
    ? c.cap(m.team)
    : m.player !== c.uid &&
      c.mine === m.team &&
      ["Técnico", "Capitão"].includes(c.current(c.uid)?.role);
  return (
    <details
      className="record"
      onToggle={(e) => setExpanded(e.currentTarget.open)}
    >
      <summary>
        {c.player(m.player)?.name} · {contract ? until(m) : rating(m)}
      </summary>
      {contract && expanded && <AuthorizedDeal m={m} />}
      {!can ? (
        <p>
          {!contract && m.player === c.uid
            ? "Você não pode se autoavaliar."
            : "Somente leitura."}
        </p>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const d = form(e);
            c.run(async () => {
              await read(
                db.rpc("club_record", {
                  membership: m.id,
                  kind: contract ? "contract" : "rate",
                  marks: contract ? null : marks,
                  until_date: contract ? d.end || null : null,
                }),
              );
              c.tell(contract ? "Contrato atualizado." : "Avaliação salva.");
            });
          }}
        >
          {contract ? (
            <>
              <small>
                Entrada em {when(m.joined)} · A data ficará visível na ficha.
                Deixe em branco para remover o prazo.
              </small>
              <Field
                label="Contrato até"
                name="end"
                type="date"
                optional
                v={m.contract_until || ""}
              />
            </>
          ) : (
            <>
              {criteria.map((x, i) => (
                <label key={x}>
                  {x} · {marks[i]}/10
                  <input
                    type="range"
                    min={0}
                    max={10}
                    step={1}
                    value={marks[i]}
                    onChange={(e) =>
                      change(
                        marks.map((v, j) => (j === i ? +e.target.value : v)),
                      )
                    }
                  />
                </label>
              ))}
              <b>
                Média ·{" "}
                {rating({ score: marks.reduce((a, b) => a + b, 0) / 5 })}
              </b>
              <small>A avaliação do time ficará visível no perfil.</small>
            </>
          )}
          <Submit>{contract ? "Salvar contrato" : "Salvar avaliação"}</Submit>
        </form>
      )}
    </details>
  );
}
function BiaAdmin() {
  const c = ctx();
  const [config, setConfig] = state<Row | null>(null),
    [enabled, setEnabled] = state(false),
    [interval, setIntervalValue] = state(24),
    [unit, setUnit] = state("hours"),
    [count, setCount] = state(3),
    [randomText, setRandomText] = state(false),
    [captions, setCaptions] = state(""),
    [media, setMedia] = state("photo"),
    [busy, setBusy] = state(false),
    [notice, setNotice] = state(""),
    [error, setError] = state(false),
    [confirmClear, setConfirmClear] = state(false),
    [postRefresh, setPostRefresh] = state(0);
  const actionRef = React.useRef(false);
  const messages = captions
    .split("\n")
    .map((x) => x.trim())
    .filter(Boolean);
  const intervalMinutes = interval * (unit === "hours" ? 60 : 1);
  const unique = new Set(
    messages.map((x) => x.replace(/\s+/g, " ").toLocaleLowerCase("pt-BR")),
  ).size;
  const validManual =
    messages.length >= count &&
    messages.length <= 12 &&
    unique === messages.length &&
    messages.every((x) => x.length <= 1000);
  const remaining = config
    ? Math.max(0, config.post_count - config.published_count)
    : 0;
  function loadConfig(row: Row) {
    if (!row) throw Error("Configuração indisponível");
    setConfig(row);
    setEnabled(row.enabled);
    setUnit(row.interval_minutes % 60 === 0 ? "hours" : "minutes");
    setIntervalValue(
      row.interval_minutes % 60 === 0
        ? row.interval_minutes / 60
        : row.interval_minutes,
    );
    setCount(row.post_count);
    setRandomText(row.random_text);
    setCaptions(row.captions.join("\n"));
    setMedia(row.media_kind);
  }
  effect(() => {
    if (c.plan !== "ADM") return;
    let active = true;
    read(db.rpc("bia_campaign_admin", { p_action: "read" }))
      .then((row) => {
        if (active) loadConfig(row);
      })
      .catch(() => {
        if (active) setError(true);
      });
    // Refresh only saved status; do not overwrite unsaved form edits.
    const timer = setInterval(() => {
      if (!actionRef.current)
        read(db.rpc("bia_campaign_admin", { p_action: "read" }))
          .then((row) => {
            if (active && row && !actionRef.current) setConfig(row);
          })
          .catch(() => {});
    }, 30000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [c.uid, c.plan]);
  async function act(action: string) {
    if (actionRef.current || c.plan !== "ADM") return;
    actionRef.current = true;
    setBusy(true);
    setNotice("");
    try {
      if (action === "save") {
        if (
          !Number.isInteger(intervalMinutes) ||
          intervalMinutes < 5 ||
          intervalMinutes > 10080 ||
          !Number.isInteger(count) ||
          count < 1 ||
          count > 100
        )
          throw Error(
            "Escolha de 1 a 100 publicações e intervalo de 5 minutos a 7 dias.",
          );
        if (!randomText && !validManual)
          throw Error(
            "Informe legendas diferentes, uma por publicação (até 12).",
          );
        if (randomText && count > (config?.random_remaining || 0))
          throw Error("Não há textos inéditos suficientes.");
      }
      const row = await read(
        db.rpc(
          "bia_campaign_admin",
          action === "save"
            ? {
                p_action: action,
                p_enabled: enabled,
                p_interval_minutes: intervalMinutes,
                p_post_count: count,
                p_random_text: randomText,
                p_captions: randomText ? null : messages,
                p_media_kind: media,
              }
            : { p_action: action },
        ),
      );
      loadConfig(row);
      if (action === "publish" || action === "clear")
        setPostRefresh((n) => n + 1);
      setNotice(
        action === "save"
          ? "Configuração salva."
          : action === "publish"
            ? row.manual_success
              ? "Publicação de teste criada!"
              : "Textos inéditos esgotados; não houve publicação."
            : action === "pause"
              ? "Campanha pausada."
              : action === "resume"
                ? "Campanha retomada."
                : "Testes da Bia apagados e automação desativada.",
      );
      setConfirmClear(false);
    } catch (e: any) {
      setNotice(e?.message || "Não foi possível concluir a ação.");
    } finally {
      actionRef.current = false;
      setBusy(false);
    }
  }
  if (c.plan !== "ADM") return null;
  const stateLabel = config?.enabled
    ? "Ativa"
    : config?.stop_reason === "quota"
      ? "Concluída"
      : config?.stop_reason === "exhausted"
        ? "Textos inéditos esgotados"
        : "Desativada";
  return (
    <section className="biaAdmin">
      <div className="row">
        <img src="/campo/bia.webp" alt="" />
        <div>
          <h2>Bia IA · Conteúdo de teste</h2>
          <small>Personagem virtual, sem conta real</small>
        </div>
      </div>
      {error ? (
        <p role="alert">
          Automação indisponível. Aplique a migração 010 antes de gerenciar a
          Bia.
        </p>
      ) : !config ? (
        <Loading />
      ) : (
        <>
          <p>
            Crie uma campanha com quantidade e intervalo definidos. As
            publicações são marcadas como teste e não usam créditos de IA.
          </p>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void act("save");
            }}
          >
            <label className="row">
              <input
                type="checkbox"
                checked={enabled}
                onChange={(e) => setEnabled(e.target.checked)}
              />{" "}
              Ativar postagem automática
            </label>
            <label>
              Quantidade de publicações
              <input
                type="number"
                required
                min={1}
                max={100}
                step={1}
                value={count}
                onChange={(e) => setCount(Number(e.target.value))}
              />
            </label>
            <label>
              Intervalo
              <input
                aria-label="Intervalo"
                type="number"
                min={unit === "hours" ? 1 : 5}
                max={unit === "hours" ? 168 : 10080}
                step={1}
                required
                value={interval}
                onChange={(e) => setIntervalValue(Number(e.target.value))}
              />
            </label>
            <label>
              Unidade do intervalo
              <select
                value={unit}
                onChange={(e) => {
                  const next = e.target.value;
                  setUnit(next);
                  setIntervalValue(
                    next === "minutes"
                      ? Math.max(5, interval * 60)
                      : Math.max(1, Math.ceil(interval / 60)),
                  );
                }}
              >
                <option value="minutes">Minutos</option>
                <option value="hours">Horas</option>
              </select>
            </label>
            <label>
              Mídia
              <select aria-label="Mídia" value={media} onChange={(e) => setMedia(e.target.value)}>
                <option value="photo">Foto da Bia</option>
                <option value="video">Vídeo de apresentação da Bia</option>
              </select>
            </label>
            <label className="row">
              <input
                type="checkbox"
                checked={randomText}
                onChange={(e) => setRandomText(e.target.checked)}
              />{" "}
              Texto aleatório, sem repetir
            </label>
            {randomText ? (
              <small>
                {config.random_remaining} combinações inéditas disponíveis. O
                conteúdo tem dicas de futebol e do Jogador.
              </small>
            ) : (
              <>
                <label>
                  Legendas (uma por linha, máximo 12)
                  <textarea
                    rows={6}
                    value={captions}
                    onChange={(e) => setCaptions(e.target.value)}
                    required
                    maxLength={12012}
                  />
                </label>
                {!validManual && (
                  <small role="alert">
                    Adicione uma legenda diferente para cada publicação (máximo
                    12).
                  </small>
                )}
              </>
            )}
            <button
              type="submit"
              className="btn green"
              disabled={
                busy ||
                (!randomText && !validManual) ||
                (randomText && count > config.random_remaining)
              }
            >
              Salvar configuração
            </button>
            <small>
              Salvar inicia uma nova campanha com os parâmetros acima. Use
              Pausar ou Retomar para manter a contagem da campanha atual.
            </small>
          </form>
          <details>
            <summary>
              {randomText
                ? "Exemplo de texto aleatório"
                : "Prévia da primeira legenda"}
            </summary>
            <article className="guide">
              <div className="row">
                <img src="/campo/bia.webp" alt="" />
                <div>
                  <b>Bia Reis</b>
                  <small>Personagem IA · Publicação de teste</small>
                </div>
              </div>
              {media === "video" ? (
                <video
                  aria-label="Apresentação narrada da Bia (prévia)"
                  src="/campo/bia-intro.mp4"
                  controls
                  playsInline
                  preload="none"
                  poster="/campo/bia.webp"
                />
              ) : (
                <img
                  className="biaPostPhoto"
                  src="/campo/bia.webp"
                  alt="Bia Reis"
                />
              )}
              <div className="guideText">
                <p>
                  {randomText
                    ? config.preview_caption || "Sem textos inéditos."
                    : messages[0] || "Escreva uma legenda para testar."}
                </p>
              </div>
            </article>
          </details>
          <small role="status">
            Status salvo: {stateLabel}. Publicadas: {config.published_count} de{" "}
            {config.post_count}. Restam: {remaining}. Próxima:{" "}
            {config.next_run
              ? new Date(config.next_run).toLocaleString("pt-BR")
              : "Sem agenda"}
            . Última automática:{" "}
            {config.last_run
              ? new Date(config.last_run).toLocaleString("pt-BR")
              : "Nenhuma"}
            .
          </small>
          <small>
            A tarefa Cron verifica a cada 5 minutos. Teste manual usa a
            configuração salva e não altera a quantidade, o horário ou a
            ativação da campanha.
          </small>
          <div className="row">
            {config.enabled ? (
              <button
                className="btn"
                disabled={busy}
                onClick={() => act("pause")}
              >
                Pausar campanha
              </button>
            ) : (
              <button
                className="btn"
                disabled={busy || remaining === 0}
                onClick={() => act("resume")}
              >
                Retomar campanha
              </button>
            )}
            <button
              className="btn"
              type="button"
              disabled={
                busy || (config.random_text && config.random_remaining === 0)
              }
              onClick={() => act("publish")}
            >
              Publicar teste agora
            </button>
            <button
              className="btn"
              type="button"
              disabled={busy}
              onClick={() => setConfirmClear(true)}
            >
              Limpar testes
            </button>
          </div>
          {confirmClear && (
            <div role="alert">
              <p>
                Remover todas as publicações de teste da Bia e desligar o
                agendamento? O histórico de textos inéditos e os posts dos
                atletas não serão alterados.
              </p>
              <button disabled={busy} onClick={() => act("clear")}>
                Confirmar limpeza
              </button>{" "}
              <button onClick={() => setConfirmClear(false)}>Cancelar</button>
            </div>
          )}
          {notice && <p role="status">{notice}</p>}
          <details>
            <summary>Gerenciar publicações da Bia</summary>
            <p>
              Exclua publicações individualmente, sem alterar a campanha ou o
              histórico de textos.
            </p>
            <BiaTestFeed manage refresh={postRefresh} />
          </details>
        </>
      )}
    </section>
  );
}
function ClubMenu() {
  const c = ctx(),
    adm = c.plan === "ADM",
    systemAdmin = adm && !c.sub && !c.teamProfile,
    mine = c.team(c.mine),
    [tab, choose] = state("Elenco");
  const t = c.sub
    ? c.teams.find(
        (x: Row) => x.slug === c.sub && (adm || c.cap(x.id) || x.id === c.mine),
      )
    : c.teamProfile || mine;
  if (!adm && !t && c.plan === "FREE") return <Pro />;
  return (
    <>
      <section className="pro">
        <small>
          {adm
            ? "ADMINISTRAÇÃO · ACESSO GRATUITO"
            : c.plan === "PRO"
              ? "JOGADOR PRO · ATIVO"
              : "ÁREA DO TIME"}
        </small>
        <h1>{t?.name || "Painel do time"}</h1>
        {adm && (
          <select
            aria-label="Ver painel do time"
            value={t?.slug || ""}
            onChange={(e) => go("/painel/" + e.target.value)}
          >
            <option value="">Selecione um time</option>
            {c.teams.map((x: Row) => (
              <option value={x.slug} key={x.id}>
                {x.name}
              </option>
            ))}
          </select>
        )}
        <div className="row">
          {!mine && (
            <a className="btn green" href="/times/novo">
              + Criar time
            </a>
          )}
          {t && (
            <a className="btn green" href={"/times/" + t.slug}>
              Perfil e elenco <ArrowRight />
            </a>
          )}
          <a href="/times">Ver times</a>
        </div>
      </section>
      <div className="tabs clubtabs">
        {[
          "Elenco",
          "Avaliações",
          "Contratos",
          "Jogos",
          "Gestão",
          ...(systemAdmin ? ["Bia IA"] : []),
        ].map((x) => (
          <button
            className={tab === x ? "on" : ""}
            key={x}
            onClick={() => choose(x)}
          >
            {x}
          </button>
        ))}
      </div>
      {tab === "Bia IA" && systemAdmin ? (
        <BiaAdmin />
      ) : tab === "Jogos" ? (
        <Games teamId={t?.id} />
      ) : !t ? (
        <Empty title={tab === "Gestão" ? "Crie seu time para começar" : tab}>
          <p>
            Crie {adm ? "ou selecione " : ""}um time para ver os dados do
            elenco.
          </p>
        </Empty>
      ) : tab === "Gestão" ? (
        <section>
          <h2>Gestão do time</h2>
          <p>
            O capitão pode editar o escudo, convidar atletas e administrar os
            cargos pelo perfil do time.
          </p>
          <a href={"/times/" + t.slug} className="btn">
            Abrir perfil
          </a>
          {c.cap(t.id) && <TeamForm t={t} />}
        </section>
      ) : (
        <section>
          <h2>{tab}</h2>
          {tab === "Avaliações" && (
            <small>
              Capitães e técnicos avaliam os demais atletas. A nota do time é a
              média dos cinco critérios.
            </small>
          )}
          {tab === "Contratos" && (
            <small>
              O capitão registra a data final. O vencimento não remove o atleta
              do elenco.
            </small>
          )}
          {c.members(t.id).map((m: Row) =>
            tab === "Elenco" ? (
              <div className="spread line" key={m.id}>
                <Person p={c.player(m.player)} />
                <span>{m.role}</span>
              </div>
            ) : (
              <RecordEditor
                key={m.id + tab}
                m={m}
                contract={tab === "Contratos"}
              />
            ),
          )}
        </section>
      )}
    </>
  );
}

function OfferForm({ teamId, athletes }: { teamId: string; athletes: Row[] }) {
  const c = ctx();
  const [selected, select] = state(athletes[0]?.id || "");
  const p = athletes.find((x) => x.id === selected);
  if (!athletes.length) return <p>Nenhum atleta disponível.</p>;
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const d = form(e);
        if (!p) return;
        c.run(async () => {
          await rpc("invite", {
            team: teamId,
            player: p.id,
            fee: p.fee_cents ?? null,
            until: d.until,
            terms: d.terms,
          });
          c.tell("Proposta enviada");
        });
      }}
    >
      <h3>Propor contratação</h3>
      <label>
        Atleta
        <select
          required
          value={selected}
          onChange={(e) => select(e.target.value)}
        >
          {athletes.map((x) => (
            <option key={x.id} value={x.id}>
              @{x.username}
            </option>
          ))}
        </select>
      </label>
      <b>{feeLabel(p?.fee_cents)}</b>
      <Field
        name="until"
        label="Contrato até"
        type="date"
        min={new Intl.DateTimeFormat("sv-SE", {
          timeZone: "America/Sao_Paulo",
        }).format(new Date())}
      />
      <textarea
        name="terms"
        maxLength={500}
        placeholder="Condições, jogos e pagamento combinado"
      />
      <small>O pagamento é combinado diretamente entre atleta e time.</small>
      <Submit>Enviar proposta</Submit>
    </form>
  );
}
function Offers() {
  const c = ctx();
  return (
    <>
      <h1>Propostas</h1>
      {!(c.invitations || []).length && (
        <Empty title="Nenhuma proposta no momento" />
      )}
      {(c.invitations || []).map((x: Row) => {
        const received = x.player === c.uid;
        return (
          <section key={x.team + x.player}>
            <Person p={received ? c.team(x.team) : c.player(x.player)} />
            <p>
              <strong>{feeLabel(x.fee_cents)}</strong>
            </p>
            {x.offered_until && (
              <p>
                Contrato até {x.offered_until.split("-").reverse().join("/")}
              </p>
            )}
            {x.terms && <p>{x.terms}</p>}
            <div className="row">
              {received ? (
                <>
                  <button
                    className="btn green"
                    disabled={!!c.mine || c.busy}
                    onClick={() => c.run(() => rpc("join", { team: x.team }))}
                  >
                    Aceitar proposta
                  </button>
                  <button
                    className="btn"
                    onClick={() =>
                      c.run(() => rpc("decline", { team: x.team }))
                    }
                  >
                    Recusar
                  </button>
                </>
              ) : (
                <button
                  className="btn"
                  onClick={() =>
                    c.run(() =>
                      rpc("withdraw", { team: x.team, player: x.player }),
                    )
                  }
                >
                  Retirar proposta
                </button>
              )}
            </div>
          </section>
        );
      })}
    </>
  );
}
function TeamGallery({ id }: { id: string }) {
  const c = ctx();
  const resource = useRows(
    id + ":" + c.revision,
    () =>
      read(
        db
          .from("posts")
          .select("*")
          .eq("publisher", id)
          .order("created", { ascending: false }),
      ),
    "gallery:" + id,
  );
  const posts = resource.value;
  return (
    <section>
      <div className="spread">
        <h2>Publicações do time</h2>
        {c.cap(id) && (
          <button
            className="btn"
            onClick={() => {
              c.switchProfile(id);
              go("/postar");
            }}
          >
            Publicar
          </button>
        )}
      </div>
      {resource.error ? (
        <ReadFailure
          title="Não foi possível carregar as publicações do time"
          retry={resource.retry}
        />
      ) : !posts ? (
        <Loading />
      ) : posts.length ? (
        <div className="gallery">
          {posts.map((x: Row) => (
            <a key={x.id} href={"/post/" + x.id}>
              <Media mini p={x} />
            </a>
          ))}
        </div>
      ) : (
        <p>Nenhuma publicação do clube.</p>
      )}
    </section>
  );
}

// Older installations have personal follows only until migration 004.
async function teamFollowers(request: any) {
  const { data, error } = await request;
  if (error?.code === "PGRST205") return false;
  if (error) throw error;
  return data;
}
function TeamFollow({ id }: { id: string }) {
  const c = ctx();
  const resource = useRows(
    id + ":" + c.revision,
    () => teamFollowers(db.from("team_follows").select("actor").eq("team", id)),
    "follows:" + id,
  );
  const follows = resource.value;
  if (follows === false) return null;
  if (resource.error)
    return (
      <ReadFailure
        title="Não foi possível carregar seguidores"
        retry={resource.retry}
      />
    );
  const on = follows?.some((x: Row) => x.actor === c.uid);
  return (
    <div className="spread line">
      <b>
        {follows === null
          ? "Carregando seguidores…"
          : follows.length + " seguidores"}
      </b>
      <button
        className={"btn " + (on ? "" : "green")}
        disabled={resource.loading || c.busy}
        onClick={() => toggle("team_follows", "team", id, c, !!on)}
      >
        {on ? "Seguindo" : "+ Seguir time"}
      </button>
    </div>
  );
}
