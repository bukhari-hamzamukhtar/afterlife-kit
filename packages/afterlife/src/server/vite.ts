import type { IncomingMessage, ServerResponse } from "node:http";
import { handleSync, memoryBlob } from "./relay.ts";

/** Vite plugin: serves /api/sync during `vite dev` with the real relay handler over an in-memory blob store. */
export function afterlifeDevRelay() {
  const blob = memoryBlob();
  return {
    name: "afterlife-dev-relay",
    configureServer(server: { middlewares: { use: (fn: (req: IncomingMessage, res: ServerResponse, next: () => void) => void) => void } }) {
      server.middlewares.use(async (req, res, next) => {
        if (!req.url?.startsWith("/api/sync")) return next();
        const chunks: Buffer[] = [];
        for await (const c of req) chunks.push(c as Buffer);
        const body = req.method === "POST" ? Buffer.concat(chunks).toString("utf8") : undefined;
        const response = await handleSync(new Request(`http://localhost${req.url}`, { method: req.method, body }), blob);
        res.statusCode = response.status;
        response.headers.forEach((v, k) => res.setHeader(k, v));
        res.end(await response.text());
      });
    },
  };
}
