import "@fontsource-variable/inter";
import "@fontsource/grenze-gotisch/400.css";
import "@afterlife/kit/theme.css";
import "./theme.css";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { AfterlifeProvider, Atmosphere, Summoning, ToastProvider } from "@afterlife/kit";
import { registerSW } from "virtual:pwa-register";
import { App } from "./App";

registerSW({ immediate: true });

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Atmosphere />
    <ToastProvider>
      <AfterlifeProvider app="ledger" defaultSpaceName="My shop" fallback={<Summoning label="Opening the ledger…" />}>
        <Summoning label="Ledger After Dark" once />
        <App />
      </AfterlifeProvider>
    </ToastProvider>
  </StrictMode>,
);
