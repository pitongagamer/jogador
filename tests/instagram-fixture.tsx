import React from "react";
import { createRoot } from "react-dom/client";
import InstagramShare from "../src/InstagramShare";
const nested = new URLSearchParams(location.search).has("clip");
const card = (
  <InstagramShare
    compact={nested}
    postId="12345678-1234-1234-1234-123456789abc"
    author="Bia Reis"
    handle="bia"
    caption="Treino concluído! Encontre novos jogadores, compartilhe seus melhores lances e faça parte da comunidade."
    media={[
      { url: "/campo/bia.webp" },
      { url: "/campo/bia.mp4", video: true },
      { url: "/missing-image.png" },
    ]}
  />
);
createRoot(document.querySelector("#root")!).render(
  <main
    onClick={(e) => {
      if ((e.target as HTMLElement).closest("a")) e.preventDefault();
    }}
  >
    <h1>Publicação de teste</h1>
    {nested ? (
      <dialog
        ref={(d) => {
          if (d && !d.open) d.showModal();
        }}
        aria-label="Vídeo em tela cheia"
      >
        {card}
      </dialog>
    ) : (
      card
    )}
  </main>,
);
