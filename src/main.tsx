import { Photo, type Crop } from "./Photo";
import React, {
  useState as state,
  useEffect as effect,
  createContext,
  useContext,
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
} from "lucide-react";
import {
  LineChart,
  Line,
  Tooltip,
  ResponsiveContainer,
  XAxis,
  YAxis,
} from "recharts";
import {
  db,
  go,
  read,
  rpc,
  form,
  pic,
  upload,
  loadAll,
  sports,
  positions,
  states,
  profile,
  date,
  href,
  type Row,
} from "./core";
import "./style.css";
const C = createContext<Row>({});
const ctx = () => useContext(C);
const find = (list: Row[], id: string) => list?.find((x) => x.id === id);
const options = (xs: string[]) => xs.map((x) => <option key={x}>{x}</option>);
const money = (x: number) => "J$ " + Number(x).toLocaleString("pt-BR");
const when = (s: string) => new Date(s).toLocaleDateString("pt-BR");
const navigate = (e: any) => {
  const a = e.target.closest("a");
  if (a && a.origin === location.origin && !e.ctrlKey && !e.metaKey) {
    e.preventDefault();
    go(a.pathname + a.search);
  }
};
function useRows(key: string, fn: () => Promise<any>) {
  const [value, set] = state<any>(null),
    { report } = ctx();
  effect(() => {
    let active = true;
    fn()
      .then((d) => active && set(d))
      .catch((e) => {
        if (active) {
          report(e);
          set([]);
        }
      });
    return () => {
      active = false;
    };
  }, [key]);
  return value;
}
function App() {
  const [session, setSession] = state<any>(undefined),
    [url, setUrl] = state(location.pathname + location.search),
    [data, setData] = state<Row>({}),
    [revision, rev] = state(0),
    [msg, tell] = state(""),
    [busy, setBusy] = state(false),
    [fault, fail] = state(false);
  const uid = session?.user.id || "",
    refresh = () => rev((x) => x + 1);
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
    if (session === undefined) return;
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
  }, [uid, revision, session === undefined]);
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
  async function run(fn: () => Promise<any>) {
    if (busy) return;
    setBusy(true);
    tell("");
    try {
      await fn();
      refresh();
    } catch (e) {
      report(e);
    } finally {
      setBusy(false);
    }
  }
  const path = url.split("?")[0],
    [, page, sub] = path.split("/"),
    player = (id: string) => find(data.athletes, id),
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
  const versus = (h: Row) => team(h.home)?.name + " × " + team(h.away)?.name;
  const requireUser = () => {
    if (!me) go("/entrar");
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
    refresh,
    run,
    report,
    busy,
    tell,
    revision,
    requireUser,
  };
  const links = [
    ["", "Início", Home],
    ["explorar", "Explorar", Compass],
    ["times", "Times", Shield],
    ["desafios", "Jogos", CalendarDays],
    ["mensagens", "Mensagens", MessagesSquare],
    ["salvos", "Salvos", Bookmark],
  ];
  const guest =
    [
      "",
      "explorar",
      "atleta",
      "times",
      "post",
      "entrar",
      "cadastro",
      "desafios",
    ].includes(page) && path != "/times/novo";
  const ready = data.uid === uid && session !== undefined;
  const content = !ready ? (
    fault ? (
      <button onClick={refresh}>Tentar novamente</button>
    ) : (
      <Loading />
    )
  ) : page === "senha" && uid ? (
    <Auth />
  ) : (uid && !me) || (uid && page === "editar") ? (
    <Onboarding />
  ) : !uid && (!guest || ["entrar", "cadastro"].includes(page)) ? (
    <Auth />
  ) : page === "pro" || page === "painel" ? (
    <ClubMenu />
  ) : page === "atleta" ? (
    <Player />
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
              <a href="/explorar" className="round">
                <Search />
              </a>
              {me ? (
                <>
                  <a href="/avisos" className="round">
                    <Bell />
                    {data.notifications?.some((x: Row) => !x.seen) && <i />}
                  </a>
                  <a href={href(me)}>
                    <Avatar p={me} />
                  </a>
                </>
              ) : (
                <>
                  <a href="/entrar">Entrar</a>
                  <a href="/cadastro" className="btn green">
                    Criar conta <ArrowUpRight size={16} />
                  </a>
                </>
              )}
            </div>
          </div>
        </header>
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
                <button onClick={() => run(() => read(db.auth.signOut()))}>
                  <LogOut /> Sair
                </button>
              </>
            )}
          </nav>
          <main key={url}>{content}</main>
          <aside>
            {me ? (
              <section>
                <Person p={me} />
                <AthleteInfo p={me} compact />
                <h2>{money(me.worth)}</h2>
                <a href={href(me)}>Ver ficha completa ↗</a>
              </section>
            ) : (
              <section className="join">
                <div className="tile">
                  <Trophy />
                </div>
                <h2>Seu perfil de atleta</h2>
                <p>
                  Registre seus jogos, acompanhe seu valor de mercado e mostre
                  seus lances.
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
            links[1],
            ["postar", "Publicar", Plus],
            links[2],
            links[4],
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
  return p ? (
    <img className="avatar" src={pic(p.photo || p.badge)} alt={p.name} />
  ) : null;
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
  const { run, tell, page } = ctx(),
    signup = page === "cadastro",
    reset = page === "senha";
  const [forgot, set] = state(false),
    [sent, done] = state(false);
  if (sent)
    return (
      <Empty title="Confira seu e-mail">
        Abra o link enviado para continuar. <a href="/entrar">Entrar</a>
      </Empty>
    );
  return (
    <section>
      <h1>
        {reset
          ? "Nova senha"
          : forgot
            ? "Recuperar acesso"
            : signup
              ? "Crie sua conta"
              : "Entre no Jogador"}
      </h1>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const { email, password } = form(e);
          run(async () => {
            if (forgot) {
              await read(db.auth.resetPasswordForEmail(email));
              done(true);
              return;
            }
            if (reset) {
              await read(db.auth.updateUser({ password }));
              tell("Senha atualizada.");
              go("/");
              return;
            }
            const d = await read(
              signup
                ? db.auth.signUp({ email, password })
                : db.auth.signInWithPassword({ email, password }),
            );
            if (d.session) go("/");
            else done(true);
          });
        }}
      >
        {!reset && <Field label="E-mail" name="email" type="email" />}
        {!forgot && (
          <Field
            name="password"
            type="password"
            label="Senha · mínimo de 8 caracteres"
            minLength={8}
          />
        )}
        <Submit>
          {reset
            ? "Salvar"
            : forgot
              ? "Enviar link"
              : signup
                ? "Cadastrar"
                : "Entrar"}
        </Submit>
      </form>
      {!reset && (
        <div className="spread">
          <a href={signup ? "/entrar" : "/cadastro"}>
            {signup ? "Já tenho conta" : "Criar conta"}
          </a>
          {!signup && (
            <button onClick={() => set(!forgot)}>
              {forgot ? "Voltar" : "Esqueci a senha"}
            </button>
          )}
        </div>
      )}
    </section>
  );
}
const imageTypes = "image/png,image/jpeg,image/webp";
function LocationFields({ p }: any) {
  return (
    <div className="grid">
      <Field label="Cidade" name="city" v={p.city} />
      <Field label="UF" items={states} name="uf" v={p.uf || "SP"} />
    </div>
  );
}
function Onboarding() {
  const { uid, run, me = {}, refresh } = ctx();
  const output = React.useRef<Crop>(async () => undefined);
  const [preferred, prefer] = state(
    positions.includes(me.pos) ? me.pos : positions[0],
  );
  const [extra, selectExtra] = state<string[]>(
    (me.secondary || []).filter((x: string) => positions.includes(x)),
  );
  return (
    <section>
      <h1>Ficha de atleta</h1>
      <p>Esses dados e sua foto serão públicos.</p>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          let f = form(e),
            sec = new FormData(e.currentTarget).getAll("secondary");
          run(async () => {
            const result = profile.safeParse(f);
            if (!result.success) throw Error(result.error.issues[0].message);
            const cropped = await output.current();
            const photo = cropped ? await upload(cropped, uid) : me.photo;
            await read(
              db.from("profiles").upsert({
                ...result.data,
                id: uid,
                photo,
                secondary: sec.filter((x) => x !== f.pos),
              }),
            );
            refresh();
            go("/atleta/" + f.username);
          });
        }}
      >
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
        <Field
          label="Disponibilidade"
          name="availability"
          items={["Disponível", "Buscando time", "Indisponível"]}
          v={me.availability}
        />
        <Submit>Salvar perfil</Submit>
      </form>
      <button onClick={() => db.auth.signOut()}>Sair</button>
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
function Explore({ clubs = false }) {
  const { athletes, teams, plan, mine } = ctx(),
    [q, set] = state(""),
    [isTeam, choose] = state(clubs);
  const list = (isTeam ? teams : athletes).filter((x: Row) =>
    [x.name, x.username, x.sport, x.city, x.pos, ...(x.secondary || [])]
      .join(" ")
      .toLowerCase()
      .includes(q.toLowerCase()),
  );
  return (
    <>
      <div className="spread">
        <h1>{clubs ? "Times" : "Explorar"}</h1>
        <a href="/painel" className="btn dark">
          {plan === "ADM" ? "Painel ADM" : mine ? "Meu time" : "+ Criar time"}
        </a>
      </div>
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
        <a href="/desafios">Jogos</a>
      </div>
      {list.length ? (
        <section>
          {list.map((p: Row) => (
            <div className="spread line" key={p.id}>
              <Person p={p} />
              {!isTeam && <FollowButton p={p} />}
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
    c.run(() =>
      read(
        on
          ? db.from(table).delete().eq("actor", c.uid).eq(col, id)
          : db.from(table).insert({ actor: c.uid, [col]: id }),
      ),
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
        if (x.isIntersecting && x.intersectionRatio >= 0.55)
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
function PostForm() {
  const c = ctx(),
    [file, select] = state<File>(),
    [url, set] = state("");
  effect(() => {
    if (!file) return;
    let src = URL.createObjectURL(file);
    set(src);
    return () => URL.revokeObjectURL(src);
  }, [file]);
  const games = c.matches.flatMap((m: Row) => {
    let h = find(c.team_challenges, m.challenge)!;
    return [h.home, h.away].includes(c.mine)
      ? [{ id: m.id, name: c.versus(h) + " · " + when(h.starts) }]
      : [];
  });
  return (
    <section>
      <h1>Publicar lance</h1>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const { file, caption, team, game, sport, pos } = form(e);
          c.run(async () => {
            const media = await upload(file, c.uid, "", true);
            await read(
              db.from("posts").insert({
                actor: c.uid,
                media,
                video: file.type.startsWith("video"),
                caption,
                team: team || null,
                game: game || null,
                sport,
                pos,
              }),
            );
            go("/");
          });
        }}
      >
        <Field
          name="file"
          label="Foto ou vídeo · até 40 MB e 90 s"
          type="file"
          accept={imageTypes + ",video/mp4,video/webm"}
          onChange={(e: any) => select(e.target.files[0])}
        />
        {url &&
          (file?.type.startsWith("video") ? (
            <video controls src={url} />
          ) : (
            <img src={url} alt="Prévia" />
          ))}
        <textarea
          name="caption"
          placeholder="Conte a história desse lance…"
          maxLength={2000}
        />
        <div className="grid">
          <Field
            name="sport"
            label="Modalidade"
            items={sports}
            v={c.me.sport}
          />
          <Field name="pos" label="Posição" items={positions} v={c.me.pos} />
        </div>
        {c.mine && (
          <Field
            name="team"
            label="Marcar time"
            items={[c.team(c.mine)]}
            optional
          />
        )}
        {games.length > 0 && (
          <Field name="game" label="Partida" items={games} optional />
        )}
        <Submit>Publicar</Submit>
      </form>
    </section>
  );
}
function MediaFeed({ post: p }: any) {
  const c = ctx(),
    [open, set] = state(c.page === "post"),
    likes = p.post_likes,
    comments = p.post_comments,
    saved = c.saves?.some((x: Row) => x.post === p.id),
    liked = likes.some((x: Row) => x.actor === c.uid),
    game = find(c.matches, p.game),
    h = find(c.team_challenges, game?.challenge);
  return (
    <section className="post">
      <div className="spread">
        <Person p={c.player(p.actor)} />
        <small>{date(p.created)}</small>
      </div>
      <Media p={p} />
      <div className="row tools">
        <button
          aria-label="Curtir"
          onClick={() => toggle("post_likes", "post", p.id, c, liked)}
        >
          <Heart fill={liked ? "#eb543a" : "none"} />
          {likes.length}
        </button>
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
        <button
          aria-label="Salvar"
          onClick={() => toggle("saves", "post", p.id, c, saved)}
        >
          <Bookmark fill={saved ? "currentColor" : "none"} />
        </button>
      </div>
      <p>{p.caption}</p>
      <small>
        {p.sport} · {p.pos}{" "}
        {p.team && (
          <a href={"/times/" + c.team(p.team)?.slug}>{c.team(p.team)?.name}</a>
        )}{" "}
        {h && <a href="/desafios">{c.versus(h)}</a>}
      </small>
      {open && (
        <>
          <div>
            {comments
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
                });
            }}
          >
            <input
              name="body"
              maxLength={600}
              required
              placeholder="Comente o lance"
            />
            <button aria-label="Enviar">
              <Send />
            </button>
          </form>
        </>
      )}
    </section>
  );
}
function Feed() {
  const c = ctx(),
    [following, set] = state(false),
    [limit, more] = state(10),
    saved = c.page === "salvos",
    one = c.page === "post";
  const list = useRows(
    [c.revision, following, limit, c.uid].join(),
    async () => {
      let q = db
        .from("posts")
        .select("*,post_likes(actor),post_comments(*)")
        .order("created", { ascending: false })
        .limit(limit);
      if (one) q = q.eq("id", c.sub);
      if (saved || following) {
        const ids = saved
          ? c.saves?.map((x: Row) => x.post)
          : c.follows?.map((x: Row) => x.target);
        if (!ids?.length) return [];
        q = q.in(saved ? "id" : "actor", ids);
      }
      return read(q);
    },
  );
  return (
    <>
      {!c.me && !one && <Hero />}
      {c.me && !saved && !one && (
        <section className="mobilecard">
          <div className="spread">
            <Person p={c.me} />
            <span className="grade">{rating(c.current(c.uid))}</span>
          </div>
          <div className="spread">
            <a href="/painel" className="row">
              <Shield size={17} />
              {c.team(c.mine)?.name || "Sem time"}
            </a>
            <a href={href(c.me)}>Ficha completa ↗</a>
          </div>
        </section>
      )}
      {saved || one ? (
        <h1>{saved ? "Salvos" : "Publicação"}</h1>
      ) : (
        <>
          <div className="tabs">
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
            <a href="/desafios">Agenda</a>
          </div>
          {c.me && (
            <a href="/postar" className="composer row">
              <Avatar p={c.me} />
              Compartilhe um lance…
              <ImagePlus />
            </a>
          )}
        </>
      )}
      {!list ? (
        <Loading />
      ) : list.length ? (
        list.map((p: Row) => <MediaFeed key={p.id} post={p} />)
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
        <button className="btn" onClick={() => more(limit + 10)}>
          Carregar mais
        </button>
      )}
    </>
  );
}
function PlayerTransfermarktHeader({ p }: any) {
  const c = ctx(),
    t = c.team(c.current(p.id)?.team);
  return (
    <section className="player">
      <div className="row">
        <Avatar p={p} />
        <div>
          <h1>{p.name}</h1>
          <small>
            @{p.username} · {p.age} anos
          </small>
          <p>
            {p.city}, {p.uf} · {p.height} cm · {p.dominant}
          </p>
        </div>
      </div>
      <div className="spread">
        {t ? <Person p={t} /> : <b>Sem time</b>}
        <span>{p.availability}</span>
      </div>
      <AthleteInfo p={p} />
      <div className="row">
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
            <button onClick={() => db.auth.signOut()}>Sair</button>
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
function MarketChart({ rows }: any) {
  let total = 1000;
  const points = [
    { label: "Início", valor: 1000 },
    ...rows.map((x: Row) => ({
      label: date(x.created),
      valor: (total += x.delta),
    })),
  ];
  return (
    <div>
      <small>Valor de mercado</small>
      <h2>{money(total)}</h2>
      <ResponsiveContainer width="100%" height={120}>
        <LineChart data={points}>
          <XAxis hide dataKey="label" />
          <YAxis hide domain={["auto", "auto"]} />
          <Tooltip />
          <Line dataKey="valor" stroke="#238353" strokeWidth={3} />
        </LineChart>
      </ResponsiveContainer>
      <small>J$ virtuais · sem valor financeiro</small>
    </div>
  );
}
function Player() {
  const c = ctx(),
    p = c.athletes.find((x: Row) => x.username === c.sub),
    [tab, set] = state("Ficha");
  const d = useRows("" + c.revision, async () =>
    !p
      ? []
      : Promise.all([
          read(
            db
              .from("market_value_history")
              .select("*")
              .eq("player", p.id)
              .order("created"),
          ),
          read(
            db
              .from("posts")
              .select("*")
              .eq("actor", p.id)
              .order("created", { ascending: false }),
          ),
          read(
            db
              .from("follows")
              .select("*")
              .or("actor.eq." + p.id + ",target.eq." + p.id),
          ),
          read(
            db
              .from("match_stats")
              .select("*")
              .eq("player", p.id)
              .eq("present", true),
          ),
        ]),
  );
  if (!p) return <Empty title="Atleta não encontrado" />;
  if (!d) return <Loading />;
  if (!d.length) return <button onClick={c.refresh}>Tentar novamente</button>;
  const [history, posts, links, stats] = d;
  return (
    <>
      <PlayerTransfermarktHeader p={p} />
      <div className="tabs">
        {["Ficha", "Mídia", "Seguidores", "Seguindo"].map((x, i) => (
          <button
            key={x}
            onClick={() => set(x)}
            className={x === tab ? "on" : ""}
          >
            {x} {[null, null, p.followers, p.following][i]}
          </button>
        ))}
      </div>
      {tab === "Ficha" ? (
        <>
          <section>
            <h2>{p.sport}</h2>
            <Contract p={p} />
            <div className="grid">
              <PitchMap p={p} />
              <MarketChart rows={history} />
            </div>
            <details>
              <summary>Como funciona o J$?</summary>Início em 1.000. Presença
              +20, gol +50, assistência +30, MVP +100, cartão −15, ausência −40.
              Fair play começa em 10 e desconta duas vezes a média de cartões.
            </details>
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
            <h2>Carreira</h2>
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
      ) : tab === "Mídia" ? (
        posts.length ? (
          <div className="gallery">
            {posts.map((x: Row) => (
              <a key={x.id} href={"/post/" + x.id}>
                <Media mini p={x} />
                {x.video && <b>▶</b>}
              </a>
            ))}
          </div>
        ) : (
          <Empty title="Sem publicações" />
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
            <b>
              {money(
                roster.reduce(
                  (a: number, m: Row) =>
                    a + Number(c.player(m.player)?.worth || 0),
                  0,
                ),
              )}{" "}
              no elenco
            </b>
          </div>
        </div>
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
            <button className="btn green" onClick={() => change("join")}>
              Aceitar convite
            </button>
          )}
        {c.mine !== t.id &&
          c.cap(c.mine) &&
          c.team(c.mine)?.sport === t.sport && <ChallengeTeamModal t={t} />}
      </section>
      {admin && (
        <section>
          <details>
            <summary>Editar dados do time</summary>
            <TeamForm t={t} />
          </details>
          {others.length > 0 ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                change("invite", form(e).player);
              }}
            >
              <Field
                label="Convidar atleta livre"
                name="player"
                items={others.map((x: Row) => ({
                  ...x,
                  name: "@" + x.username,
                }))}
              />
              <Submit>Convidar</Submit>
            </form>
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
  const url = useRows(path, async () => {
    const blob = await read(db.storage.from("chat").download(path));
    return URL.createObjectURL(blob);
  });
  effect(
    () => () => {
      if (typeof url === "string") URL.revokeObjectURL(url);
    },
    [url],
  );
  return typeof url === "string" ? (
    <img alt="Anexo da conversa" src={url} />
  ) : (
    <small>Anexo</small>
  );
}
function Inbox() {
  const c = ctx(),
    id = c.sub,
    room = find(c.conversations, id),
    [rev, update] = state(0),
    [count, set] = state(60);
  const data = useRows([id, rev, count].join(), async () =>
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
  );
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
  if (!data) return <Loading />;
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
            <div>{x.body}</div>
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
  navigator.serviceWorker.register("/sw.js");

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
        </>
      ) : (
        <small>Sem time · Nenhum contrato ativo</small>
      )}
    </div>
  );
}
function Pro() {
  const c = ctx(),
    [enabled, setEnabled] = state<boolean | null>(null);
  effect(() => {
    fetch("/.netlify/functions/pro")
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
      <h1>Crie seu time</h1>
      <p>
        Convide atletas, organize o elenco, avalie o desempenho e marque jogos.
      </p>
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
              const res = await fetch("/.netlify/functions/pro", {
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
    [marks, change] = state<number[]>(m.skills || [5, 5, 5, 5, 5]);
  const can = contract
    ? c.cap(m.team)
    : m.player !== c.uid &&
      c.mine === m.team &&
      ["Técnico", "Capitão"].includes(c.current(c.uid)?.role);
  return (
    <details className="record">
      <summary>
        {c.player(m.player)?.name} · {contract ? until(m) : rating(m)}
      </summary>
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
function ClubMenu() {
  const c = ctx(),
    adm = c.plan === "ADM",
    mine = c.team(c.mine),
    [tab, choose] = state("Elenco");
  const t = adm && c.sub ? c.teams.find((x: Row) => x.slug === c.sub) : mine;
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
        {["Elenco", "Avaliações", "Contratos", "Jogos", "Gestão"].map((x) => (
          <button
            className={tab === x ? "on" : ""}
            key={x}
            onClick={() => choose(x)}
          >
            {x}
          </button>
        ))}
      </div>
      {tab === "Jogos" ? (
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
