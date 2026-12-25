import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
export const db = createClient(
  "https://zierjtacgmampicregxt.supabase.co",
  "sb_publishable_GBXcmwfJeOyagx06g221dQ_FS6D-XzQ",
);
export type Row = Record<string, any>;
export const sports = ["Futebol", "Futsal", "Futebol society"];
export const positions = [
  "Goleiro",
  "Zagueiro",
  "Lateral esquerdo",
  "Lateral direito",
  "Volante",
  "Meia",
  "Ponta esquerda",
  "Ponta direita",
  "Atacante",
  "Fixo",
  "Ala",
  "Pivô",
];
export const states =
  "AC AL AP AM BA CE DF ES GO MA MT MS MG PA PB PR PE PI RJ RN RS RO RR SC SP SE TO".split(
    " ",
  );
export const profile = z.object({
  username: z
    .string()
    .regex(
      /^[a-z0-9_]{3,30}$/,
      "Use de 3 a 30 letras minúsculas, números ou _",
    ),
  name: z
    .string()
    .trim()
    .min(2, "Informe seu nome esportivo.")
    .max(70, "Use até 70 caracteres no nome."),
  city: z
    .string()
    .trim()
    .min(1, "Informe sua cidade.")
    .max(100, "Informe apenas o município."),
  uf: z.string().refine((v) => states.includes(v), "Escolha a UF."),
  height: z.coerce
    .number()
    .int("Informe a altura em centímetros inteiros.")
    .min(80, "Altura mínima: 80 cm.")
    .max(250, "Altura máxima: 250 cm."),
  age: z.coerce
    .number()
    .int("Informe a idade em anos.")
    .min(13, "A idade mínima é 13 anos.")
    .max(100, "Informe uma idade válida."),
  sport: z.string().refine((v) => sports.includes(v), "Escolha a modalidade."),
  pos: z.string().refine((v) => positions.includes(v), "Escolha sua posição."),
  dominant: z.string(),
  availability: z.string(),
});
export const href = (p: Row) => "/atleta/" + p.username;
export function go(url: string) {
  history.pushState({}, "", url);
  dispatchEvent(new Event("popstate"));
  scrollTo(0, 0);
}
export const date = (d: string) =>
  new Date(d).toLocaleString("pt-BR", {
    dateStyle: "short",
    timeStyle: "short",
  });
export function form(e: any): Row {
  return Object.fromEntries(new FormData(e.currentTarget));
}
export async function read(req: any): Promise<any> {
  const { data, error } = await req;
  if (error) throw error;
  return data;
}
export const rpc = (op: string, d: Row) => read(db.rpc("action", { op, d }));
export const pic = (s: string) =>
  db.storage.from("media").getPublicUrl(s).data.publicUrl;
export async function validateMedia(file: File, room = "", video = false) {
  if (!file?.size) throw Error("Selecione um arquivo.");
  if (
    ![
      "image/jpeg",
      "image/png",
      "image/webp",
      ...(video ? ["video/mp4", "video/webm"] : []),
    ].includes(file.type) ||
    file.size > (room ? 5 : video ? 40 : 5) * 1048576
  )
    throw Error("Verifique o formato e o tamanho do arquivo.");
  if (file.type.startsWith("video")) {
    const el = document.createElement("video");
    const url = URL.createObjectURL(file);
    el.preload = "metadata";
    try {
      await new Promise((ok, no) => {
        const timeout = setTimeout(
          () => no(Error("Não foi possível ler a duração do vídeo.")),
          10000,
        );
        el.onloadedmetadata = () => {
          clearTimeout(timeout);
          el.duration <= 90 ? ok(true) : no(Error("Envie até 90 segundos."));
        };
        el.onerror = () => {
          clearTimeout(timeout);
          no(Error("Vídeo incompatível."));
        };
        el.src = url;
      });
    } finally {
      el.onloadedmetadata = null;
      el.onerror = null;
      el.removeAttribute("src");
      URL.revokeObjectURL(url);
    }
  }
}
export async function upload(file: File, id: string, room = "", video = false) {
  await validateMedia(file, room, video);
  const path =
    (room ? room + "/" : "") +
    id +
    "/" +
    crypto.randomUUID() +
    "." +
    file.type.split("/")[1];
  await read(db.storage.from(room ? "chat" : "media").upload(path, file));
  return path;
}
export const tables = [
  "player_directory",
  "team_members",
  "teams",
  "team_challenges",
  "matches",
  "follows",
  "invitations",
  "conversations",
  "notifications",
  "receipts",
  "saves",
];
// The public API returns only a bounded number of rows per request.
async function readDirectoryPages(table: string): Promise<Row[]> {
  const size = 500;
  const rows: Row[] = [];
  for (let start = 0; ; start += size) {
    const page = await read(
      db
        .from(table)
        .select("*")
        .order("id")
        .range(start, start + size - 1),
    );
    rows.push(...page);
    if (page.length < size) return rows;
  }
}
export async function loadAll(uid: string) {
  const entries = await Promise.all(
    tables.slice(0, uid ? undefined : 5).map(async (t) => {
      if (["player_directory", "teams", "team_members"].includes(t))
        return [t, await readDirectoryPages(t)];
      let req = db.from(t).select("*");
      if (t === "notifications")
        req = req.order("created", { ascending: false }).limit(80);
      if (t === "follows") req = req.eq("actor", uid);
      return [t, await read(req)];
    }),
  );
  return {
    ...Object.fromEntries(
      entries.map(([key, value]) => [
        key === "player_directory" ? "athletes" : key,
        value,
      ]),
    ),
    plan: uid ? await read(db.rpc("my_plan")) : "FREE",
  };
}
