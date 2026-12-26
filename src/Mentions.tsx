import React, { useRef, useState } from "react";
import { type Row } from "./core";
import "./mentions.css";

type Mention = {
  kind: "player" | "team";
  id: string;
  handle: string;
  name: string;
  token: string;
  path: string;
};
function candidates(players: Row[], teams: Row[]): Mention[] {
  return [
    ...players
      .filter((p) => p.username)
      .map((p) => ({
        kind: "player" as const,
        id: p.id,
        handle: p.username,
        name: p.name,
        token: "@" + p.username,
        path: "/atleta/" + p.username,
      })),
    ...teams
      .filter((t) => t.slug)
      .map((t) => ({
        kind: "team" as const,
        id: t.id,
        handle: t.slug,
        name: t.name,
        token: "@time:" + t.slug,
        path: "/times/" + t.slug,
      })),
  ];
}
const norm = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
function activeMention(text: string, cursor: number) {
  const before = text.slice(0, cursor);
  const found = before.match(
    /(?:^|[^\p{L}\p{N}_@])(@(?:time:)?[\p{L}\p{N}_-]*)$/iu,
  );
  if (!found) return null;
  return {
    start: cursor - found[1].length,
    end: cursor,
    query: norm(found[1].replace(/^@(?:time:)?/i, "")),
    teamOnly: /^@time:/i.test(found[1]),
  };
}
export function MentionEditor({
  value,
  onChange,
  players,
  teams,
  label = "Legenda da publicação",
  maxLength = 2000,
}: {
  value: string;
  onChange: (v: string) => void;
  players: Row[];
  teams: Row[];
  label?: string;
  maxLength?: number;
}) {
  const input = useRef<HTMLTextAreaElement>(null);
  const [cursor, setCursor] = useState(value.length);
  const [open, setOpen] = useState(false);
  const [index, setIndex] = useState(0);
  const match = open ? activeMention(value, cursor) : null;
  const options = match
    ? candidates(players, teams)
        .filter(
          (x) =>
            (!match.teamOnly || x.kind === "team") &&
            (norm(x.handle).includes(match.query) ||
              norm(x.name || "").includes(match.query)),
        )
        .sort(
          (a, b) =>
            Number(!norm(a.handle).startsWith(match.query)) -
            Number(!norm(b.handle).startsWith(match.query)),
        )
        .slice(0, 8)
    : [];
  const current = Math.min(index, Math.max(0, options.length - 1));
  function select(option: Mention) {
    if (!match) return;
    // Replace the entire token, including text after the caret if it is in the middle.
    const suffix = value.slice(match.end);
    const tail = suffix.match(/^[a-z0-9_-]*/i)?.[0] || "";
    const next =
      value.slice(0, match.start) +
      option.token +
      " " +
      suffix.slice(tail.length).replace(/^ /, "");
    if (next.length > maxLength) return;
    const end = match.start + option.token.length + 1;
    onChange(next);
    setOpen(false);
    setCursor(end);
    requestAnimationFrame(() => {
      input.current?.focus();
      input.current?.setSelectionRange(end, end);
      setOpen(false);
    });
  }
  function insertAt() {
    const field = input.current;
    const a = field?.selectionStart ?? value.length,
      b = field?.selectionEnd ?? a;
    const prefix = a > 0 && !/\s/.test(value[a - 1]) ? " @" : "@";
    const next = value.slice(0, a) + prefix + value.slice(b);
    if (next.length > maxLength) return;
    const end = a + prefix.length;
    onChange(next);
    setCursor(end);
    setIndex(0);
    setOpen(true);
    requestAnimationFrame(() => {
      field?.focus();
      field?.setSelectionRange(end, end);
    });
  }
  return (
    <div className="mentionEditor">
      <div className="spread">
        <span>Legenda</span>
        <button
          className="btn mentionAt"
          type="button"
          onClick={insertAt}
          aria-label="Mencionar jogador ou time"
        >
          @ Mencionar
        </button>
      </div>
      <textarea
        ref={input}
        name="caption"
        value={value}
        aria-label={label}
        maxLength={maxLength}
        placeholder="Escreva uma legenda… use @ para mencionar"
        onChange={(e) => {
          onChange(e.target.value);
          setCursor(e.target.selectionStart);
          setOpen(true);
          setIndex(0);
        }}
        onClick={(e) => {
          setCursor(e.currentTarget.selectionStart);
          setOpen(true);
          setIndex(0);
        }}
        onSelect={(e) => {
          setCursor(e.currentTarget.selectionStart);
        }}
        onBlur={() => setOpen(false)}
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            setOpen(false);
            return;
          }
          if (!options.length) return;
          if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            e.preventDefault();
            setIndex(
              (current + (e.key === "ArrowDown" ? 1 : options.length - 1)) %
                options.length,
            );
          } else if (e.key === "Enter") {
            e.preventDefault();
            select(options[current]);
          }
        }}
      />
      {match && (
        <div
          className="mentionOptions"
          role="group"
          aria-label="Sugestões de menção"
        >
          {options.length ? (
            options.map((x, i) => (
              <button
                type="button"
                key={x.kind + ":" + x.id}
                className={i === current ? "on" : ""}
                onPointerDown={(e) => e.preventDefault()}
                onClick={() => select(x)}
              >
                <span>
                  <b>{x.name}</b>
                  <small>@{x.handle}</small>
                </span>
                <small>{x.kind === "team" ? "Time" : "Jogador"}</small>
              </button>
            ))
          ) : (
            <small>Nenhum jogador ou time encontrado.</small>
          )}
        </div>
      )}
      <small className="mentionHint">
        Digite @ e selecione alguém ou um time.
      </small>
    </div>
  );
}
export function MentionText({
  text,
  players,
  teams,
}: {
  text?: string;
  players: Row[];
  teams: Row[];
}) {
  if (!text) return null;
  if (!text.includes("@")) return text;
  const matches = candidates(players, teams);
  const nodes: React.ReactNode[] = [];
  const regex =
    /(^|[^\p{L}\p{N}_@])(@(?:time:)?[a-z0-9_-]{1,50})(?![\p{L}\p{N}_-])/giu;
  let end = 0;
  for (const hit of text.matchAll(regex)) {
    const at = hit.index! + hit[1].length,
      token = hit[2].toLowerCase();
    const target =
      matches.find((x) => x.token === token) ||
      (!token.startsWith("@time:") &&
        matches.find((x) => x.kind === "team" && "@" + x.handle === token));
    if (!target) continue;
    nodes.push(
      text.slice(end, at),
      <a
        className="mentionLink"
        href={target.path}
        key={at}
        title={target.name}
      >
        @{target.handle}
      </a>,
    );
    end = at + hit[2].length;
  }
  nodes.push(text.slice(end));
  return <>{nodes}</>;
}
