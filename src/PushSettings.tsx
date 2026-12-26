import React, { useEffect, useState } from "react";
import { db, read } from "./core";
const available = () =>
  "serviceWorker" in navigator &&
  "PushManager" in window &&
  "Notification" in window;
async function subReady() {
  return Promise.race([
    navigator.serviceWorker.ready,
    new Promise<never>((_, reject) =>
      setTimeout(
        () => reject(Error("Abra o aplicativo novamente para concluir.")),
        5000,
      ),
    ),
  ]);
}
const bytes = (s: string) =>
  Uint8Array.from(
    atob(
      s
        .replace(/-/g, "+")
        .replace(/_/g, "/")
        .padEnd(Math.ceil(s.length / 4) * 4, "="),
    ),
    (c) => c.charCodeAt(0),
  );
export async function signOutWithPush() {
  try {
    if (available()) {
      const reg = await navigator.serviceWorker.getRegistration(),
        sub = await reg?.pushManager.getSubscription();
      if (sub) {
        try {
          await read(
            db.rpc("push_device", {
              action: "remove",
              endpoint_url: sub.endpoint,
            }),
          );
        } finally {
          await sub.unsubscribe();
        }
      }
    }
  } catch {
    /* Delivery uses generic signals, even if sign-out occurs offline. */
  }
  await read(db.auth.signOut());
}
export default function PushSettings({ uid }: { uid: string }) {
  const [key, setKey] = useState(""),
    [enabled, setEnabled] = useState(false),
    [loaded, setLoaded] = useState(false),
    [busy, setBusy] = useState(false),
    [note, setNote] = useState("");
  const [supported] = useState(available);
  useEffect(() => {
    let live = true;
    if (!supported) {
      setLoaded(true);
      return;
    }
    async function init() {
      const [cfg, reg] = await Promise.all([
        fetch("/api/push", { cache: "no-store" })
          .then((r) => r.json())
          .catch(() => ({})),
        navigator.serviceWorker.getRegistration(),
      ]);
      const sub = await reg?.pushManager.getSubscription();
      if (live) {
        setKey(cfg.enabled ? cfg.key || "" : "");
      }
      let on = false;
      if (sub && Notification.permission === "granted")
        on = !!(await read(
          db.rpc("push_device", {
            action: "check",
            endpoint_url: sub.endpoint,
          }),
        ).catch(() => false));
      if (live) {
        setEnabled(on);
        setLoaded(true);
      }
    }
    init().catch(() => {
      if (live) setLoaded(true);
    });
    return () => {
      live = false;
    };
  }, [uid, supported]);
  async function toggle() {
    if (busy) return;
    setBusy(true);
    setNote("");
    try {
      if (!enabled && (await Notification.requestPermission()) !== "granted")
        throw Error(
          "Permissão não concedida. Você pode alterar nas configurações do navegador.",
        );
      const reg = await subReady();
      let sub = await reg.pushManager.getSubscription();
      if (enabled) {
        if (sub) {
          await read(
            db.rpc("push_device", {
              action: "remove",
              endpoint_url: sub.endpoint,
            }),
          );
          await sub.unsubscribe();
        }
        setEnabled(false);
        setNote("Notificações desativadas neste aparelho.");
      } else {
        if (!key) throw Error("Notificações ainda indisponíveis.");
        const expected = bytes(key);
        if (
          sub &&
          sub.options.applicationServerKey &&
          Array.from(
            new Uint8Array(sub.options.applicationServerKey),
          ).join() !== Array.from(expected).join()
        ) {
          await sub.unsubscribe();
          sub = null;
        }
        sub ||= await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: expected,
        });
        const data = sub.toJSON();
        try {
          await read(
            db.rpc("push_device", {
              action: "register",
              endpoint_url: sub.endpoint,
              browser_key: data.keys?.p256dh,
              browser_auth: data.keys?.auth,
            }),
          );
        } catch (err) {
          await sub.unsubscribe();
          throw err;
        }
        setEnabled(true);
        setNote("Notificações ativadas neste aparelho.");
      }
    } catch (e: any) {
      setNote(e?.message || "Não foi possível atualizar as notificações.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <section aria-label="Notificações no celular">
      <h2>Notificações no celular</h2>
      <p>
        Receba um aviso quando houver interações, mesmo com o aplicativo
        fechado. Nenhum conteúdo privado é exibido na tela bloqueada.
      </p>
      {!supported ? (
        <p>
          No iPhone ou iPad, instale o Jogador pela opção Adicionar à Tela de
          Início do Safari e abra pelo ícone. É preciso iOS/iPadOS 16.4 ou
          superior.
        </p>
      ) : !loaded ? (
        <p>Verificando disponibilidade…</p>
      ) : !key && !enabled ? (
        <p>As notificações push ainda não estão disponíveis.</p>
      ) : (
        <button className="btn primary" disabled={busy} onClick={toggle}>
          {enabled ? "Desativar neste aparelho" : "Ativar notificações"}
        </button>
      )}
      {note && <p role="status">{note}</p>}
    </section>
  );
}
