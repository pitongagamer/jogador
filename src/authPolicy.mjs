// Client-side UX guard. The Auth provider, not local storage, enforces real limits.
export const cooldownKey = "jogador-auth-email-until";
export const genericConfirmation =
  "Se for possível enviar uma confirmação para esse e-mail, você receberá um link. Se já tem uma conta, entre ou recupere a senha.";
export const genericRecovery =
  "Se houver uma conta associada a esse e-mail, você receberá um link de recuperação.";
export const normalizedEmail = (email) =>
  String(email || "")
    .trim()
    .toLowerCase();
export const secondsLeft = (until, now = Date.now()) =>
  Math.max(0, Math.ceil((Number(until || 0) - now) / 1000));
export function classifyAuthError(error) {
  const code = String(error?.code || "").toLowerCase();
  const message = String(error?.message || "").toLowerCase();
  if (
    code === "over_email_send_rate_limit" ||
    message.includes("email rate limit exceeded")
  )
    return {
      type: "email-limit",
      wait: 300,
      message:
        "O limite de envio de e-mails foi atingido. Aguarde antes de tentar novamente. No serviço padrão, a liberação pode levar até uma hora. Se já tem conta, tente entrar.",
    };
  if (
    code === "over_request_rate_limit" ||
    code === "over_sms_send_rate_limit" ||
    Number(error?.status) === 429 ||
    message.includes("rate limit") ||
    message.includes("too many requests")
  )
    return {
      type: "request-limit",
      wait: 60,
      message:
        "Muitas tentativas em pouco tempo. Aguarde o contador e tente novamente.",
    };
  if (
    ["user_already_exists", "email_exists"].includes(code) ||
    message.includes("user already registered")
  )
    return { type: "existing", wait: 60, message: genericConfirmation };
  if (code === "email_not_confirmed" || message.includes("email not confirmed"))
    return {
      type: "unconfirmed",
      wait: 0,
      message:
        "Confirme seu e-mail antes de entrar. Você pode solicitar um novo link de confirmação.",
    };
  if (
    code === "invalid_credentials" ||
    message.includes("invalid login credentials")
  )
    return {
      type: "invalid",
      wait: 0,
      message:
        "E-mail ou senha incorretos. Confira os dados ou recupere sua senha.",
    };
  if (code === "captcha_failed" || message.includes("captcha"))
    return {
      type: "captcha",
      wait: 0,
      message:
        "Não foi possível validar a proteção contra robôs. Refaça a verificação e tente novamente.",
    };
  if (
    code === "weak_password" ||
    message.includes("password should") ||
    message.includes("weak password")
  )
    return {
      type: "password",
      wait: 0,
      message: "Escolha uma senha mais forte, com pelo menos 8 caracteres.",
    };
  if (
    code === "email_address_invalid" ||
    code === "validation_failed" ||
    message.includes("unable to validate email")
  )
    return {
      type: "validation",
      wait: 0,
      message: "Confira os dados informados e tente novamente.",
    };
  if (
    code === "email_address_not_authorized" ||
    message.includes("email address not authorized")
  )
    return {
      type: "email-provider",
      wait: 0,
      message:
        "O envio de e-mail ainda não está disponível para este endereço. Entre em contato com o suporte.",
    };
  if (
    message.includes("failed to fetch") ||
    message.includes("network") ||
    code === "request_timeout"
  )
    return {
      type: "network",
      wait: 0,
      message:
        "Não foi possível conectar. Confira sua internet e tente novamente.",
    };
  return {
    type: "unknown",
    wait: 0,
    message: "Não foi possível concluir. Tente novamente mais tarde.",
  };
}
export function readCooldown(storage) {
  try {
    return Number(storage?.getItem(cooldownKey)) || 0;
  } catch {
    return 0;
  }
}
export function saveCooldown(storage, seconds, now = Date.now()) {
  const until = Math.max(readCooldown(storage), now + seconds * 1000);
  try {
    storage?.setItem(cooldownKey, String(until));
  } catch {}
  return until;
}

// Only return to known internal app routes; never honor external redirect URLs.
export function safeReturnPath(value) {
  const path = String(value || "/");
  if (!path.startsWith("/") || path.startsWith("//") || path.includes("\\"))
    return "/";
  try {
    const parsed = new URL(path, "https://jogador.local");
    if (parsed.origin !== "https://jogador.local") return "/";
    if (
      !/^\/(?:|(?:explorar|jogadores|atleta|times|post|postar|painel|mensagens|avisos|salvos|propostas|desafios|editar|pro)(?:\/[a-zA-Z0-9_-]+)?)$/.test(
        parsed.pathname,
      )
    )
      return "/";
    return parsed.pathname + parsed.search;
  } catch {
    return "/";
  }
}
