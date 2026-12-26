import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  CirclePlus,
  Eye,
  ImagePlus,
  Pause,
  Play,
  Trash2,
  UserRound,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { db, pic, read, validateMedia, type Row } from "./core";
import "./stories.css";

type CaptionField = (
  value: string,
  onChange: (s: string) => void,
) => React.ReactNode;
type CaptionText = (caption: string) => React.ReactNode;
type ComposerProps = {
  uid: string;
  me?: Row;
  defaultPublisher?: string;
  teams: Row[];
  onPublished: () => void;
  onCancel: () => void;
  renderCaption?: CaptionField;
};

function storyError(error: unknown) {
  if (error && typeof error === "object" && "message" in error)
    return String(error.message);
  return "Não foi possível concluir. Tente novamente.";
}
async function checkFile(file: File) {
  await validateMedia(file, "", true);
  if (!file.type.startsWith("video")) {
    if (file.size > 8 * 1048576) throw Error("Selecione uma foto de até 8 MB.");
    return;
  }
  const v = document.createElement("video"),
    url = URL.createObjectURL(file);
  try {
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(
        () => reject(Error("Não foi possível verificar o vídeo.")),
        10000,
      );
      v.onloadedmetadata = () => {
        clearTimeout(timer);
        if (Number.isFinite(v.duration) && v.duration <= 60) resolve();
        else reject(Error("O vídeo do story deve ter até 60 segundos."));
      };
      v.onerror = () => {
        clearTimeout(timer);
        reject(Error("Vídeo incompatível."));
      };
      v.preload = "metadata";
      v.src = url;
    });
  } finally {
    v.onloadedmetadata = null;
    v.onerror = null;
    v.removeAttribute("src");
    URL.revokeObjectURL(url);
  }
}

export function StoryComposer({
  uid,
  me,
  defaultPublisher = "",
  teams,
  onPublished,
  onCancel,
  renderCaption,
}: ComposerProps) {
  const [file, setFile] = useState<File>();
  const [preview, setPreview] = useState("");
  const [caption, setCaption] = useState("");
  const [publisher, setPublisher] = useState(defaultPublisher);
  const [audience, setAudience] = useState("public");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const locked = useRef(false);
  const choose = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!file) {
      setPreview("");
      return;
    }
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);
  async function publish(e: React.FormEvent) {
    e.preventDefault();
    if (locked.current) return;
    if (!uid || !me) {
      setError("Entre para publicar um story.");
      return;
    }
    if (!file) {
      setError("Escolha uma foto ou vídeo.");
      return;
    }
    if (caption.length > 500) {
      setError("A legenda pode ter até 500 caracteres.");
      return;
    }
    if (publisher && !teams.some((t) => t.id === publisher)) {
      setError("Você não administra este time.");
      return;
    }
    locked.current = true;
    setBusy(true);
    setError("");
    let media = "";
    try {
      await checkFile(file);
      media = uid + "/" + crypto.randomUUID() + "." + file.type.split("/")[1];
      await read(
        db.storage.from("stories").upload(media, file, {
          contentType: file.type,
          cacheControl: "60",
          upsert: false,
        }),
      );
      await read(
        db.from("stories").insert({
          actor: uid,
          publisher: publisher || null,
          media,
          video: file.type.startsWith("video"),
          caption: caption.trim(),
          audience,
        }),
      );
      onPublished();
    } catch (e) {
      setError(storyError(e));
      if (media)
        try {
          // On an ambiguous network response, don't delete a file already referenced by a story.
          const existing = await read(
            db.from("stories").select("id").eq("media", media).maybeSingle(),
          );
          if (existing) {
            onPublished();
            return;
          }
          await db.storage.from("stories").remove([media]);
        } catch {}
    } finally {
      locked.current = false;
      setBusy(false);
    }
  }
  return (
    <section className="storyComposer">
      <h1>Novo story</h1>
      <p>Compartilhe uma foto ou vídeo por 24 horas.</p>
      <form onSubmit={publish}>
        <label>
          Publicar como
          <select
            value={publisher}
            onChange={(e) => setPublisher(e.target.value)}
            disabled={busy}
          >
            <option value="">{me?.name || "Perfil pessoal"}</option>
            {teams.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
        </label>
        <input
          ref={choose}
          type="file"
          aria-label="Foto ou vídeo do story"
          accept="image/jpeg,image/png,image/webp,video/mp4,video/webm"
          disabled={busy}
          onChange={(e) => {
            setFile(e.target.files?.[0]);
            setError("");
          }}
        />
        <div className="storyComposerPreview">
          {preview ? (
            file?.type.startsWith("video") ? (
              <video src={preview} controls playsInline muted />
            ) : (
              <img src={preview} alt="Prévia do story" />
            )
          ) : (
            <button
              type="button"
              className="storyEmpty"
              onClick={() => choose.current?.click()}
              disabled={busy}
            >
              <ImagePlus size={36} /> Escolha uma foto ou vídeo
            </button>
          )}
          {preview && caption && (
            <span className="storyCaptionPreview">{caption}</span>
          )}
        </div>
        <small>Foto até 8 MB ou vídeo até 60 segundos (40 MB).</small>
        {renderCaption ? (
          renderCaption(caption, (s) => setCaption(s.slice(0, 500)))
        ) : (
          <label>
            Legenda (opcional)
            <textarea
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              rows={3}
              maxLength={500}
              disabled={busy}
              placeholder="Escreva algo sobre a foto ou vídeo..."
            />
          </label>
        )}
        <small>{caption.length}/500</small>
        <label>
          Quem pode ver
          <select
            value={audience}
            onChange={(e) => setAudience(e.target.value)}
            disabled={busy}
          >
            <option value="public">Todos os usuários do Jogador</option>
            <option value="followers">Somente seguidores</option>
          </select>
        </label>
        <small>
          A mídia é privada; apenas os espectadores autorizados podem abrir o
          story durante as 24 horas.
        </small>
        {error && <p role="alert">{error}</p>}
        <div className="row">
          <button className="btn green" disabled={busy || !file} type="submit">
            {busy ? "Publicando..." : "Publicar story"}
          </button>
          <button
            type="button"
            className="btn"
            onClick={onCancel}
            disabled={busy}
          >
            Cancelar
          </button>
        </div>
      </form>
    </section>
  );
}

type BarProps = {
  uid?: string;
  me?: Row;
  player: (id: string) => Row | undefined;
  team: (id: string) => Row | undefined;
  cap: (id: string) => boolean;
  refreshKey?: string | number;
  onCreate: () => void;
  renderCaptionText?: CaptionText;
};
type StoryGroup = {
  key: string;
  author: Row;
  stories: Row[];
  own: boolean;
  unseen: boolean;
};
const owner = (story: Row, uid: string | undefined, cap: BarProps["cap"]) =>
  story.publisher ? cap(story.publisher) : story.actor === uid;
function StoryAvatar({ person }: { person?: Row }) {
  const [failed, setFailed] = useState(false);
  const img = person?.photo || person?.badge;
  useEffect(() => setFailed(false), [img]);
  return img && !failed ? (
    <img src={pic(img)} alt="" onError={() => setFailed(true)} loading="lazy" />
  ) : (
    <UserRound size={24} />
  );
}
export function StoriesBar({
  uid,
  me,
  player,
  team,
  cap,
  refreshKey,
  onCreate,
  renderCaptionText,
}: BarProps) {
  const [rows, setRows] = useState<Row[]>([]);
  const [seen, setSeen] = useState<Set<string>>(new Set());
  const [failed, setFailed] = useState(false);
  const [tick, setTick] = useState(0);
  const [open, setOpen] = useState<{ groups: StoryGroup[]; key: string }>();
  useEffect(() => {
    if (!uid) {
      setRows([]);
      setSeen(new Set());
      setOpen(undefined);
      return;
    }
    let active = true;
    Promise.all([
      read(
        db
          .from("stories")
          .select("*")
          .order("created", { ascending: false })
          .limit(200),
      ),
      read(db.from("story_views").select("story_id").eq("viewer", uid)),
    ])
      .then(([stories, views]) => {
        if (active) {
          setRows(stories || []);
          setSeen(new Set((views || []).map((v: Row) => v.story_id)));
          setFailed(false);
        }
      })
      .catch(() => {
        if (active) setFailed(true);
      });
    return () => {
      active = false;
    };
  }, [uid, refreshKey, tick]);
  useEffect(() => {
    const timer = setInterval(() => setTick((n) => n + 1), 30000);
    return () => clearInterval(timer);
  }, []);
  const groups = useMemo(() => {
    const map = new Map<string, StoryGroup>();
    for (const s of rows) {
      if (Date.parse(s.expires_at) <= Date.now()) continue;
      const key = (s.publisher ? "team:" : "user:") + (s.publisher || s.actor);
      const person = (s.publisher ? team(s.publisher) : player(s.actor)) || {
        name: s.publisher ? "Time" : "Jogador",
      };
      if (!map.has(key))
        map.set(key, {
          key,
          author: person,
          stories: [],
          own: owner(s, uid, cap),
          unseen: false,
        });
      const g = map.get(key)!;
      g.stories.push(s);
      if (!g.own && !seen.has(s.id)) g.unseen = true;
    }
    return [...map.values()]
      .map((g) => ({
        ...g,
        stories: g.stories.sort(
          (a, b) => Date.parse(a.created) - Date.parse(b.created),
        ),
      }))
      .sort(
        (a, b) =>
          Number(b.own) - Number(a.own) ||
          Number(b.unseen) - Number(a.unseen) ||
          Date.parse(b.stories.at(-1)!.created) -
            Date.parse(a.stories.at(-1)!.created),
      );
  }, [rows, seen, uid, player, team, cap, tick]);
  const localSeen = (id: string) => setSeen((old) => new Set([...old, id]));
  const remove = (id: string) => {
    setRows((old) => old.filter((s) => s.id !== id));
    setTick((n) => n + 1);
  };
  if (!uid || !me) return null;
  return (
    <section className="storiesBar" aria-label="Stories">
      <div className="spread">
        <h2>Stories</h2>
        {failed && (
          <button type="button" onClick={() => setTick((n) => n + 1)}>
            Atualizar
          </button>
        )}
      </div>
      <div className="storyRail">
        <button
          type="button"
          className="storyRailItem"
          onClick={onCreate}
          aria-label="Criar story"
        >
          <span className="storyRing storyCreate">
            <StoryAvatar person={me} />
            <CirclePlus className="storyPlus" size={22} />
          </span>
          <small>Seu story</small>
        </button>
        {groups.map((g) => (
          <button
            key={g.key}
            className="storyRailItem"
            type="button"
            aria-label={"Ver stories de " + g.author.name}
            onClick={() => setOpen({ groups, key: g.key })}
          >
            <span className={"storyRing " + (g.unseen ? "unseen" : "")}>
              <StoryAvatar person={g.author} />
            </span>
            <small>{g.author.name}</small>
          </button>
        ))}
        {groups.length === 0 && !failed && (
          <small>Nenhum story ativo ainda.</small>
        )}
      </div>
      {failed && <small>Não foi possível carregar os stories.</small>}
      {open && (
        <StoryViewer
          groups={open.groups}
          start={open.key}
          uid={uid}
          cap={cap}
          seen={seen}
          onSeen={localSeen}
          onDelete={remove}
          onClose={() => setOpen(undefined)}
          player={player}
          renderCaptionText={renderCaptionText}
        />
      )}
    </section>
  );
}

type ViewerProps = {
  groups: StoryGroup[];
  start: string;
  uid: string;
  cap: BarProps["cap"];
  seen: Set<string>;
  onSeen: (id: string) => void;
  onDelete: (id: string) => void;
  onClose: () => void;
  player: BarProps["player"];
  renderCaptionText?: CaptionText;
};
function StoryViewer({
  groups,
  start,
  uid,
  cap,
  seen,
  onSeen,
  onDelete,
  onClose,
  player,
  renderCaptionText,
}: ViewerProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const [removed, setRemoved] = useState<Set<string>>(new Set());
  const sequence = useMemo(
    () =>
      groups
        .flatMap((g) =>
          g.stories.map((story) => ({ story, author: g.author, key: g.key })),
        )
        .filter((x) => !removed.has(x.story.id)),
    [groups, removed],
  );
  const [index, setIndex] = useState(() => {
    const startIndex = groups
      .flatMap((g) => g.stories.map((story) => ({ story, key: g.key })))
      .findIndex((x) => x.key === start && !seen.has(x.story.id));
    return startIndex >= 0
      ? startIndex
      : Math.max(
          0,
          groups
            .flatMap((g) => g.stories.map((story) => ({ story, key: g.key })))
            .findIndex((x) => x.key === start),
        );
  });
  const item = sequence[index],
    story = item?.story,
    id = story?.id;
  const isOwn = !!story && owner(story, uid, cap);
  const [signed, setSigned] = useState<{ id: string; url: string }>();
  const src = signed?.id === id ? signed?.url || "" : "";
  const [loaded, setLoaded] = useState(false);
  const [progress, setProgress] = useState(0);
  const [paused, setPaused] = useState(false);
  const [muted, setMuted] = useState(true);
  const [error, setError] = useState("");
  const [viewers, setViewers] = useState<Row[] | undefined>();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [busy, setBusy] = useState(false);
  const [retry, setRetry] = useState(0);
  const viewed = useRef(new Set<string>());
  const advanceRef = useRef<(n: number) => void>(() => {});
  const touchStart = useRef<{ x: number; y: number } | null>(null);
  function advance(n: number) {
    const next = index + n;
    if (next >= sequence.length) {
      onClose();
      return;
    }
    if (next < 0) {
      setIndex(0);
      setProgress(0);
      return;
    }
    setIndex(next);
  }
  advanceRef.current = advance;
  function markSeen() {
    if (!id || isOwn || viewed.current.has(id)) return;
    viewed.current.add(id);
    read(
      db
        .from("story_views")
        .upsert(
          { story_id: id, viewer: uid },
          { onConflict: "story_id,viewer", ignoreDuplicates: true },
        ),
    )
      .then(() => onSeen(id))
      .catch(() => viewed.current.delete(id));
  }
  useEffect(() => {
    const el = dialog.current;
    const prev = document.activeElement as HTMLElement | null;
    if (el) el.showModal();
    const original = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const key = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLVideoElement) return;
      if (e.key === "ArrowRight") {
        e.preventDefault();
        advanceRef.current(1);
      }
      if (e.key === "ArrowLeft") {
        e.preventDefault();
        advanceRef.current(-1);
      }
    };
    window.addEventListener("keydown", key);
    return () => {
      window.removeEventListener("keydown", key);
      document.body.style.overflow = original;
      el?.close();
      prev?.focus();
    };
  }, []);
  useEffect(() => {
    if (!story || Date.parse(story.expires_at) <= Date.now()) {
      advanceRef.current(1);
      return;
    }
    let active = true;
    setSigned(undefined);
    setLoaded(false);
    setProgress(0);
    setPaused(false);
    setError("");
    setViewers(undefined);
    setConfirmDelete(false);
    const seconds = Math.min(
      90,
      Math.floor((Date.parse(story.expires_at) - Date.now()) / 1000),
    );
    if (seconds < 1) {
      advanceRef.current(1);
      return;
    }
    read(db.storage.from("stories").createSignedUrl(story.media, seconds))
      .then((data) => {
        if (active && data?.signedUrl)
          setSigned({ id: story.id, url: data.signedUrl });
        else if (active) setError("Mídia indisponível.");
      })
      .catch(() => {
        if (active)
          setError("Não foi possível abrir este story. Ele pode ter expirado.");
      });
    const expiry = setTimeout(
      () => {
        if (active) advanceRef.current(1);
      },
      Math.max(0, Date.parse(story.expires_at) - Date.now()),
    );
    return () => {
      active = false;
      clearTimeout(expiry);
    };
  }, [id, retry]);
  useEffect(() => {
    const stop = () => {
      if (document.hidden) {
        setPaused(true);
        videoRef.current?.pause();
      }
    };
    document.addEventListener("visibilitychange", stop);
    return () => document.removeEventListener("visibilitychange", stop);
  }, []);
  useEffect(() => {
    if (story?.video || !loaded || paused || viewers || confirmDelete || error)
      return;
    const timer = setInterval(
      () => setProgress((p) => Math.min(100, p + 1.5)),
      100,
    );
    return () => clearInterval(timer);
  }, [id, story?.video, loaded, paused, viewers, confirmDelete, error]);
  useEffect(() => {
    if (progress >= 100 && !story?.video) advanceRef.current(1);
  }, [progress, id]);
  async function showViewers() {
    if (!story || !isOwn) return;
    if (viewers) {
      setViewers(undefined);
      return;
    }
    setPaused(true);
    videoRef.current?.pause();
    try {
      setViewers(
        (await read(
          db
            .from("story_views")
            .select("viewer,seen_at")
            .eq("story_id", story.id)
            .order("seen_at", { ascending: false })
            .limit(500),
        )) || [],
      );
    } catch {
      setError("Não foi possível carregar as visualizações.");
    }
  }
  function togglePause() {
    setPaused((p) => {
      if (story?.video) {
        if (p) videoRef.current?.play().catch(() => {});
        else videoRef.current?.pause();
      }
      return !p;
    });
  }
  async function deleteStory() {
    if (!story || !isOwn || busy) return;
    setBusy(true);
    try {
      await read(
        db.from("stories").delete().eq("id", story.id).select("id").single(),
      );
      if (story.actor === uid)
        try {
          await db.storage.from("stories").remove([story.media]);
        } catch {}
      onDelete(story.id);
      if (sequence.length <= 1) {
        onClose();
        return;
      }
      setRemoved((s) => new Set([...s, story.id]));
      setIndex(Math.min(index, sequence.length - 2));
      setConfirmDelete(false);
    } catch (e) {
      setError(storyError(e));
    } finally {
      setBusy(false);
    }
  }
  if (!story) return null;
  const currentGroup = sequence.filter((x) => x.key === item.key);
  return (
    <dialog
      ref={dialog}
      className="storyViewer"
      aria-label="Visualizador de stories"
      onCancel={onClose}
      onClick={(e) => {
        if (e.target === dialog.current) onClose();
      }}
    >
      <div
        className="storyFrame"
        onTouchStart={(e) => {
          if ((e.target as HTMLElement).closest("button,video,a,.storySheet")) {
            touchStart.current = null;
            return;
          }
          const t = e.touches[0];
          touchStart.current = { x: t.clientX, y: t.clientY };
        }}
        onTouchEnd={(e) => {
          const start = touchStart.current;
          touchStart.current = null;
          if (!start) return;
          const t = e.changedTouches[0],
            dx = t.clientX - start.x,
            dy = t.clientY - start.y;
          if (Math.abs(dx) > 65 && Math.abs(dx) > Math.abs(dy) * 1.5)
            advance(dx < 0 ? 1 : -1);
        }}
      >
        <div className="storyProgress" aria-hidden="true">
          {currentGroup.map((x) => (
            <span key={x.story.id}>
              <i
                style={{
                  width:
                    x.story.id === id
                      ? progress + "%"
                      : sequence.indexOf(x) < index
                        ? "100%"
                        : "0%",
                }}
              />
            </span>
          ))}
        </div>
        <header className="storyViewerHeader">
          <StoryAvatar person={item.author} />
          <div>
            <b>{item.author.name}</b>
            <small>
              {Math.max(
                0,
                Math.floor((Date.now() - Date.parse(story.created)) / 3600000),
              )}
              h · {story.audience === "followers" ? "Seguidores" : "Story"}
            </small>
          </div>
          <button
            type="button"
            aria-label={paused ? "Continuar story" : "Pausar story"}
            onClick={togglePause}
          >
            {paused ? <Play /> : <Pause />}
          </button>
          {story.video && (
            <button
              type="button"
              aria-label={muted ? "Ativar som" : "Silenciar som"}
              onClick={() => setMuted((m) => !m)}
            >
              {muted ? <VolumeX /> : <Volume2 />}
            </button>
          )}
          <button type="button" aria-label="Fechar stories" onClick={onClose}>
            <X />
          </button>
        </header>
        <div className="storyMedia">
          {src ? (
            story.video ? (
              <video
                key={id}
                ref={videoRef}
                src={src}
                playsInline
                muted={muted}
                autoPlay
                controls
                preload="metadata"
                onLoadedData={() => {
                  setLoaded(true);
                  markSeen();
                }}
                onTimeUpdate={(e) => {
                  const v = e.currentTarget;
                  if (v.duration)
                    setProgress((v.currentTime / v.duration) * 100);
                }}
                onPlay={() => setPaused(false)}
                onPause={() => setPaused(true)}
                onEnded={() => advance(1)}
                onError={() => setError("Vídeo indisponível.")}
              />
            ) : (
              <img
                key={id}
                src={src}
                alt="Story"
                onLoad={() => {
                  setLoaded(true);
                  markSeen();
                }}
                onError={() => setError("Foto indisponível.")}
              />
            )
          ) : (
            !error && <p role="status">Carregando story...</p>
          )}
          {error && (
            <div role="alert" className="storyError">
              {error}{" "}
              <button type="button" onClick={() => setRetry((n) => n + 1)}>
                Tentar novamente
              </button>
            </div>
          )}
        </div>
        <div className="storyNav">
          <button
            type="button"
            aria-label="Story anterior"
            onClick={() => advance(-1)}
            disabled={index === 0}
          >
            <ChevronLeft />
          </button>
          <button
            type="button"
            aria-label="Próximo story"
            onClick={() => advance(1)}
          >
            <ChevronRight />
          </button>
        </div>
        {story.caption && (
          <div className="storyCaption">
            {renderCaptionText
              ? renderCaptionText(story.caption)
              : story.caption}
          </div>
        )}
        {isOwn && (
          <div className="storyOwnerTools">
            <button type="button" onClick={showViewers}>
              <Eye size={18} /> Visualizações
            </button>
            <button
              type="button"
              onClick={() => {
                setPaused(true);
                videoRef.current?.pause();
                setConfirmDelete(true);
              }}
            >
              <Trash2 size={18} /> Excluir
            </button>
          </div>
        )}
        {viewers && (
          <div className="storySheet">
            <div className="spread">
              <b>
                {viewers.length} visualizações
                {viewers.length === 500 ? "+" : ""}
              </b>
              <button
                aria-label="Fechar visualizações"
                onClick={() => setViewers(undefined)}
              >
                <X />
              </button>
            </div>
            {viewers.length ? (
              viewers.map((v) => (
                <div className="row" key={v.viewer}>
                  <StoryAvatar person={player(v.viewer)} />
                  <span>{player(v.viewer)?.name || "Jogador"}</span>
                </div>
              ))
            ) : (
              <p>Nenhuma visualização ainda.</p>
            )}
          </div>
        )}
        {confirmDelete && (
          <div className="storySheet" role="alert">
            <p>
              Excluir este story? Ele deixará de aparecer para os espectadores.
            </p>
            <button className="btn" disabled={busy} onClick={deleteStory}>
              Confirmar exclusão
            </button>
            <button className="btn" onClick={() => setConfirmDelete(false)}>
              Cancelar
            </button>
          </div>
        )}
      </div>
    </dialog>
  );
}
