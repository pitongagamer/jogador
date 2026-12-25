import React, { useEffect, useRef, useState } from "react";
import { ArrowRight, Eye, EyeOff } from "lucide-react";
import { db, go, read } from "./core";
import {
  classifyAuthError,
  cooldownKey,
  genericConfirmation,
  genericRecovery,
  normalizedEmail,
  readCooldown,
  saveCooldown,
  secondsLeft,
  safeReturnPath,
} from "./authPolicy.mjs";

const siteKey = String(import.meta.env.VITE_TURNSTILE_SITE_KEY || "").trim();
type WidgetApi = {
  render: (el: HTMLElement, options: Record<string, any>) => string;
  remove: (id: string) => void;
};
let turnstileLoader: Promise<WidgetApi> | undefined;
const getStorage = () => {
  try {
    return window.localStorage;
  } catch {
    return undefined;
  }
};
function loadTurnstile() {
  const w = window as Window & { turnstile?: WidgetApi };
  if (w.turnstile) return Promise.resolve(w.turnstile);
  if (!turnstileLoader) {
    turnstileLoader = new Promise<WidgetApi>((resolve, reject) => {
      const script = document.createElement("script");
      script.src =
        "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
      script.async = true;
      script.onload = () =>
        w.turnstile ? resolve(w.turnstile) : reject(new Error("Turnstile"));
      script.onerror = () => {
        script.remove();
        reject(new Error("Turnstile"));
      };
      document.head.appendChild(script);
    }).catch((e) => {
      turnstileLoader = undefined;
      throw e;
    });
  }
  return turnstileLoader;
}
function Captcha({ onToken }: { onToken: (token: string) => void }) {
  const host = useRef<HTMLDivElement>(null);
  const [retry, setRetry] = useState(0);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let active = true,
      api: WidgetApi | undefined,
      id: string | undefined;
    onToken("");
    setFailed(false);
    loadTurnstile()
      .then((loaded) => {
        if (!active || !host.current) return;
        api = loaded;
        id = api.render(host.current, {
          sitekey: siteKey,
          language: "pt-br",
          size: "flexible",
          callback: (token: string) => {
            if (active) {
              setFailed(false);
              onToken(token);
            }
          },
          "expired-callback": () => {
            if (active) onToken("");
          },
          "error-callback": () => {
            if (active) {
              onToken("");
              setFailed(true);
            }
            return true;
          },
        });
      })
      .catch(() => {
        if (active) setFailed(true);
      });
    return () => {
      active = false;
      if (id && api) api.remove(id);
    };
  }, [retry, onToken]);
  return (
    <div>
      <div ref={host} />
      {failed && (
        <p role="alert">
          A verificação não carregou.{" "}
          <button type="button" onClick={() => setRetry((x) => x + 1)}>
            Tentar novamente
          </button>
        </p>
      )}
    </div>
  );
}
type Mode = "signup" | "login" | "recovery" | "resend" | "reset";
type Sent = "confirmation" | "recovery" | null;
export function AuthScreen({
  page,
  tell,
  returnTo = "/",
  resetAllowed = false,
}: {
  page: string;
  tell: (message: string) => void;
  returnTo?: string;
  resetAllowed?: boolean;
}) {
  const initial: Mode =
    page === "cadastro"
      ? "signup"
      : page === "senha"
        ? resetAllowed
          ? "reset"
          : "recovery"
        : "login";
  const [mode, setMode] = useState<Mode>(initial);
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState<Sent>(null);
  const [error, setError] = useState(
    page === "senha" && !resetAllowed
      ? "O link de recuperação não está ativo. Solicite um novo link."
      : "",
  );
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [captcha, setCaptcha] = useState("");
  const [captchaVersion, setCaptchaVersion] = useState(0);
  const [until, setUntil] = useState(() => readCooldown(getStorage()));
  const [now, setNow] = useState(Date.now());
  const lock = useRef(false);
  useEffect(() => {
    const tick = () => {
      setNow(Date.now());
      setUntil((previous) => Math.max(previous, readCooldown(getStorage())));
    };
    const interval = setInterval(tick, 1000);
    const sync = (e: StorageEvent) => {
      if (e.key === cooldownKey) tick();
    };
    window.addEventListener("storage", sync);
    return () => {
      clearInterval(interval);
      window.removeEventListener("storage", sync);
    };
  }, []);
  const remaining = secondsLeft(until, now);
  const sendsEmail = ["signup", "recovery", "resend"].includes(mode);
  const needsCaptcha = !!siteKey && mode !== "reset";
  const isPassword = ["signup", "login", "reset"].includes(mode);

  function changeMode(next: Mode) {
    if (lock.current) return;
    setMode(next);
    setShowPassword(false);
    setSent(null);
    setError("");
    setCaptcha("");
    setCaptchaVersion((x) => x + 1);
  }
  const setWait = (sec: number) => {
    const timestamp = saveCooldown(getStorage(), sec);
    setUntil(timestamp);
    setNow(Date.now());
  };

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (lock.current) return;
    const data = new FormData(e.currentTarget);
    const normalized = normalizedEmail(email);
    const password = String(data.get("password") || "");
    if (mode !== "reset" && !normalized) {
      setError("Informe seu e-mail.");
      return;
    }
    if ((mode === "signup" || mode === "reset") && password.length < 8) {
      setError("A senha deve ter pelo menos 8 caracteres.");
      return;
    }
    if (needsCaptcha && !captcha) {
      setError("Conclua a verificação antes de continuar.");
      return;
    }
    if (
      sendsEmail &&
      secondsLeft(Math.max(until, readCooldown(getStorage()))) > 0
    ) {
      setError("Aguarde o contador antes de solicitar outro e-mail.");
      return;
    }
    lock.current = true;
    setBusy(true);
    setError("");
    if (sendsEmail) setWait(60); // reserve before awaiting fetch to block repeat submits
    const options = { captchaToken: needsCaptcha ? captcha : undefined };
    try {
      if (mode === "reset") {
        await read(db.auth.updateUser({ password }));
        tell("Senha atualizada.");
        go("/");
        return;
      }
      if (mode === "recovery") {
        await read(
          db.auth.resetPasswordForEmail(normalized, {
            ...options,
            redirectTo: location.origin + "/senha",
          }),
        );
        setSent("recovery");
        return;
      }
      if (mode === "resend") {
        await read(
          db.auth.resend({
            type: "signup",
            email: normalized,
            options: { ...options, emailRedirectTo: location.origin + "/" },
          }),
        );
        setSent("confirmation");
        return;
      }
      const result = await read(
        mode === "signup"
          ? db.auth.signUp({
              email: normalized,
              password,
              options: { ...options, emailRedirectTo: location.origin + "/" },
            })
          : db.auth.signInWithPassword({
              email: normalized,
              password,
              options,
            }),
      );
      if (result.session) {
        go(safeReturnPath(returnTo));
        return;
      }
      // Supabase intentionally obfuscates existing accounts; no public email lookup.
      setSent("confirmation");
    } catch (err) {
      const problem = classifyAuthError(err);
      if (problem.wait && sendsEmail) setWait(problem.wait);
      if (problem.type === "existing" && mode === "signup")
        setSent("confirmation");
      else setError(problem.message);
    } finally {
      lock.current = false;
      setBusy(false);
      setCaptcha("");
      setCaptchaVersion((x) => x + 1);
    }
  }

  if (sent)
    return (
      <section className="empty" aria-live="polite">
        <h2>Confira seu e-mail</h2>
        <p>{sent === "recovery" ? genericRecovery : genericConfirmation}</p>
        <p>Verifique também o spam e o lixo eletrônico.</p>
        {remaining > 0 && (
          <small>Nova solicitação disponível em {remaining} s.</small>
        )}
        <div className="row">
          <button
            className="btn green"
            type="button"
            onClick={() => changeMode("login")}
          >
            Entrar
          </button>
          <button
            className="btn"
            type="button"
            onClick={() =>
              changeMode(sent === "recovery" ? "recovery" : "resend")
            }
          >
            Solicitar outro link
          </button>
        </div>
        {sent === "confirmation" && (
          <button type="button" onClick={() => changeMode("recovery")}>
            Esqueci a senha
          </button>
        )}
      </section>
    );

  const titles: Record<Mode, string> = {
    signup: "Crie sua conta",
    login: "Entre no Jogador",
    recovery: "Recuperar acesso",
    resend: "Reenviar confirmação",
    reset: "Nova senha",
  };
  const labels: Record<Mode, string> = {
    signup: "Cadastrar",
    login: "Entrar",
    recovery: "Enviar link",
    resend: "Reenviar confirmação",
    reset: "Salvar senha",
  };
  return (
    <section>
      <h1>{titles[mode]}</h1>
      <form onSubmit={submit} aria-busy={busy}>
        {mode !== "reset" && (
          <label>
            E-mail
            <input
              name="email"
              type="email"
              autoComplete="email"
              required
              value={email}
              disabled={busy}
              onChange={(e) => setEmail(e.target.value)}
            />
          </label>
        )}
        {isPassword && (
          <div className="authPassword">
            <label htmlFor="authPasswordInput">
              {mode === "login" ? "Senha" : "Senha · mínimo de 8 caracteres"}
            </label>
            <div className="passwordField">
              <input
                key={mode}
                id="authPasswordInput"
                name="password"
                type={showPassword ? "text" : "password"}
                autoComplete={
                  mode === "login" ? "current-password" : "new-password"
                }
                minLength={mode === "login" ? undefined : 8}
                required
                disabled={busy}
              />
              <button
                type="button"
                className="passwordToggle"
                aria-label={showPassword ? "Ocultar senha" : "Mostrar senha"}
                aria-pressed={showPassword}
                onClick={() => setShowPassword((v) => !v)}
                disabled={busy}
              >
                {showPassword ? <EyeOff size={20} /> : <Eye size={20} />}
              </button>
            </div>
          </div>
        )}
        {needsCaptcha && <Captcha key={captchaVersion} onToken={setCaptcha} />}
        {error && (
          <p role="alert" className="authError">
            {error}
          </p>
        )}
        {sendsEmail && remaining > 0 && (
          <p aria-live="polite">
            <small>Você poderá solicitar outro e-mail em {remaining} s.</small>
          </p>
        )}
        <button
          type="submit"
          className="btn dark"
          disabled={
            busy || (sendsEmail && remaining > 0) || (needsCaptcha && !captcha)
          }
        >
          {busy ? "Aguarde…" : labels[mode]} <ArrowRight />
        </button>
      </form>
      {mode !== "reset" && (
        <div className="authActions">
          {mode !== "login" && (
            <button
              type="button"
              disabled={busy}
              onClick={() => changeMode("login")}
            >
              Já tenho conta
            </button>
          )}
          {mode === "login" && (
            <button
              type="button"
              disabled={busy}
              onClick={() => changeMode("signup")}
            >
              Criar conta
            </button>
          )}
          {mode !== "recovery" && (
            <button
              type="button"
              disabled={busy}
              onClick={() => changeMode("recovery")}
            >
              Esqueci a senha
            </button>
          )}
          {mode !== "resend" && (
            <button
              type="button"
              disabled={busy}
              onClick={() => changeMode("resend")}
            >
              Reenviar confirmação
            </button>
          )}
        </div>
      )}
    </section>
  );
}
