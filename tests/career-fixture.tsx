import React from "react";
import { createRoot } from "react-dom/client";
import CareerHistory from "../src/CareerHistory";
const params = new URLSearchParams(location.search);
const plan = params.get("plan") || "PRO",
  own = !params.has("guest");
createRoot(document.querySelector("#root")!).render(
  <main style={{ maxWidth: 960, margin: "auto" }}>
    <CareerHistory
      playerId="11111111-1111-4111-8111-111111111111"
      own={own}
      plan={plan}
      enabled={plan !== "FREE"}
      teams={[
        { id: "22222222-2222-4222-8222-222222222222", name: "Clube Oficial" },
      ]}
    />
  </main>,
);
