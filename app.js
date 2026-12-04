// Manga Barcelona 2026 · planes del grupo (React sin build: React UMD + htm).
{
const DATA = window.PROGRAMA;
const { useState, useEffect, useMemo, useRef } = React;
const html = htm.bind(React.createElement);

const DAYS = [["sab", "Sáb", "5 dic"], ["dom", "Dom", "6 dic"], ["lun", "Lun", "7 dic"], ["mar", "Mar", "8 dic"]];
const SALAS = ["GRAN ESCENARIO", "MANGA STREAM", "MATSURI STAGE", "AUDITORIO", "SALA KITSUNE 4.1", "SALA MANGA ACADEMY 5.3", "SALA KAERU 5.2", "SALA KOI 4.2", "COOL JAPAN", "NIHON RYORI", "MEET & GREET 1", "MEET & GREET 2", "ZONA TCG"];
const TK = { "Masterclass": "Masterclass", "Q&A": "QA", "Presentación": "Presentacion", "Firmas": "Firmas", "Concierto": "Concierto", "Show/Escenario": "Show", "Taller": "Taller", "Proyección": "Proyeccion", "Panel": "Panel", "Otro": "Otro" };
const ALL = "Todo el día";
const API = "/api/votes";
const POLL_MS = 15000;

const m = (h) => { const [a, b] = h.split(":"); return a * 60 + +b; };
const nice = (s) => s.split(" ").map((w) => /^\d/.test(w) || w === "&" || w === "TCG" ? w : w[0] + w.slice(1).toLowerCase()).join(" ");

// Cada actividad tiene un id estable y una fila (franja de 30 min según su hora de inicio).
// Lo que dura 5 h o más (torneos) va a la fila "Todo el día".
const BYID = {};
for (const d in DATA) DATA[d].forEach((e) => {
  e.id = `${d}|${e.s}|${e.sala}|${e.t}`;
  const st = m(e.s);
  e.row = m(e.e) - st >= 300 ? ALL : String(Math.floor(st / 60)).padStart(2, "0") + (st % 60 >= 30 ? ":30" : ":00");
  BYID[e.id] = e;
});
const rowSort = (a, b) => a === ALL ? -1 : b === ALL ? 1 : a.localeCompare(b);
const ROWS = {};
for (const d in DATA) ROWS[d] = [...new Set(DATA[d].map((e) => e.row))].sort(rowSort);
const overlaps = (a, b) => a.row !== ALL && b.row !== ALL && m(a.s) < m(b.e) && m(b.s) < m(a.e);

const load = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } };
const store = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
const cleanPicks = (p) => { const o = {}; for (const d in p || {}) for (const r in p[d] || {}) if (BYID[p[d][r]]) (o[d] = o[d] || {})[r] = p[d][r]; return o; };
const countPicks = (p) => Object.values(p).reduce((n, x) => n + Object.keys(x).length, 0);
const sameName = (a, b) => a.trim().toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "") === b.trim().toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
const planText = (name, p) => [`Plan de ${name || "(sin nombre)"} · Manga Barcelona 2026`, ...DAYS.map(([k, a, b]) => {
  const l = Object.values(p[k] || {}).map((id) => BYID[id]).sort((x, y) => m(x.s) - m(y.s));
  return l.length ? `\n${a} ${b}\n` + l.map((e) => `  ${e.s}–${e.e}  ${e.t} (${nice(e.sala)})`).join("\n") : "";
})].join("\n").trim();

// Identificador secreto de este navegador: demuestra que un nombre es tuyo.
function getToken() {
  let t = load("mbcn26-token");
  if (!t) {
    t = (crypto.randomUUID ? crypto.randomUUID() : Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, "0")).join("")) + "-" + Date.now();
    store("mbcn26-token", t);
  }
  return t;
}

async function api(method, body) {
  const r = await fetch(API, { method, headers: body ? { "Content-Type": "application/json" } : {}, body: body ? JSON.stringify(body) : undefined });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data.error || `Error ${r.status}`);
  return data;
}

function Card({ e, sel, busy, onPick, friends }) {
  return html`<button className=${"card" + (sel ? " sel" : "") + (busy ? " busy" : "")} style=${{ "--k": `var(--c-${TK[e.tipo]})` }} aria-pressed=${sel} onClick=${() => onPick(e)}>
    <span className="h">${e.s}–${e.e}</span><span className="sl">${nice(e.sala)}</span>
    <span className="ti">${e.t}${e.star && html`<span className="tag">★</span>`}${e.ticket && html`<span className="tag tk">ticket</span>`}</span>
    ${e.g && !e.t.includes(e.g) && html`<span className="g">${e.g}</span>`}
    <span className="ty">${e.tipo}</span>
    ${friends.length > 0 && html`<span className="fr">👥 ${friends.join(", ")}</span>`}
  </button>`;
}

function Grid({ day, picks, setPick, filter, onlyStar, votes, myName }) {
  const sel = picks[day] || {};
  const chosen = Object.values(sel).map((id) => BYID[id]);
  const who = useMemo(() => {
    const o = {};
    for (const v of votes) {
      if (myName && sameName(v.name, myName)) continue;
      for (const r in v.picks[day] || {}) { const id = v.picks[day][r]; (o[id] = o[id] || []).push(v.name); }
    }
    return o;
  }, [votes, day, myName]);
  let shown = 0;
  const rows = ROWS[day].map((r) => {
    const inRow = DATA[day].filter((e) => e.row === r);
    return html`<div className=${"row" + (sel[r] ? " picked" : "")} key=${r}><div className="t">${r}</div>
      ${SALAS.map((s) => html`<div className="c" key=${s}>${inRow
        .filter((e) => e.sala === s && (!filter || e.tipo === filter) && (!onlyStar || e.star || e.ticket))
        .sort((a, b) => m(a.s) - m(b.s))
        .map((e) => { shown++; return html`<${Card} key=${e.id} e=${e} sel=${sel[r] === e.id} busy=${chosen.some((c) => c.row !== r && overlaps(c, e))} onPick=${setPick} friends=${who[e.id] || []}/>`; })}</div>`)}
    </div>`;
  });
  return shown
    ? html`<div className="grid"><div className="row hd"><div className="t">Hora</div>${SALAS.map((s) => html`<div key=${s}>${nice(s)}</div>`)}</div>${rows}</div>`
    : html`<div className="empty">No hay actividades con este filtro.</div>`;
}

function Results({ day, votes, status }) {
  if (status) return html`<div className="empty">${status}</div>`;
  const people = votes.filter((v) => countPicks(v.picks) > 0);
  if (!people.length) return html`<div className="empty">Todavía nadie ha enviado su plan.</div>`;
  const rows = [...new Set(people.flatMap((p) => Object.keys(p.picks[day] || {})))].sort(rowSort);
  return html`<div className="res"><table>
    <thead><tr><th className="h">Hora</th>${people.map((p) => html`<th key=${p.name}>${p.name}</th>`)}</tr></thead>
    <tbody>${rows.length ? rows.map((r) => {
      const ids = people.map((p) => (p.picks[day] || {})[r]);
      const cnt = {}; ids.forEach((i) => i && (cnt[i] = (cnt[i] || 0) + 1));
      return html`<tr key=${r}><th className="h">${r}</th>${people.map((p, i) => {
        const e = BYID[ids[i]];
        return html`<td key=${p.name} className=${e && cnt[e.id] > 1 ? "same" : ""}>${e ? html`<b>${e.t}</b><small>${e.s}–${e.e} · ${nice(e.sala)}</small>` : html`<small>—</small>`}</td>`;
      })}</tr>`;
    }) : html`<tr><td colSpan=${people.length + 1}><small>Nadie ha elegido nada este día.</small></td></tr>`}</tbody>
  </table></div><p className="note">${people.length} ${people.length === 1 ? "persona ha" : "personas han"} respondido. En rojo claro: actividades que ha elegido más de una persona. Se actualiza solo cada 15 s.</p>`;
}

function App() {
  const saved = load("mbcn26g") || {};
  const [day, setDay] = useState(DATA[location.hash.slice(1)] ? location.hash.slice(1) : saved.day || "sab");
  const [view, setView] = useState("elegir");
  const [name, setName] = useState(saved.name || "");
  const [picks, setPicks] = useState(cleanPicks(saved.picks));
  const [sent, setSent] = useState(saved.sent || null); // { name, picks } del último envío correcto
  const [filter, setFilter] = useState("");
  const [onlyStar, setOnlyStar] = useState(false);
  const [votes, setVotes] = useState([]);
  const [resStatus, setResStatus] = useState("Cargando respuestas…");
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);
  const armed = useRef(false);

  useEffect(() => { store("mbcn26g", { day, name, picks, sent }); }, [day, name, picks, sent]);
  useEffect(() => { history.replaceState(null, "", "#" + day); }, [day]);
  useEffect(() => {
    const h = () => { const d = location.hash.slice(1); if (DATA[d]) setDay(d); };
    addEventListener("hashchange", h); return () => removeEventListener("hashchange", h);
  }, []);

  async function refresh() {
    try {
      const { votes } = await api("GET");
      setVotes(votes.map((v) => ({ name: String(v.name || "").slice(0, 40), picks: cleanPicks(v.picks) })));
      setResStatus(null);
    } catch (e) {
      setResStatus((s) => (s === null ? null : "No se pueden cargar las respuestas: " + e.message));
    }
  }
  useEffect(() => {
    refresh();
    const t = setInterval(() => { if (document.visibilityState === "visible") refresh(); }, POLL_MS);
    return () => clearInterval(t);
  }, []);

  const setPick = (e) => setPicks((p) => {
    const d = { ...(p[day] || {}) };
    if (d[e.row] === e.id) delete d[e.row]; else d[e.row] = e.id;
    return { ...p, [day]: d };
  });
  const total = countPicks(picks);
  const dirty = !sent || sent.name !== name.trim() || JSON.stringify(sent.picks) !== JSON.stringify(picks);

  async function send() {
    const n = name.trim();
    if (!n) { setMsg({ k: "err", t: "Escribe tu nombre antes de enviar." }); return; }
    if (!total) { setMsg({ k: "err", t: "Elige al menos una actividad." }); return; }
    setBusy(true);
    try {
      await api("POST", { name: n, picks, token: getToken(), previousName: sent && sent.name });
      setSent({ name: n, picks });
      setMsg({ k: "ok", t: "¡Enviado! Puedes cambiarlo y volver a enviar cuando quieras." });
      refresh();
    } catch (e) { setMsg({ k: "err", t: e.message }); }
    setBusy(false);
  }
  async function remove() {
    if (!sent) return;
    if (!armed.current) { armed.current = true; setMsg({ k: "err", t: "Pulsa otra vez «Borrar mi respuesta» para confirmarlo." }); return; }
    armed.current = false;
    try { await api("DELETE", { name: sent.name, token: getToken() }); setSent(null); setMsg({ k: "ok", t: "Tu respuesta se ha borrado del grupo." }); refresh(); }
    catch (e) { setMsg({ k: "err", t: e.message }); }
  }
  async function copy() {
    try { await navigator.clipboard.writeText(planText(name.trim(), picks)); setMsg({ k: "ok", t: "Plan copiado." }); }
    catch (e) { setMsg({ k: "err", t: "No se pudo copiar." }); }
  }

  const status = msg || (sent && !dirty ? { k: "ok", t: "✓ Tu plan está enviado." }
    : sent ? { k: "", t: "Tienes cambios sin enviar." }
    : { k: "", t: `${total} ${total === 1 ? "actividad elegida" : "actividades elegidas"}. Cuando acabes, pulsa Enviar.` });
  const respondents = votes.filter((v) => countPicks(v.picks)).length;

  return html`<header className="band">
    <h1>Manga Barcelona <span>2026</span> · ¿qué vemos?</h1>
    <p className="sub">Pon tu nombre, elige <b>una actividad por fila</b> (todo lo de la misma fila empieza a la misma hora) y pulsa Enviar. En «Respuestas» se ve qué ha elegido cada uno en cada hora.</p>
    <div className="who">
      <input value=${name} onInput=${(e) => { setName(e.target.value); setMsg(null); }} placeholder="Tu nombre" aria-label="Tu nombre" maxLength="40" autoComplete="nickname"/>
      <button className="btn pri" onClick=${send} disabled=${busy}>${busy ? "Enviando…" : sent ? "Actualizar envío" : "Enviar"}</button>
      <button className="btn" onClick=${copy}>Copiar mi plan</button>
      ${sent && html`<button className="btn" onClick=${remove}>Borrar mi respuesta</button>`}
      <span className=${"st " + (status.k || "")} aria-live="polite">${status.t}</span>
    </div>
    <div className="bar">
      <div className="seg">
        <button aria-pressed=${view === "elegir"} onClick=${() => setView("elegir")}>Elegir</button>
        <button aria-pressed=${view === "res"} onClick=${() => { setView("res"); refresh(); }}>Respuestas${respondents ? ` (${respondents})` : ""}</button>
      </div>
      <div className="tabs" role="tablist">${DAYS.map(([k, a, b]) => {
        const n = Object.keys(picks[k] || {}).length;
        return html`<button key=${k} className="tab" role="tab" aria-selected=${k === day} onClick=${() => setDay(k)}>${a}<small>${b}</small>${n > 0 && view === "elegir" && html`<span className="n">${n}</span>`}</button>`;
      })}</div>
      ${view === "elegir" && html`<div className="f">
        <select value=${filter} onChange=${(e) => setFilter(e.target.value)} aria-label="Filtrar por tipo"><option value="">Todos los tipos</option>${Object.keys(TK).map((t) => html`<option key=${t}>${t}</option>`)}</select>
        <label className="chk"><input type="checkbox" checked=${onlyStar} onChange=${(e) => setOnlyStar(e.target.checked)}/> Solo destacados ★</label>
      </div>`}
    </div>
    ${view === "elegir" && html`<div className="legend">${Object.entries(TK).map(([t, k]) => html`<span key=${k}><i style=${{ background: `var(--c-${k})` }}></i>${t}</span>`)}<span>👥 = quién más del grupo lo ha elegido</span></div>`}
  </header>
  <div className="wrap">
    ${view === "elegir"
      ? html`<${Grid} day=${day} picks=${picks} setPick=${setPick} filter=${filter} onlyStar=${onlyStar} votes=${votes} myName=${sent ? sent.name : name}/>`
      : html`<${Results} day=${day} votes=${votes} status=${resStatus}/>`}
    <p className="note">Datos de la «Guía Completa de Programación» (PDF); algunos títulos vienen recortados con «…» en el propio PDF. ★ destacado · <span className="tag tk">ticket</span> requiere inscripción o número de orden. Tu nombre y tus elecciones los ve cualquiera que tenga el enlace.</p>
  </div>`;
}

ReactDOM.createRoot(document.getElementById("root")).render(html`<${App}/>`);
}
