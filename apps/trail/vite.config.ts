import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";
import { afterlifeDevRelay } from "@afterlife/kit/vite";

export default defineConfig({
  server: { port: 5174, strictPort: true, host: true },
  resolve: { dedupe: ["react", "react-dom", "motion"] },
  plugins: [
    react(),
    afterlifeDevRelay(),
    VitePWA({
      registerType: "autoUpdate",
      includeAssets: ["icon.svg"],
      manifest: {
        name: "Ghost Trail",
        short_name: "Ghost Trail",
        description: "Safety check-ins for groups in places with no signal.",
        theme_color: "#070b10",
        background_color: "#070b10",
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
        maximumFileSizeToCacheInBytes: 3 * 1024 * 1024,
        runtimeCaching: [
          {
            // Map tiles: cache-first, shared with the "Close & lock" offline downloader.
            urlPattern: /^https:\/\/a\.basemaps\.cartocdn\.com\//,
            handler: "CacheFirst",
            options: { cacheName: "trail-tiles", expiration: { maxEntries: 6000, maxAgeSeconds: 60 * 60 * 24 * 60 }, cacheableResponse: { statuses: [0, 200] } },
          },
        ],
      },
    }),
  ],
});
