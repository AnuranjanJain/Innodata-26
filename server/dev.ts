import { createServer } from "vite";
import { serve } from "./api.ts";
const server = serve((request, response) => {
  vite.then((app) => app.middlewares(request, response, () => {
    response.writeHead(404);
    response.end();
  })).catch(() => {
    response.writeHead(500);
    response.end("Vite could not start.");
  });
});
const vite = createServer({ server: { middlewareMode: true, hmr: { server } } });
await vite;
