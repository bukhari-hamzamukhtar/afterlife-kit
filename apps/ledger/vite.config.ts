import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";
import { afterlifeDevRelay } from "@afterlife/kit/vite";

export default defineConfig({
  server: { port: 5173, strictPort: true, host: true },
  resolve: { dedupe: ["react", "react-dom", "motion"] },
  plugins: [
    react(),
    afterlifeDevRelay(),
    VitePWA({
      registerType: "autoUpdate",
      includeAssets: ["icon.svg"],
      manifest: {
        name: "Ledger After Dark",
        short_name: "Ledger",
        description: "A shopkeeper's credit ledger that keeps working when the network dies.",
        theme_color: "#120b07",
        background_color: "#120b07",
        display: "standalone",
        start_url: "/",
        icons: [
          { src: "icon-192.png", sizes: "192x192", type: "image/png" },
          { src: "icon-512.png", sizes: "512x512", type: "image/png" },
          { src: "icon.svg", sizes: "any", type: "image/svg+xml", purpose: "any" },
        ],
      },
      workbox: {
        globPatterns: ["**/*.{js,css,html,svg,png,woff2}"],
        navigateFallbackDenylist: [/^\/api\//],
      },
    }),
  ],
});
