import { createPortal } from "react-dom";
import { useEffect, useId, useRef, useState } from "react";
import { Download, ImagePlus, Camera, Share2, X } from "lucide-react";
import "./instagramShare.css";

export type InstagramMedia = { url: string; video?: boolean };
export type InstagramShareProps = {
  postId: string;
  author: string;
  handle?: string;
  caption?: string;
  media: InstagramMedia[];
  compact?: boolean;
};
type Format = "story" | "feed";
const CANONICAL = "https://jogador.pages.dev";
const clean = (s?: string) => (s || "").replace(/\s+/g, " ").trim();

function fitLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  max: number,
  lines: number,
) {
  const parts = clean(text).split(" ");
  const result: string[] = [];
  let current = "";
  for (const original of parts) {
    const word = Array.from(original);
    let chunk = "";
    for (const c of word) {
      if (ctx.measureText(chunk + c).width > max && chunk) {
        if (current) result.push(current);
        result.push(chunk);
        current = "";
        chunk = c;
      } else chunk += c;
    }
    if (
      ctx.measureText((current ? current + " " : "") + chunk).width > max &&
      current
    ) {
      result.push(current);
      current = chunk;
    } else current += (current ? " " : "") + chunk;
  }
  if (current) result.push(current);
  if (result.length <= lines) return result;
  const visible = result.slice(0, lines);
  let end = visible[lines - 1];
  while (ctx.measureText(end + "…").width > max && end)
    end = Array.from(end).slice(0, -1).join("");
  visible[lines - 1] = end + "…";
  return visible;
}
function line(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  max: number,
) {
  ctx.fillText(fitLines(ctx, text, max, 1)[0] || "", x, y);
}
function box(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}
function cover(
  ctx: CanvasRenderingContext2D,
  image: CanvasImageSource,
  sw: number,
  sh: number,
  x: number,
  y: number,
  w: number,
  h: number,
) {
  const scale = Math.max(w / sw, h / sh);
  const dw = sw * scale,
    dh = sh * scale;
  ctx.drawImage(image, x + (w - dw) / 2, y + (h - dh) * 0.22, dw, dh);
}
type Loaded = {
  source: HTMLImageElement | HTMLVideoElement;
  width: number;
  height: number;
  release: () => void;
};
function loadAsset(media: InstagramMedia): Promise<Loaded> {
  return new Promise((resolve, reject) => {
    let closed = false;
    const image = media.video ? document.createElement("video") : new Image();
    image.crossOrigin = "anonymous";
    const release = () => {
      if (image instanceof HTMLVideoElement) {
        image.pause();
        image.removeAttribute("src");
        image.load();
      } else image.removeAttribute("src");
    };
    const fail = () => {
      if (closed) return;
      closed = true;
      clearTimeout(timeout);
      release();
      reject(Error("Mídia indisponível"));
    };
    const done = (width: number, height: number) => {
      if (closed) return;
      if (!width || !height) {
        fail();
        return;
      }
      closed = true;
      clearTimeout(timeout);
      resolve({ source: image, width, height, release });
    };
    const timeout = window.setTimeout(fail, 6500);
    image.onerror = fail;
    if (image instanceof HTMLVideoElement) {
      image.preload = "auto";
      image.muted = true;
      image.playsInline = true;
      image.onloadeddata = () => {
        if (image.currentTime === 0 && image.duration > 0.8)
          image.currentTime = Math.min(1, image.duration / 3);
        else done(image.videoWidth, image.videoHeight);
      };
      image.onseeked = () => done(image.videoWidth, image.videoHeight);
    } else image.onload = () => done(image.naturalWidth, image.naturalHeight);
    image.src = media.url;
  });
}
export async function renderInstagramCard(
  props: InstagramShareProps,
  format: Format,
  selected: number,
) {
  const width = 1080,
    height = format === "story" ? 1920 : 1350;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw Error("Editor de imagem indisponível");
  const [logo, asset] = await Promise.all([
    loadAsset({ url: "/icon.svg" }).catch(() => null),
    props.media[selected]
      ? loadAsset(props.media[selected]).catch(() => null)
      : Promise.resolve(null),
  ]);
  try {
    const grad = ctx.createLinearGradient(0, 0, width, height);
    grad.addColorStop(0, "#0b1d18");
    grad.addColorStop(0.5, "#101817");
    grad.addColorStop(1, "#034537");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);
    // Football pitch linework and editorial diagonal accents.
    ctx.strokeStyle = "rgba(182,250,64,.13)";
    ctx.lineWidth = 3;
    for (let i = -2; i < 8; i++) {
      ctx.beginPath();
      ctx.moveTo(i * 180, 0);
      ctx.lineTo(i * 180 - 660, height);
      ctx.stroke();
    }
    ctx.strokeStyle = "rgba(182,250,64,.22)";
    ctx.strokeRect(800, -220, 475, 530);
    ctx.beginPath();
    ctx.arc(1038, 310, 125, 0, Math.PI * 2);
    ctx.stroke();
    const top = format === "story" ? 112 : 66;
    ctx.fillStyle = "#b6fa40";
    box(ctx, 64, top, 118, 118, 28);
    ctx.fill();
    if (logo) ctx.drawImage(logo.source, 70, top + 6, 106, 106);
    else {
      // Same vector shape/path as the application's /icon.svg, if SVG load is unavailable.
      ctx.save();
      ctx.translate(70, top + 6);
      ctx.scale(1.06, 1.06);
      ctx.fillStyle = "#101817";
      box(ctx, 0, 0, 100, 100, 23);
      ctx.fill();
      ctx.fillStyle = "#b6fa40";
      ctx.fill(
        new Path2D(
          "M39 20h45L72 58Q66 84 40 84Q14 84 16 59h20Q35 67 43 67Q51 67 53 57l6-20H34z",
        ),
      );
      ctx.restore();
    }
    ctx.fillStyle = "#ffffff";
    ctx.font = "900 70px system-ui, sans-serif";
    ctx.fillText("JOGADOR", 208, top + 76);
    ctx.fillStyle = "#b6fa40";
    ctx.font = "700 24px system-ui, sans-serif";
    ctx.fillText("A REDE DE QUEM JOGA", 210, top + 112);
    // Main body with a generous crop, or a branded no-image fallback.
    const mediaY = top + 174,
      mediaH = format === "story" ? 1020 : 605;
    const mediaX = 64,
      mediaW = 952;
    ctx.save();
    box(ctx, mediaX, mediaY, mediaW, mediaH, 42);
    ctx.clip();
    ctx.fillStyle = "#17392d";
    ctx.fillRect(mediaX, mediaY, mediaW, mediaH);
    if (asset) {
      cover(
        ctx,
        asset.source,
        asset.width,
        asset.height,
        mediaX,
        mediaY,
        mediaW,
        mediaH,
      );
      const shade = ctx.createLinearGradient(
        0,
        mediaY + mediaH * 0.65,
        0,
        mediaY + mediaH,
      );
      shade.addColorStop(0, "transparent");
      shade.addColorStop(1, "rgba(0,0,0,.48)");
      ctx.fillStyle = shade;
      ctx.fillRect(mediaX, mediaY, mediaW, mediaH);
    } else {
      ctx.strokeStyle = "#487a57";
      ctx.lineWidth = 6;
      ctx.strokeRect(mediaX + 68, mediaY + 68, mediaW - 136, mediaH - 136);
      ctx.beginPath();
      ctx.moveTo(width / 2, mediaY + 68);
      ctx.lineTo(width / 2, mediaY + mediaH - 68);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(
        width / 2,
        mediaY + mediaH / 2,
        Math.min(130, mediaH / 4),
        0,
        Math.PI * 2,
      );
      ctx.stroke();
      ctx.fillStyle = "#b6fa40";
      ctx.font = "900 76px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("SEU JOGO.", width / 2, mediaY + mediaH / 2 - 10);
      ctx.fillStyle = "#fff";
      ctx.fillText("SUA HISTÓRIA.", width / 2, mediaY + mediaH / 2 + 80);
      ctx.textAlign = "left";
    }
    ctx.restore();
    ctx.strokeStyle = "#b6fa40";
    ctx.lineWidth = 4;
    box(ctx, mediaX, mediaY, mediaW, mediaH, 42);
    ctx.stroke();
    if (props.media[selected]?.video && asset) {
      ctx.fillStyle = "rgba(11,29,24,.90)";
      box(ctx, 86, mediaY + mediaH - 66, 276, 46, 23);
      ctx.fill();
      ctx.fillStyle = "#fff";
      ctx.font = "700 23px sans-serif";
      ctx.fillText("▶  VÍDEO NO APP", 107, mediaY + mediaH - 35);
    }
    const textY = mediaY + mediaH + 68;
    ctx.fillStyle = "#b6fa40";
    ctx.font = "800 26px system-ui, sans-serif";
    ctx.fillText("DA COMUNIDADE JOGADOR", 64, textY);
    ctx.fillStyle = "#ffffff";
    ctx.font = "800 54px system-ui, sans-serif";
    line(ctx, clean(props.author) || "Jogador", 64, textY + 68, 952);
    let captionY = textY + 132;
    if (props.handle) {
      ctx.fillStyle = "#b3ccbf";
      ctx.font = "600 29px system-ui, sans-serif";
      line(
        ctx,
        "@" + clean(props.handle).replace(/^@/, ""),
        64,
        textY + 108,
        952,
      );
    }
    ctx.fillStyle = "#d8e7de";
    ctx.font = "500 35px system-ui, sans-serif";
    fitLines(
      ctx,
      props.caption || "Confira este lance na comunidade!",
      952,
      format === "story" ? 3 : 2,
    ).forEach((part, index) =>
      ctx.fillText(part, 64, captionY + index * 48 + 30),
    );
    const footY = height - (format === "story" ? 240 : 180);
    ctx.fillStyle = "#b6fa40";
    box(ctx, 64, footY, 952, 100, 28);
    ctx.fill();
    ctx.fillStyle = "#152a1e";
    ctx.font = "900 39px system-ui, sans-serif";
    ctx.fillText("VEM PRO JOGADOR", 91, footY + 64);
    ctx.strokeStyle = "#152a1e";
    ctx.lineWidth = 5;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(920, footY + 67);
    ctx.lineTo(955, footY + 32);
    ctx.lineTo(955, footY + 57);
    ctx.moveTo(955, footY + 32);
    ctx.lineTo(930, footY + 32);
    ctx.stroke();
    ctx.fillStyle = "#ffffff";
    ctx.font = "700 35px system-ui, sans-serif";
    ctx.fillText("jogador.pages.dev", 64, footY + 150);
    ctx.font = "500 23px system-ui, sans-serif";
    ctx.fillStyle = "#c5d3cb";
    line(ctx, CANONICAL + "/post/" + props.postId, 64, footY + 184, 952);
    const blob = await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(Error("Não foi possível criar o PNG"))),
        "image/png",
      ),
    );
    return { blob, fallback: !asset };
  } finally {
    logo?.release();
    asset?.release();
  }
}

export default function InstagramShare(props: InstagramShareProps) {
  const dialog = useRef<HTMLDialogElement>(null),
    trigger = useRef<HTMLButtonElement>(null);
  const titleId = useId(),
    noteId = useId();
  const [open, setOpen] = useState(false),
    [format, setFormat] = useState<Format>("story"),
    [selected, setSelected] = useState(0);
  const [file, setFile] = useState<File | null>(null),
    [preview, setPreview] = useState(""),
    [notice, setNotice] = useState(""),
    [busy, setBusy] = useState(false),
    [fallback, setFallback] = useState(false);
  useEffect(() => {
    if (open && !dialog.current?.open) dialog.current?.showModal();
  }, [open]);
  const mediaKey = props.media.map((x) => x.url + String(x.video)).join("|");
  useEffect(() => {
    if (!open) return;
    let live = true;
    setBusy(true);
    setFile(null);
    setNotice("");
    setFallback(false);
    let objectUrl = "";
    renderInstagramCard(props, format, selected)
      .then((result) => {
        if (!live) return;
        objectUrl = URL.createObjectURL(result.blob);
        setPreview(objectUrl);
        setFallback(result.fallback);
        setFile(
          new File([result.blob], "jogador-" + format + ".png", {
            type: "image/png",
          }),
        );
      })
      .catch(() => {
        if (live) {
          setNotice(
            "Não foi possível gerar a imagem. Compartilhe o link da publicação.",
          );
          setPreview("");
        }
      })
      .finally(() => {
        if (live) setBusy(false);
      });
    return () => {
      live = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [
    open,
    format,
    selected,
    props.postId,
    props.author,
    props.handle,
    props.caption,
    mediaKey,
  ]);
  function close() {
    setOpen(false);
    dialog.current?.close();
    trigger.current?.focus();
  }
  const url = CANONICAL + "/post/" + props.postId;
  const nativeShare =
    !!file &&
    typeof navigator.share === "function" &&
    typeof navigator.canShare === "function" &&
    navigator.canShare({ files: [file] });
  async function share() {
    if (!file) return;
    try {
      await navigator.share({
        files: [file],
        title: "Jogador",
        text: "Confira no Jogador: " + url,
      });
    } catch (error: any) {
      if (error?.name !== "AbortError")
        setNotice(
          "O compartilhamento não abriu. Baixe a imagem e publique pelo Instagram.",
        );
    }
  }
  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setNotice("Link copiado! Adicione como figurinha de link no Story.");
    } catch {
      setNotice("Copie o endereço abaixo manualmente.");
    }
  }
  return (
    <>
      <button
        type="button"
        className="instaShareTrigger"
        ref={trigger}
        aria-label="Compartilhar no Instagram"
        title="Compartilhar no Instagram"
        onClick={() => setOpen(true)}
      >
        <Camera size={20} />
        {!props.compact && <span>Instagram</span>}
      </button>
      {open &&
        createPortal(
          <dialog
            ref={dialog}
            className="instaShareDialog"
            aria-labelledby={titleId}
            aria-describedby={noteId}
            onCancel={(e) => {
              e.preventDefault();
              close();
            }}
          >
            <header>
              <div>
                <span className="instaShareKicker">JOGADOR • COMPARTILHAR</span>
                <h2 id={titleId}>Seu lance no Instagram</h2>
              </div>
              <button
                type="button"
                aria-label="Fechar compartilhamento"
                onClick={close}
              >
                <X />
              </button>
            </header>
            <div className="instaShareContent">
              <p id={noteId}>
                Crie uma imagem personalizada do Jogador e leve sua publicação
                para o Instagram.
              </p>
              <div
                className="instaShareFormats"
                role="group"
                aria-label="Formato da imagem"
              >
                <button
                  type="button"
                  aria-pressed={format === "story"}
                  onClick={() => setFormat("story")}
                >
                  Story • 9:16
                </button>
                <button
                  type="button"
                  aria-pressed={format === "feed"}
                  onClick={() => setFormat("feed")}
                >
                  Feed • 4:5
                </button>
              </div>
              {props.media.length > 1 && (
                <label>
                  Imagem do post
                  <select
                    value={selected}
                    onChange={(e) => setSelected(Number(e.target.value))}
                  >
                    {props.media.map((m, i) => (
                      <option key={i} value={i}>
                        {m.video ? "Vídeo" : "Foto"} {i + 1}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <div className={"instaSharePreview " + format} aria-busy={busy}>
                {busy ? (
                  <span>
                    <ImagePlus /> Gerando imagem…
                  </span>
                ) : preview ? (
                  <img
                    src={preview}
                    alt={
                      "Prévia da imagem de " + props.author + " para Instagram"
                    }
                  />
                ) : (
                  <span>Prévia indisponível</span>
                )}
              </div>
              {fallback && !busy && (
                <p className="instaShareWarning">
                  Mídia indisponível: usamos um fundo esportivo com a marca
                  Jogador.
                </p>
              )}
              <div className="instaShareActions">
                {nativeShare && (
                  <button type="button" onClick={share}>
                    <Share2 size={18} /> Compartilhar imagem
                  </button>
                )}
                {file && preview && !busy ? (
                  <a
                    className="instaShareDownload"
                    href={preview}
                    onClick={(e) => e.stopPropagation()}
                    download={file.name}
                  >
                    <Download size={18} /> Baixar imagem
                  </a>
                ) : (
                  <button disabled>
                    <Download size={18} /> Baixar imagem
                  </button>
                )}
                <button type="button" onClick={copy}>
                  Copiar link
                </button>
              </div>
              <p className="instaShareHow">
                No Instagram, crie um Story ou publicação com a imagem baixada.
                No Story, cole o endereço copiado na figurinha de link. O
                Jogador não publica automaticamente na sua conta.
              </p>
              <a
                className="instaShareLink"
                href={url}
                onClick={(e) => e.stopPropagation()}
                target="_blank"
                rel="noreferrer"
              >
                {url}
              </a>
              {!!notice && <p role="status">{notice}</p>}
            </div>
          </dialog>,
          document.body,
        )}
    </>
  );
}
