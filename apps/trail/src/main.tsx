import "@fontsource-variable/inter";
import "@fontsource/special-elite/400.css";
import "@afterlife/kit/theme.css";
import "./theme.css";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { AfterlifeProvider, Atmosphere, Bat, MascotProvider, Summoning, ToastProvider } from "@afterlife/kit";
import { registerSW } from "virtual:pwa-register";
import { App } from "./App";

registerSW({ immediate: true });

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <MascotProvider mascot={Bat}>
      <Atmosphere />
      <ToastProvider>
        <AfterlifeProvider app="trail" defaultSpaceName="My trip" fallback={<Summoning label="Lighting the lanterns…" />}>
          <Summoning label="Ghost Trail" once />
          <App />
        </AfterlifeProvider>
      </ToastProvider>
    </MascotProvider>
  </StrictMode>,
);
