import { useEffect, useRef, useState } from "react";
import {
  CalendarDays,
  CheckCircle,
  ClipboardList,
  Eye,
  EyeOff,
  Lock,
  Plus,
  Shield,
  Trash2,
  Trophy,
  X,
} from "lucide-react";
import { db, read, pic, positions } from "./core";
import "./careerHistory.css";
type Team = { id: string; name: string; slug?: string; badge?: string };
type Period = {
  id: string;
  team_id?: string | null;
  team_slug?: string | null;
  team_badge?: string | null;
  club_name: string;
  season?: string | null;
  start_year: number;
  start_month?: number | null;
  end_year?: number | null;
  end_month?: number | null;
  position?: string | null;
  role?: string | null;
  games?: number | null;
  goals?: number | null;
  assists?: number | null;
};
type Career = {
  available: boolean;
  editable: boolean;
  is_public?: boolean;
  entries: Period[];
  registered: Period[];
};
type Props = {
  playerId: string;
  own: boolean;
  plan?: string;
  enabled?: boolean;
  teams?: Team[];
};
const months = [
  "jan",
  "fev",
  "mar",
  "abr",
  "mai",
  "jun",
  "jul",
  "ago",
  "set",
  "out",
  "nov",
  "dez",
];
const formatDate = (year: number, month?: number | null) =>
  month ? months[month - 1] + "/" + year : String(year);
const periodLabel = (p: Period) =>
  formatDate(p.start_year, p.start_month) +
  " — " +
  (p.end_year ? formatDate(p.end_year, p.end_month) : "Atual");
const now = new Date();
function blank() {
  return {
    team_id: "",
    club_name: "",
    season: "",
    start_year: String(now.getFullYear()),
    start_month: "",
    end_year: "",
    end_month: "",
    position: "",
    games: "",
    goals: "",
    assists: "",
  };
}
type Form = ReturnType<typeof blank>;
function edit(p: Period): Form {
  const values = blank();
  for (const key of Object.keys(values) as (keyof Form)[])
    values[key] = String((p as any)[key] ?? "");
  return values;
}
const number = (s: string) => (s === "" ? null : Number(s));
function CareerLocked() {
  return (
    <section className="careerLocked">
      <div>
        <Lock size={26} />
        <span className="careerProBadge">JOGADOR PRO</span>
      </div>
      <h2>Sua carreira merece ser lembrada</h2>
      <p>
        Monte sua trajetória esportiva por clubes, temporadas, posições e
        estatísticas. Crie um histórico profissional e mostre seus números
        quando quiser.
      </p>
      <ul>
        <li>
          <CheckCircle size={18} /> Informações de todos os seus clubes
        </li>
        <li>
          <CheckCircle size={18} /> Períodos e estatísticas da carreira
        </li>
        <li>
          <CheckCircle size={18} /> Visibilidade sob seu controle
        </li>
      </ul>
      <a className="btn primary" href="/pro">
        Conhecer Jogador Pro
      </a>
    </section>
  );
}
function Stats({ p }: { p: Period }) {
  return (
    <div className="careerStats">
      {[
        ["Jogos", p.games],
        ["Gols", p.goals],
        ["Assist.", p.assists],
      ].map(([label, value]) => (
        <div key={label}>
          <strong>{value ?? "—"}</strong>
          <small>{label}</small>
        </div>
      ))}
    </div>
  );
}
function Card({
  p,
  registered,
  editable,
  onEdit,
  onRemove,
}: {
  p: Period;
  registered: boolean;
  editable: boolean;
  onEdit?: () => void;
  onRemove?: () => void;
}) {
  return (
    <article className="careerRow">
      <span className="careerTimelineDot" />
      <div className="careerPeriod">
        <div>
          <CalendarDays size={15} />
          {periodLabel(p)}
        </div>
        <strong>
          {p.season ||
            String(p.start_year) +
              (p.end_year && p.end_year !== p.start_year
                ? "–" + p.end_year
                : "")}
        </strong>
      </div>
      <div className="careerClub">
        <span className="careerCrest">
          {p.team_badge ? (
            <img src={pic(p.team_badge)} alt="" />
          ) : (
            <Shield size={26} />
          )}
        </span>
        <div>
          <h3>
            {p.team_slug ? (
              <a href={"/times/" + encodeURIComponent(p.team_slug)}>
                {p.club_name}
              </a>
            ) : (
              p.club_name
            )}
          </h3>
          <span>{p.position || p.role || "Posição não informada"}</span>
          <small className={registered ? "careerVerified" : "careerDeclared"}>
            {registered ? (
              <CheckCircle size={13} />
            ) : (
              <ClipboardList size={13} />
            )}{" "}
            {registered ? "Registrado no Jogador" : "Autodeclarado"}
          </small>
        </div>
      </div>
      <Stats p={p} />
      {editable && !registered && (
        <div className="careerEditActions">
          <button type="button" onClick={onEdit}>
            Editar
          </button>
          <button
            type="button"
            aria-label={"Excluir período de " + p.club_name}
            onClick={onRemove}
          >
            <Trash2 size={17} />
          </button>
        </div>
      )}
    </article>
  );
}
function Editor({
  initial,
  teams,
  onSave,
  onClose,
  busy,
}: {
  initial?: Period;
  teams: Team[];
  onSave: (value: Form) => void;
  onClose: () => void;
  busy: boolean;
}) {
  const [draft, setDraft] = useState<Form>(() =>
    initial ? edit(initial) : blank(),
  );
  const [linked, setLinked] = useState(!!initial?.team_id);
  const [ongoing, setOngoing] = useState(!initial?.end_year);
  const field = (key: keyof Form, value: string) =>
    setDraft((x) => ({ ...x, [key]: value }));
  const title = initial ? "Editar período" : "Adicionar clube à carreira";
  return (
    <form
      className="careerEditor"
      onSubmit={(e) => {
        e.preventDefault();
        onSave({
          ...draft,
          team_id: linked ? draft.team_id : "",
          club_name: linked ? "" : draft.club_name,
          end_year: ongoing ? "" : draft.end_year,
          end_month: ongoing ? "" : draft.end_month,
        });
      }}
    >
      <div className="careerEditorHead">
        <div>
          <small>HISTÓRICO • CARREIRA</small>
          <h3>{title}</h3>
        </div>
        <button type="button" aria-label="Cancelar edição" onClick={onClose}>
          <X />
        </button>
      </div>
      <label>
        Vínculo do clube
        <select
          value={linked ? "linked" : "free"}
          onChange={(e) => setLinked(e.target.value === "linked")}
        >
          <option value="free">Nome livre / clube anterior</option>
          <option value="linked">Clube cadastrado no Jogador</option>
        </select>
      </label>
      {linked ? (
        <label>
          Clube da plataforma
          <select
            required
            value={draft.team_id}
            onChange={(e) => field("team_id", e.target.value)}
          >
            <option value="">Selecione um clube</option>
            {teams.map((t) => (
              <option value={t.id} key={t.id}>
                {t.name}
              </option>
            ))}
          </select>
        </label>
      ) : (
        <label>
          Nome do clube
          <input
            value={draft.club_name}
            minLength={2}
            maxLength={100}
            required
            placeholder="Ex.: União Futebol Clube"
            onChange={(e) => field("club_name", e.target.value)}
          />
        </label>
      )}
      <label>
        Temporada (opcional)
        <input
          value={draft.season}
          maxLength={32}
          placeholder="Ex.: 2024/25"
          onChange={(e) => field("season", e.target.value)}
        />
      </label>
      <div className="careerFormGrid">
        <label>
          Ano de entrada
          <input
            type="number"
            min={1900}
            max={now.getFullYear()}
            required
            value={draft.start_year}
            onChange={(e) => field("start_year", e.target.value)}
          />
        </label>
        <label>
          Mês de entrada (opcional)
          <select
            value={draft.start_month}
            onChange={(e) => field("start_month", e.target.value)}
          >
            <option value="">Não informado</option>
            {months.map((m, i) => (
              <option key={m} value={i + 1}>
                {m}
              </option>
            ))}
          </select>
        </label>
      </div>
      <label className="careerCheckbox">
        <input
          type="checkbox"
          checked={ongoing}
          onChange={(e) => setOngoing(e.target.checked)}
        />{" "}
        Ainda jogo neste clube
      </label>
      {!ongoing && (
        <div className="careerFormGrid">
          <label>
            Ano de saída
            <input
              type="number"
              min={Number(draft.start_year) || 1900}
              max={now.getFullYear()}
              required
              value={draft.end_year}
              onChange={(e) => field("end_year", e.target.value)}
            />
          </label>
          <label>
            Mês de saída (opcional)
            <select
              value={draft.end_month}
              onChange={(e) => field("end_month", e.target.value)}
            >
              <option value="">Não informado</option>
              {months.map((m, i) => (
                <option key={m} value={i + 1}>
                  {m}
                </option>
              ))}
            </select>
          </label>
        </div>
      )}
      <label>
        Posição (opcional)
        <select
          value={draft.position}
          onChange={(e) => field("position", e.target.value)}
        >
          <option value="">Não informado</option>
          {[
            ...new Set([
              ...positions,
              ...(initial?.position ? [initial.position] : []),
            ]),
          ].map((p) => (
            <option key={p}>{p}</option>
          ))}
        </select>
      </label>
      <div className="careerFormStats">
        {(["games", "goals", "assists"] as const).map((k, i) => (
          <label key={k}>
            {["Jogos", "Gols", "Assistências"][i]} (opcional)
            <input
              value={draft[k]}
              type="number"
              min={0}
              max={10000}
              step={1}
              onChange={(e) => field(k, e.target.value)}
              placeholder="—"
            />
          </label>
        ))}
      </div>
      <p className="careerHelp">
        Este registro é autodeclarado. Não invente números; deixe em branco os
        que você não conhece. Clubes e partidas registrados pelo aplicativo
        aparecem separadamente.
      </p>
      <div className="careerEditorActions">
        <button disabled={busy} type="submit" className="btn primary">
          {busy ? "Salvando…" : "Salvar período"}
        </button>
        <button type="button" onClick={onClose}>
          Cancelar
        </button>
      </div>
    </form>
  );
}
export default function CareerHistory(props: Props) {
  return (
    <CareerHistoryInner
      key={[props.playerId, props.own, props.plan, props.enabled].join(":")}
      {...props}
    />
  );
}
function CareerHistoryInner({
  playerId,
  own,
  plan,
  enabled,
  teams = [],
}: Props) {
  const [data, setData] = useState<Career | null>(null),
    [loading, setLoading] = useState(false),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState<Period | null | false>(false),
    [confirm, setConfirm] = useState<Period | null>(null);
  const request = useRef(0),
    locked = own && !["PRO", "ADM"].includes(plan || "");
  const allowed = !locked && enabled !== false;
  function fetchHistory() {
    const epoch = ++request.current;
    setEditing(false);
    setConfirm(null);
    setBusy(false);
    setData(null);
    setError("");
    if (!allowed) return;
    setLoading(true);
    read(db.rpc("career_history", { p_player: playerId }))
      .then((result: Career) => {
        if (request.current === epoch) setData(result);
      })
      .catch(() => {
        if (request.current === epoch)
          setError("Não foi possível carregar o histórico.");
      })
      .finally(() => {
        if (request.current === epoch) setLoading(false);
      });
  }
  useEffect(() => {
    fetchHistory();
    return () => {
      request.current++;
    };
  }, [playerId, allowed, own, plan, enabled]);
  async function mutate(
    action: string,
    item?: Period | null,
    value?: Form | { public: boolean },
  ) {
    if (busy || !data?.editable) return;
    const epoch = request.current;
    setBusy(true);
    setError("");
    try {
      const payload =
        value && "start_year" in value
          ? {
              ...value,
              team_id: value.team_id || null,
              start_year: number(value.start_year),
              start_month: number(value.start_month),
              end_year: number(value.end_year),
              end_month: number(value.end_month),
              games: number(value.games),
              goals: number(value.goals),
              assists: number(value.assists),
            }
          : value || {};
      const result = await read(
        db.rpc("career_manage", {
          p_action: action,
          p_entry: item?.id || null,
          p_data: payload,
        }),
      );
      if (request.current === epoch) {
        setData(result);
        setEditing(false);
        setConfirm(null);
      }
    } catch (e: any) {
      if (request.current === epoch)
        setError(e?.message || "Não foi possível salvar. Tente novamente.");
    } finally {
      if (request.current === epoch) setBusy(false);
    }
  }
  if (locked) return <CareerLocked />;
  if (!allowed)
    return (
      <section className="careerEmpty">
        <Lock size={22} />
        <h3>Histórico não disponível</h3>
        <p>Este atleta ainda não publicou uma trajetória profissional.</p>
      </section>
    );
  if (loading || (!data && !error))
    return (
      <section className="careerEmpty" aria-busy="true">
        <span>Carregando histórico…</span>
      </section>
    );
  if (!data)
    return (
      <section className="careerEmpty" role="alert">
        <p>{error}</p>
        <button type="button" onClick={fetchHistory}>
          Tentar novamente
        </button>
      </section>
    );
  if (!data.available)
    return own ? (
      <CareerLocked />
    ) : (
      <section className="careerEmpty">
        <EyeOff size={22} />
        <h3>Histórico não disponível</h3>
        <p>Este atleta ainda não publicou uma trajetória profissional.</p>
      </section>
    );
  const editable = own && data.editable,
    all = [...data.entries, ...data.registered],
    clubs = new Set(
      all.map(
        (p) => p.team_id || p.club_name.trim().toLocaleLowerCase("pt-BR"),
      ),
    ).size;
  return (
    <section className="careerPanel">
      <header className="careerHero">
        <div>
          <span className="careerProBadge">
            <Trophy size={15} /> JOGADOR PRO
          </span>
          <h2>Histórico de carreira</h2>
          <p>A trajetória dentro e fora de campo.</p>
        </div>
        {editable && (
          <button
            className="careerAdd"
            type="button"
            onClick={() => setEditing(null)}
            disabled={busy}
          >
            <Plus size={19} /> Adicionar clube
          </button>
        )}
      </header>
      <div className="careerOverview">
        <div>
          <strong>{clubs}</strong>
          <small>Clubes</small>
        </div>
        <div>
          <strong>{data.entries.length}</strong>
          <small>Autodeclarados</small>
        </div>
        <div>
          <strong>{data.registered.length}</strong>
          <small>Registros do app</small>
        </div>
      </div>
      {editable && (
        <div className="careerPrivacy">
          <span>
            {data.is_public ? <Eye size={20} /> : <EyeOff size={20} />}
          </span>
          <div>
            <strong>
              {data.is_public ? "Histórico público" : "Histórico privado"}
            </strong>
            <small>
              {data.is_public
                ? "Outros usuários podem ver sua trajetória."
                : "Só você vê sua trajetória."}
            </small>
          </div>
          <button
            type="button"
            disabled={busy}
            aria-pressed={!!data.is_public}
            onClick={() =>
              mutate("visibility", null, { public: !data.is_public })
            }
          >
            {data.is_public ? "Tornar privado" : "Publicar histórico"}
          </button>
        </div>
      )}
      {error && (
        <p role="alert" className="careerError">
          {error}
        </p>
      )}
      {editing !== false && editable && (
        <Editor
          key={editing?.id || "new"}
          initial={editing || undefined}
          teams={teams}
          busy={busy}
          onClose={() => setEditing(false)}
          onSave={(v) => mutate(editing ? "update" : "create", editing, v)}
        />
      )}
      {confirm && editable && (
        <div className="careerConfirm" role="alert">
          <strong>Excluir o período de {confirm.club_name}?</strong>
          <p>Os registros oficiais do aplicativo não serão alterados.</p>
          <div>
            <button
              type="button"
              disabled={busy}
              onClick={() => mutate("remove", confirm)}
            >
              Confirmar exclusão
            </button>
            <button type="button" onClick={() => setConfirm(null)}>
              Cancelar
            </button>
          </div>
        </div>
      )}
      <div className="careerSectionHead">
        <h3>Clubes e temporadas</h3>
        <span>Autodeclarados</span>
      </div>
      {data.entries.length ? (
        <div className="careerTimeline">
          {data.entries.map((p) => (
            <Card
              key={p.id}
              p={p}
              registered={false}
              editable={editable}
              onEdit={() => setEditing(p)}
              onRemove={() => setConfirm(p)}
            />
          ))}
        </div>
      ) : (
        <div className="careerEmpty">
          <Shield size={30} />
          <h3>Nenhum clube adicionado</h3>
          <p>
            {editable
              ? "Adicione os clubes onde já jogou, inclusive fora da plataforma."
              : "Este atleta ainda não adicionou clubes à carreira."}
          </p>
          {editable && (
            <button type="button" onClick={() => setEditing(null)}>
              <Plus size={17} /> Adicionar primeiro clube
            </button>
          )}
        </div>
      )}
      <div className="careerSectionHead">
        <h3>Registros no Jogador</h3>
        <span className="careerVerified">
          <CheckCircle size={16} /> Dados do app
        </span>
      </div>
      <p className="careerHelp">
        Vínculos cadastrados e partidas finalizadas na plataforma. Não somamos
        esses números aos autodeclarados para evitar duplicações.
      </p>
      {data.registered.length ? (
        <div className="careerTimeline">
          {data.registered.map((p) => (
            <Card key={p.id} p={p} registered editable={false} />
          ))}
        </div>
      ) : (
        <div className="careerEmpty">
          <p>Nenhum vínculo registrado na plataforma até o momento.</p>
        </div>
      )}
    </section>
  );
}
