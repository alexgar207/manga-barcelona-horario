// API de respuestas del grupo.
//   GET    /api/votes                          -> { votes: [{ name, picks, updatedAt }] }
//   POST   /api/votes { name, picks, token, previousName? }  guarda o actualiza tu plan
//   DELETE /api/votes { name, token }           borra tu plan
//
// Cada persona tiene un "token" secreto que su navegador genera y guarda; solo
// quien envió un nombre puede cambiarlo o borrarlo. Con la cabecera
// x-admin-key = ADMIN_KEY (variable de entorno opcional) se puede borrar cualquiera.
//
// Base de datos: Redis de Upstash por su API REST. En Vercel, al añadir
// "Upstash for Redis" desde Storage se crean solas KV_REST_API_URL y KV_REST_API_TOKEN.
import { createHash } from "node:crypto";

const KEY = "mbcn26:votes";
const MAX_PICKS = 200;

export async function redis(command) {
  const url = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token) {
    const err = new Error("Falta conectar la base de datos (Upstash Redis) en Vercel.");
    err.status = 503;
    throw err;
  }
  const r = await fetch(url, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify(command),
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok || data.error) throw new Error(data.error || `Redis respondió ${r.status}`);
  return data.result;
}

const hash = (s) => createHash("sha256").update(String(s)).digest("hex");
const keyOf = (name) =>
  String(name).trim().toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\s+/g, " ");
const cleanName = (n) => (typeof n === "string" ? n.trim().replace(/\s+/g, " ").slice(0, 40) : "");

function cleanPicks(picks) {
  const out = {};
  let n = 0;
  if (!picks || typeof picks !== "object") return out;
  for (const day of ["sab", "dom", "lun", "mar"]) {
    const d = picks[day];
    if (!d || typeof d !== "object") continue;
    for (const [row, id] of Object.entries(d)) {
      if (n >= MAX_PICKS) break;
      if (typeof row !== "string" || typeof id !== "string" || row.length > 20 || id.length > 300) continue;
      (out[day] = out[day] || {})[row] = id;
      n++;
    }
  }
  return out;
}

async function readAll() {
  const flat = (await redis(["HGETALL", KEY])) || [];
  const rows = {};
  for (let i = 0; i < flat.length; i += 2) {
    try { rows[flat[i]] = JSON.parse(flat[i + 1]); } catch { /* fila corrupta: se ignora */ }
  }
  return rows;
}

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  try {
    let body = req.body;
    if (typeof body === "string") { try { body = JSON.parse(body); } catch { body = {}; } }
    body = body || {};

    if (req.method === "GET") {
      const rows = await readAll();
      const votes = Object.values(rows)
        .map(({ name, picks, updatedAt }) => ({ name, picks, updatedAt }))
        .sort((a, b) => a.name.localeCompare(b.name, "es"));
      return res.status(200).json({ votes });
    }

    if (req.method === "POST") {
      const name = cleanName(body.name);
      const token = typeof body.token === "string" ? body.token : "";
      if (!name) return res.status(400).json({ error: "Escribe tu nombre." });
      if (token.length < 16) return res.status(400).json({ error: "Falta el identificador del navegador." });
      const key = keyOf(name);
      const tokenHash = hash(token);
      const current = await redis(["HGET", KEY, key]);
      if (current) {
        const prev = JSON.parse(current);
        if (prev.tokenHash !== tokenHash)
          return res.status(409).json({ error: `El nombre «${prev.name}» ya lo ha usado otra persona. Prueba con otro (p. ej. añade la inicial del apellido).` });
      }
      const row = { name, picks: cleanPicks(body.picks), updatedAt: Date.now(), tokenHash };
      await redis(["HSET", KEY, key, JSON.stringify(row)]);
      // Si cambió de nombre, se borra su respuesta anterior (solo si es suya).
      const prevName = cleanName(body.previousName);
      if (prevName && keyOf(prevName) !== key) {
        const old = await redis(["HGET", KEY, keyOf(prevName)]);
        if (old && JSON.parse(old).tokenHash === tokenHash) await redis(["HDEL", KEY, keyOf(prevName)]);
      }
      return res.status(200).json({ ok: true });
    }

    if (req.method === "DELETE") {
      const key = keyOf(cleanName(body.name));
      const current = key && (await redis(["HGET", KEY, key]));
      if (!current) return res.status(200).json({ ok: true });
      const admin = process.env.ADMIN_KEY && req.headers["x-admin-key"] === process.env.ADMIN_KEY;
      if (!admin && JSON.parse(current).tokenHash !== hash(body.token || ""))
        return res.status(403).json({ error: "Solo puedes borrar tu propia respuesta." });
      await redis(["HDEL", KEY, key]);
      return res.status(200).json({ ok: true });
    }

    res.setHeader("Allow", "GET, POST, DELETE");
    return res.status(405).json({ error: "Método no permitido." });
  } catch (e) {
    console.error(e);
    return res.status(e.status || 500).json({ error: e.status ? e.message : "Error del servidor. Inténtalo de nuevo." });
  }
}
