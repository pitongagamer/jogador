import React, { useEffect, useRef, useState } from "react";
import { Camera, RotateCcw, UserRound } from "lucide-react";
import { pic } from "./core";
type Offset = { x: number; y: number };
const center = { x: 0, y: 0 };
async function defaultAvatar(): Promise<File> {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 640;
  const context = canvas.getContext("2d");
  if (!context)
    throw Error("Não foi possível criar o avatar. Selecione uma foto.");
  context.fillStyle = "#e4edde";
  context.fillRect(0, 0, 640, 640);
  context.fillStyle = "#456a54";
  context.beginPath();
  context.arc(320, 230, 88, 0, Math.PI * 2);
  context.fill();
  context.beginPath();
  context.ellipse(320, 446, 158, 112, 0, Math.PI, Math.PI * 2);
  context.lineTo(478, 480);
  context.lineTo(162, 480);
  context.closePath();
  context.fill();
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, "image/jpeg", 0.86),
  );
  if (!blob)
    throw Error("Não foi possível criar o avatar. Selecione uma foto.");
  return new File([blob], "avatar.jpg", { type: "image/jpeg" });
}

export type Crop = () => Promise<File | undefined>;
export function Photo({
  path,
  output,
}: {
  path?: string;
  output: React.MutableRefObject<Crop>;
}) {
  const [file, setFile] = useState<File>(),
    [edit, setEdit] = useState(false),
    [img, setImg] = useState<HTMLImageElement>(),
    [error, setError] = useState(""),
    [zoom, setZoom] = useState(1),
    [offset, setOffset] = useState(center);
  const canvas = useRef<HTMLCanvasElement>(null),
    drag = useRef<Offset | null>(null);
  function reset() {
    setZoom(1);
    setOffset(center);
  }
  useEffect(() => {
    if (!edit) return;
    let alive = true;
    reset();
    setImg(undefined);
    setError("");
    const src = file ? URL.createObjectURL(file) : pic(path!);
    const photo = new Image();
    photo.crossOrigin = "anonymous";
    photo.onload = () => {
      if (alive) setImg(photo);
    };
    photo.onerror = () => {
      if (alive)
        setError("Não foi possível abrir a imagem. Escolha outra foto.");
    };
    photo.src = src;
    return () => {
      alive = false;
      if (file) URL.revokeObjectURL(src);
    };
  }, [file, edit, path]);
  const scale = img ? zoom / Math.min(img.width, img.height) : 1;
  const maxX = img ? (img.width * scale - 1) / 2 : 0,
    maxY = img ? (img.height * scale - 1) / 2 : 0;
  const x = Math.min(maxX, Math.max(-maxX, offset.x)),
    y = Math.min(maxY, Math.max(-maxY, offset.y));
  useEffect(() => {
    if (!img || !canvas.current) return;
    const c = canvas.current.getContext("2d")!;
    c.fillStyle = "#fff";
    c.fillRect(0, 0, 640, 640);
    const w = img.width * scale * 640,
      h = img.height * scale * 640;
    c.drawImage(img, 320 - w / 2 + x * 640, 320 - h / 2 + y * 640, w, h);
  }, [img, x, y, scale, edit]);
  output.current = async () => {
    if (!edit && path) return;
    if (!edit && !path) {
      if (error) throw Error(error);
      return defaultAvatar();
    }
    if (!img || !canvas.current || error)
      throw Error(error || "Escolha uma foto e aguarde a prévia.");
    const blob = await new Promise<Blob | null>((ok) =>
      canvas.current!.toBlob(ok, "image/jpeg", 0.92),
    );
    if (!blob) throw Error("Falha ao salvar o recorte.");
    return new File([blob], "perfil.jpg", { type: blob.type });
  };
  return (
    <div className="photoBox">
      {path && !edit && <img alt="Foto atual" src={pic(path)} />}
      {!path && !edit && (
        <div className="optionalAvatar" aria-label="Avatar padrão">
          <UserRound size={52} />
        </div>
      )}
      <div className="row">
        <label className="btn green">
          <Camera />
          {path ? "Trocar foto" : "Escolher foto"}
          <input
            className="visuallyhidden"
            type="file"
            accept="image/png,image/jpeg,image/webp"
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (!f) return;
              if (
                !["image/png", "image/jpeg", "image/webp"].includes(f.type) ||
                f.size > 5242880
              ) {
                setError("Escolha um JPG, PNG ou WebP de até 5 MB.");
                return;
              }
              setImg(undefined);
              setFile(f);
              setEdit(true);
            }}
          />
        </label>
        {(path || edit || error) && (
          <button
            type="button"
            onClick={() => {
              setFile(undefined);
              setEdit(path ? !edit : false);
              setError("");
            }}
          >
            {!path ? "Usar avatar padrão" : edit ? "Cancelar" : "Reenquadrar"}
          </button>
        )}
      </div>
      {error && <small role="alert">{error}</small>}
      {edit && !error ? (
        <>
          <small>
            Arraste a foto para posicionar o rosto dentro do círculo.
          </small>
          <div className="crop">
            <canvas
              ref={canvas}
              width="640"
              height="640"
              aria-label="Enquadramento da foto"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key.startsWith("Arrow")) {
                  e.preventDefault();
                  setOffset({
                    x:
                      x +
                      (e.key === "ArrowLeft"
                        ? -0.02
                        : e.key === "ArrowRight"
                          ? 0.02
                          : 0),
                    y:
                      y +
                      (e.key === "ArrowUp"
                        ? -0.02
                        : e.key === "ArrowDown"
                          ? 0.02
                          : 0),
                  });
                }
              }}
              onPointerDown={(e) => {
                if (!e.isPrimary) return;
                const el = e.currentTarget;
                el.setPointerCapture(e.pointerId);
                drag.current = {
                  x: e.clientX - x * el.clientWidth,
                  y: e.clientY - y * el.clientWidth,
                };
              }}
              onPointerMove={(e) => {
                if (
                  !drag.current ||
                  !e.currentTarget.hasPointerCapture(e.pointerId)
                )
                  return;
                setOffset({
                  x: (e.clientX - drag.current.x) / e.currentTarget.clientWidth,
                  y: (e.clientY - drag.current.y) / e.currentTarget.clientWidth,
                });
              }}
              onLostPointerCapture={() => (drag.current = null)}
            />
          </div>
          <div className="row">
            <label>Zoom</label>
            <input
              aria-label="Zoom"
              type="range"
              min="1"
              max="4"
              step=".01"
              value={zoom}
              onChange={(e) => {
                let z = +e.target.value;
                setOffset({ x: (x * z) / zoom, y: (y * z) / zoom });
                setZoom(z);
              }}
            />
            <button aria-label="Centralizar" type="button" onClick={reset}>
              <RotateCcw />
            </button>
          </div>
          <small>O recorte será aplicado ao salvar o perfil.</small>
        </>
      ) : (
        <small>
          {!path
            ? "Foto opcional. Se preferir, usaremos um avatar padrão. "
            : ""}
          JPG, PNG ou WebP · até 5 MB
        </small>
      )}
    </div>
  );
}
