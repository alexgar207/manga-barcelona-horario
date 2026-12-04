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
const OPEN = 600, CLOSE = 1200, STEP = 15; // horario del recinto (10:00–20:00) en minutos; tramos de 15 min en "Juntar"

const m = (h) => { const [a, b] = h.split(":"); return a * 60 + +b; };
const hm = (x) => String(Math.floor(x / 60)).padStart(2, "0") + ":" + String(x % 60).padStart(2, "0");
const dur = (x) => (x >= 60 ? Math.floor(x / 60) + " h" : "") + (x % 60 ? (x >= 60 ? " " : "") + (x % 60) + " min" : "");
const nice = (s) => s.split(" ").map((w) => /^\d/.test(w) || w === "&" || w === "TCG" ? w : w[0] + w.slice(1).toLowerCase()).join(" ");
const nkey = (s) => s.trim().toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").replace(/\s+/g, " ");
const sameName = (a, b) => nkey(a) === nkey(b);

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
const dayEvents = (p, d) => Object.values(p[d] || {}).map((id) => BYID[id]).sort((x, y) => m(x.s) - m(y.s));
const planText = (name, p) => [`Plan de ${name || "(sin nombre)"} · Manga Barcelona 2026`, ...DAYS.map(([k, a, b]) => {
  const l = dayEvents(p, k);
  return l.length ? `\n${a} ${b}\n` + l.map((e) => `  ${e.s}–${e.e}  ${e.t} (${nice(e.sala)})`).join("\n") : "";
})].join("\n").trim();

// Identificador secreto de este navegador: demuestra que un plan es tuyo.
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
  if (!r.ok) { const err = new Error(data.error || `Error ${r.status}`); err.status = r.status; throw err; }
  return data;
}

// ---------- Elegir ----------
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

// ---------- Respuestas ----------
function Results({ day, votes, status, onEdit, myName }) {
  if (status) return html`<div className="empty">${status}</div>`;
  const people = votes.filter((v) => countPicks(v.picks) > 0);
  if (!people.length) return html`<div className="empty">Todavía nadie ha enviado su plan.</div>`;
  const rows = [...new Set(people.flatMap((p) => Object.keys(p.picks[day] || {})))].sort(rowSort);
  return html`<div className="res"><table>
    <thead><tr><th className="h">Hora</th>${people.map((p) => html`<th key=${p.name}>${p.name}${myName && sameName(p.name, myName) ? " (tú)" : ""}
      <button className="ed" onClick=${() => onEdit(p)} aria-label=${"Editar el plan de " + p.name}>✏️ Editar</button></th>`)}</tr></thead>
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

// ---------- Juntar horarios ----------
// Para las personas marcadas: cuándo estáis todos libres a la vez y en qué coincidís.
function analyse(people, day) {
  const n = (CLOSE - OPEN) / STEP;
  const busy = Array.from({ length: n }, () => []); // quién está ocupado en cada tramo
  const byEvent = {};
  const allDay = [];
  for (const p of people) for (const e of dayEvents(p.picks, day)) {
    if (e.row === ALL) { allDay.push({ e, who: p.name }); continue; }
    (byEvent[e.id] = byEvent[e.id] || []).push(p.name);
    const a = Math.max(0, Math.floor((m(e.s) - OPEN) / STEP)), b = Math.min(n, Math.ceil((m(e.e) - OPEN) / STEP));
    for (let i = a; i < b; i++) if (!busy[i].includes(p.name)) busy[i].push(p.name);
  }
  const free = [];
  for (let i = 0; i < n; i++) {
    if (busy[i].length) continue;
    const last = free[free.length - 1];
    if (last && last.b === i) last.b = i + 1; else free.push({ a: i, b: i + 1 });
  }
  const together = Object.entries(byEvent).filter(([, w]) => w.length > 1).map(([id, who]) => ({ e: BYID[id], who })).sort((x, y) => m(x.e.s) - m(y.e.s));
  return { n, busy, free: free.map((f) => ({ s: OPEN + f.a * STEP, e: OPEN + f.b * STEP, a: f.a, b: f.b })), together, byEvent, allDay };
}

function Merge({ day, votes, off, setOff, status }) {
  if (status) return html`<div className="empty">${status}</div>`;
  const everyone = votes.filter((v) => countPicks(v.picks) > 0);
  if (everyone.length < 1) return html`<div className="empty">Todavía nadie ha enviado su plan.</div>`;
  const people = everyone.filter((p) => !off.includes(nkey(p.name)));
  const toggle = (p) => { const k = nkey(p.name); setOff(off.includes(k) ? off.filter((x) => x !== k) : [...off, k]); };
  const A = analyse(people, day);
  const cols = people.length + 1;
  const pos = (s, e) => ({ gridRow: `${2 + Math.max(0, Math.floor((m(s) - OPEN) / STEP))} / ${2 + Math.min(A.n, Math.ceil((m(e) - OPEN) / STEP))}` });

  return html`<div className="merge">
    <div className="chips" role="group" aria-label="Personas a juntar">
      <span className="lbl">Juntar a:</span>
      ${everyone.map((p) => html`<label key=${p.name} className=${"chip" + (off.includes(nkey(p.name)) ? "" : " on")}><input type="checkbox" checked=${!off.includes(nkey(p.name))} onChange=${() => toggle(p)}/>${p.name}</label>`)}
    </div>
    ${people.length === 0 ? html`<div className="empty">Marca al menos a una persona.</div>` : html`
    <div className="sum">
      <div className="box free"><h3>🟢 Libres ${people.length > 1 ? "todos a la vez" : ""}</h3>
        ${A.free.length ? html`<ul>${A.free.map((f) => html`<li key=${f.s}><b>${hm(f.s)}–${hm(f.e)}</b> <small>${dur(f.e - f.s)}</small></li>`)}</ul>` : html`<p>No hay ningún hueco en el que estéis todos libres este día.</p>`}
      </div>
      <div className="box both"><h3>🤝 Coincidís en</h3>
        ${A.together.length ? html`<ul>${A.together.map(({ e, who }) => html`<li key=${e.id}><b>${e.s}–${e.e}</b> ${e.t} <small>· ${nice(e.sala)} · ${who.join(", ")}</small></li>`)}</ul>`
          : html`<p>${people.length > 1 ? "Este día no habéis elegido ninguna actividad en común." : "Marca a más personas para ver coincidencias."}</p>`}
      </div>
    </div>
    ${A.allDay.length > 0 && html`<p className="note">Todo el día (no cuenta como ocupado): ${A.allDay.map(({ e, who }) => `${who} → ${e.t}`).join(" · ")}</p>`}
    <div className="gwrap"><div className="gantt" style=${{ gridTemplateColumns: `56px repeat(${cols}, minmax(130px, 1fr))`, gridTemplateRows: `34px repeat(${A.n}, 18px)`, minWidth: `${56 + cols * 130}px` }}>
      <div className="gh" style=${{ gridColumn: 1 }}>Hora</div>
      <div className="gh grp" style=${{ gridColumn: 2 }}>Grupo</div>
      ${people.map((p, i) => html`<div key=${p.name} className="gh" style=${{ gridColumn: 3 + i }}>${p.name}</div>`)}
      ${Array.from({ length: A.n / 2 }, (_, i) => html`<div key=${"l" + i} className=${"gl" + (i % 2 ? "" : " hr")} style=${{ gridColumn: "1 / -1", gridRow: `${2 + i * 2} / span 2` }}></div>`)}
      ${Array.from({ length: A.n / 2 }, (_, i) => html`<div key=${"t" + i} className="gt" style=${{ gridColumn: 1, gridRow: `${2 + i * 2} / span 2` }}>${hm(OPEN + i * 30)}</div>`)}
      ${A.free.map((f) => html`<div key=${"f" + f.s} className="gb gfree" style=${{ gridColumn: 2, gridRow: `${2 + f.a} / ${2 + f.b}` }}><b>${people.length > 1 ? "Todos libres" : "Libre"}</b><small>${hm(f.s)}–${hm(f.e)}</small></div>`)}
      ${A.together.map(({ e, who }) => html`<div key=${"c" + e.id} className="gb gboth" style=${{ gridColumn: 2, ...pos(e.s, e.e) }} title=${who.join(", ")}><b>${who.length} juntos</b><small>${e.t}</small></div>`)}
      ${people.map((p, i) => {
        const evs = dayEvents(p.picks, day).filter((e) => e.row !== ALL);
        return evs.map((e, j) => {
          const shift = evs.slice(0, j).some((o) => overlaps(o, e));
          const shared = (A.byEvent[e.id] || []).length > 1;
          return html`<div key=${p.name + e.id} className=${"gb" + (shared ? " gshared" : "") + (shift ? " gshift" : "")} style=${{ gridColumn: 3 + i, ...pos(e.s, e.e), "--k": `var(--c-${TK[e.tipo]})` }} title=${`${e.s}–${e.e} ${e.t} · ${nice(e.sala)}`}>
            <b>${e.t}</b><small>${e.s}–${e.e} · ${nice(e.sala)}</small></div>`;
        });
      })}
    </div></div>
    <p className="note">Verde: tramos en los que nadie de los marcados tiene nada elegido (de 10:00 a 20:00). Rojo: actividades que habéis elegido varios. Solo cuenta lo que cada uno ha <b>enviado</b>.</p>`}
  </div>`;
}

// ---------- Diálogo del código ----------
function CodeDialog({ person, initial, onCancel, onOk }) {
  const [code, setCode] = useState(initial || "");
  const [err, setErr] = useState(null);
  const [busy, setBusy] = useState(false);
  const ref = useRef(null);
  useEffect(() => { ref.current && ref.current.focus(); }, []);
  async function submit(ev) {
    ev.preventDefault();
    if (!code.trim()) { setErr("Escribe el código."); return; }
    setBusy(true);
    try { await api("POST", { action: "verify", name: person.name, token: getToken(), code: code.trim() }); onOk(code.trim().toUpperCase()); }
    catch (e) { setErr(e.message); setBusy(false); }
  }
  return html`<div className="dlg-bg" onClick=${(e) => e.target === e.currentTarget && onCancel()}>
    <form className="dlg" onSubmit=${submit} role="dialog" aria-modal="true" aria-labelledby="dlg-t" onKeyDown=${(e) => e.key === "Escape" && onCancel()}>
      <h2 id="dlg-t">Editar el plan de ${person.name}</h2>
      <p>Escribe su <b>código de edición</b> (6 caracteres). Se lo mostró la página al enviar el plan por primera vez.</p>
      <input ref=${ref} value=${code} onInput=${(e) => { setCode(e.target.value.toUpperCase()); setErr(null); }} placeholder="Ej. K7P2QX" maxLength="12" autoComplete="off" aria-label="Código de edición"/>
      ${err && html`<p className="err">${err}</p>`}
      <p className="note">Lo que tengas elegido en este dispositivo sin enviar se sustituirá por su plan.</p>
      <div className="acts"><button type="button" className="btn" onClick=${onCancel}>Cancelar</button><button className="btn pri" disabled=${busy}>${busy ? "Comprobando…" : "Editar"}</button></div>
    </form>
  </div>`;
}

// ---------- App ----------
function App() {
  const saved = load("mbcn26g") || {};
  const [day, setDay] = useState(DATA[location.hash.slice(1)] ? location.hash.slice(1) : saved.day || "sab");
  const [view, setView] = useState("elegir");
  const [name, setName] = useState(saved.name || "");
  const [picks, setPicks] = useState(cleanPicks(saved.picks));
  const [sent, setSent] = useState(saved.sent || null); // { name, picks } del último envío correcto
  const [codes, setCodes] = useState(load("mbcn26-codes") || {}); // nombre normalizado -> código de edición
  const [off, setOff] = useState(saved.off || []); // personas desmarcadas en "Juntar"
  const [filter, setFilter] = useState("");
  const [onlyStar, setOnlyStar] = useState(false);
  const [votes, setVotes] = useState([]);
  const [resStatus, setResStatus] = useState("Cargando respuestas…");
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);
  const [dialog, setDialog] = useState(null);
  const armed = useRef(false);

  useEffect(() => { store("mbcn26g", { day, name, picks, sent, off }); }, [day, name, picks, sent, off]);
  useEffect(() => { store("mbcn26-codes", codes); }, [codes]);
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
    setMsg(null);
    const d = { ...(p[day] || {}) };
    if (d[e.row] === e.id) delete d[e.row]; else d[e.row] = e.id;
    return { ...p, [day]: d };
  });
  const total = countPicks(picks);
  const dirty = !sent || JSON.stringify(sent.picks) !== JSON.stringify(picks);
  const myCode = sent && codes[nkey(sent.name)];

  async function send() {
    const n = sent ? sent.name : name.trim();
    if (!n) { setMsg({ k: "err", t: "Escribe tu nombre antes de enviar." }); return; }
    if (!total) { setMsg({ k: "err", t: "Elige al menos una actividad." }); return; }
    setBusy(true);
    try {
      const r = await api("POST", { name: n, picks, token: getToken(), code: codes[nkey(n)] });
      if (r.code) setCodes((c) => ({ ...c, [nkey(n)]: r.code }));
      setSent({ name: n, picks });
      setMsg(r.code
        ? { k: "ok", t: `¡Enviado! Apunta tu código para editar desde otro móvil u ordenador: ${r.code}` }
        : { k: "ok", t: "¡Enviado! Puedes cambiarlo y volver a enviar cuando quieras." });
      refresh();
    } catch (e) { setMsg({ k: "err", t: e.message }); }
    setBusy(false);
  }
  async function remove() {
    if (!sent) return;
    if (!armed.current) { armed.current = true; setMsg({ k: "err", t: `Pulsa otra vez «Borrar plan» para borrar el plan de ${sent.name}.` }); return; }
    armed.current = false;
    try { await api("DELETE", { name: sent.name, token: getToken(), code: codes[nkey(sent.name)] }); setSent(null); setMsg({ k: "ok", t: "El plan se ha borrado del grupo." }); refresh(); }
    catch (e) { setMsg({ k: "err", t: e.message }); }
  }
  function startNew() {
    setSent(null); setName(""); setPicks({}); setView("elegir");
    setMsg({ k: "", t: "Plan nuevo: escribe un nombre, elige y envía. El plan anterior sigue guardado." });
  }
  async function copy() {
    try { await navigator.clipboard.writeText(planText(sent ? sent.name : name.trim(), picks)); setMsg({ k: "ok", t: "Plan copiado." }); }
    catch (e) { setMsg({ k: "err", t: "No se pudo copiar." }); }
  }
  function loadPlan(p, code) {
    if (code) setCodes((c) => ({ ...c, [nkey(p.name)]: code }));
    const pk = cleanPicks(p.picks);
    setName(p.name); setPicks(pk); setSent({ name: p.name, picks: pk }); setView("elegir"); setDialog(null);
    setMsg({ k: "ok", t: `Estás editando el plan de ${p.name}. Cambia lo que quieras y pulsa «Actualizar envío».` });
  }
  async function edit(p) {
    if (sent && sameName(sent.name, p.name)) { setView("elegir"); return; }
    // Si este navegador ya puede (lo creó aquí o tiene su código guardado), sin preguntar.
    try { await api("POST", { action: "verify", name: p.name, token: getToken(), code: codes[nkey(p.name)] }); loadPlan(p); }
    catch (e) { setDialog({ person: p }); }
  }

  const status = msg || (sent && !dirty ? { k: "ok", t: "✓ Plan enviado." }
    : sent ? { k: "", t: "Tienes cambios sin enviar." }
    : { k: "", t: `${total} ${total === 1 ? "actividad elegida" : "actividades elegidas"}. Cuando acabes, pulsa Enviar.` });
  const respondents = votes.filter((v) => countPicks(v.picks)).length;

  return html`<header className="band">
    <h1>Manga Barcelona <span>2026</span> · ¿qué vemos?</h1>
    <p className="sub">Pon tu nombre, elige <b>una actividad por fila</b> (todo lo de la misma fila empieza a la misma hora) y pulsa Enviar. En «Respuestas» se ve qué ha elegido cada uno y en «Juntar» cuándo coincidís y cuándo estáis libres.</p>
    <div className="who">
      ${sent ? html`<span className="me">Plan de <b>${sent.name}</b>${myCode && html` · código para editar: <code>${myCode}</code>`}</span>`
        : html`<input value=${name} onInput=${(e) => { setName(e.target.value); setMsg(null); }} placeholder="Tu nombre" aria-label="Tu nombre" maxLength="40" autoComplete="nickname"/>`}
      <button className="btn pri" onClick=${send} disabled=${busy}>${busy ? "Enviando…" : sent ? "Actualizar envío" : "Enviar"}</button>
      <button className="btn" onClick=${copy}>Copiar plan</button>
      ${sent && html`<button className="btn" onClick=${remove}>Borrar plan</button><button className="btn" onClick=${startNew}>Otro plan</button>`}
      <span className=${"st " + (status.k || "")} aria-live="polite">${status.t}</span>
    </div>
    <div className="bar">
      <div className="seg">
        <button aria-pressed=${view === "elegir"} onClick=${() => setView("elegir")}>Elegir</button>
        <button aria-pressed=${view === "res"} onClick=${() => { setView("res"); refresh(); }}>Respuestas${respondents ? ` (${respondents})` : ""}</button>
        <button aria-pressed=${view === "juntar"} onClick=${() => { setView("juntar"); refresh(); }}>Juntar</button>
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
    ${view === "elegir" ? html`<${Grid} day=${day} picks=${picks} setPick=${setPick} filter=${filter} onlyStar=${onlyStar} votes=${votes} myName=${sent ? sent.name : name}/>`
      : view === "res" ? html`<${Results} day=${day} votes=${votes} status=${resStatus} onEdit=${edit} myName=${sent && sent.name}/>`
      : html`<${Merge} day=${day} votes=${votes} off=${off} setOff=${setOff} status=${resStatus}/>`}
    <p className="note">Datos de la «Guía Completa de Programación» (PDF); algunos títulos vienen recortados con «…» en el propio PDF. ★ destacado · <span className="tag tk">ticket</span> requiere inscripción o número de orden. Los nombres y lo que elige cada uno los ve cualquiera que tenga el enlace.</p>
  </div>
  ${dialog && html`<${CodeDialog} person=${dialog.person} initial=${codes[nkey(dialog.person.name)]} onCancel=${() => setDialog(null)} onOk=${(code) => loadPlan(dialog.person, code)}/>`}`;
}

ReactDOM.createRoot(document.getElementById("root")).render(html`<${App}/>`);
}
