// Servidor local para probar sin Vercel ni base de datos real:
//   node dev-server.mjs   ->  http://localhost:3000
// Sirve los archivos estáticos y /api/votes con un Redis simulado en memoria
// (las respuestas se pierden al cerrar). Funciona con Node 14+.
import http from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import handler from "./api/votes.js";

const ROOT = fileURLToPath(new URL(".", import.meta.url));
const PORT = Number(process.env.PORT) || 3000;
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json", ".css": "text/css" };

// Redis simulado: imita la API REST de Upstash para HGET, HSET, HDEL y HGETALL.
const mem = new Map();
process.env.KV_REST_API_URL = process.env.KV_REST_API_URL || "memory://";
process.env.KV_REST_API_TOKEN = process.env.KV_REST_API_TOKEN || "local";
if (process.env.KV_REST_API_URL === "memory://") {
  globalThis.fetch = async (_url, { body }) => {
    const [cmd, key, field, value] = JSON.parse(body);
    const h = mem.get(key) || new Map();
    mem.set(key, h);
    let result = null;
    if (cmd === "HGET") result = h.get(field) ?? null;
    else if (cmd === "HSET") { result = h.has(field) ? 0 : 1; h.set(field, value); }
    else if (cmd === "HDEL") result = h.delete(field) ? 1 : 0;
    else if (cmd === "HGETALL") result = [...h].flat();
    return { ok: true, status: 200, json: async () => ({ result }) };
  };
}

function wrap(res) {
  res.status = (c) => { res.statusCode = c; return res; };
  res.json = (o) => { res.setHeader("Content-Type", "application/json; charset=utf-8"); res.end(JSON.stringify(o)); return res; };
  return res;
}

http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://localhost");
  if (url.pathname === "/api/votes") {
    let raw = "";
    for await (const chunk of req) raw += chunk;
    try { req.body = raw ? JSON.parse(raw) : undefined; } catch { req.body = raw; }
    return handler(req, wrap(res));
  }
  const file = normalize(join(ROOT, url.pathname === "/" ? "index.html" : decodeURIComponent(url.pathname)));
  if (!file.startsWith(ROOT) || file.includes("node_modules") || /[\\/]\./.test(file.slice(ROOT.length))) { res.statusCode = 404; return res.end(); }
  try {
    const data = await readFile(file);
    res.setHeader("Content-Type", TYPES[extname(file)] || "application/octet-stream");
    res.end(data);
  } catch { res.statusCode = 404; res.end("No encontrado"); }
}).listen(PORT, () => console.log(`Listo en http://localhost:${PORT}`));
