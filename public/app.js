// Task board page. Draws the state from server.js and saves changes back. No dependencies.
const $ = (q, root = document) => root.querySelector(q);
const el = (tag, props = {}, ...kids) => {
  const { style, dataset, aria, ...rest } = props;
  const node = Object.assign(document.createElement(tag), rest);
  if (style) for (const [k, v] of Object.entries(style)) node.style.setProperty(k, v);
  if (dataset) Object.assign(node.dataset, dataset);
  if (aria) for (const [k, v] of Object.entries(aria)) if (v != null) node.setAttribute(k === "role" ? k : `aria-${k}`, v);
  node.append(...kids.flat(Infinity).filter((k) => k != null && k !== false));
  return node;
};
const svg = (inner, size, box, cls = "") => {
  const t = document.createElement("template");
  t.innerHTML = `<svg class="${cls}" width="${size}" height="${size}" viewBox="0 0 ${box} ${box}" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${inner}</svg>`;
  return t.content.firstChild;
};

// ---------- icons ----------
const LINE = {
  search: '<circle cx="11" cy="11" r="7.5"/><path d="m21 21-4.6-4.6"/>',
  plus: '<path d="M5 12h14M12 5v14"/>',
  down: '<path d="m6 9 6 6 6-6"/>',
  panel: '<rect x="3" y="3" width="18" height="18" rx="3"/><path d="M9 3v18"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  moon: '<path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/>',
  sliders: '<path d="M3 7h9M18 7h3M3 17h3M12 17h9"/><circle cx="15" cy="7" r="2.5"/><circle cx="9" cy="17" r="2.5"/>',
  out: '<path d="M15 3h6v6M10 14 21 3M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>',
  trash: '<path d="M3 6h18M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  dots: '<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>',
  pencil: '<path d="M21.2 6.8a2.8 2.8 0 0 0-4-4L3.8 16.2a2 2 0 0 0-.5.8L2 21.4a.5.5 0 0 0 .6.6l4.4-1.3a2 2 0 0 0 .8-.5zM15 5l4 4"/>',
  board: '<path d="M5 4v12M12 4v7M19 4v16"/>',
  chat: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>',
  play: '<path d="M7 4.5v15l12-7.5z"/>',
  fold: '<path d="M3 12h6M6 9l3 3-3 3M21 12h-6M18 9l-3 3 3 3"/>',
  layers: '<path d="m12 3 9 5-9 5-9-5zM3 13l9 5 9-5"/>',
};
const icon = (name, size = 16, cls = "") => { const s = svg(LINE[name], size, 24, cls); s.setAttribute("stroke-width", "1.9"); return s; };

// ---------- the ring ----------
// Clockwise from the top right: goal, context, still missing answered, done when.
// A filled part is a thick arc, an empty one a hairline. Every status is a variation of the same ring.
function arc(s, R, r, g) {
  const c = s / 2, f = (n) => +n.toFixed(3), o = Math.sqrt(R * R - g * g), i = Math.sqrt(r * r - g * g);
  return `M${f(c + g)} ${f(c - o)}A${R} ${R} 0 0 1 ${f(c + o)} ${f(c - g)}L${f(c + i)} ${f(c - g)}A${r} ${r} 0 0 0 ${f(c + g)} ${f(c - i)}Z`;
}
const GEO = { 14: [6.25, 4.5, .8], 16: [7, 5, 1], 84: [36, 26, 3] };
function ring(k, { size = 16, on = [1, 1, 1, 1], live = false } = {}) {
  const [R, r, g] = GEO[size], c = size / 2, m = (R + r) / 2, half = size > 40 ? 1 : .5;
  const thick = arc(size, R, r, g), thin = arc(size, m + half, m - half, g);
  const quads = (set) => set.map((v, i) => `<g class="${v ? "on" : ""}" transform="rotate(${i * 90} ${c} ${c})"><path class="q-off" d="${thin}"/><path class="q-on" fill="currentColor" d="${thick}"/></g>`).join("");
  const inner = (s) => `<g transform="scale(${size / 16})">${s}</g>`;
  const tick = (colour, w) => `<path d="M5.4 8.2 7.25 10 10.6 6.3" fill="none" stroke="${colour}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
  const all = [1, 1, 1, 1], dot = inner('<circle cx="8" cy="8" r="2" fill="currentColor"/>');
  const body = {
    brief: () => quads(on),
    run: () => quads(all) + dot,
    working: () => quads([0, 0, 0, 0]) + `<path class="turn" fill="currentColor" d="${thick}"/>` + dot,
    ask: () => inner(`<path fill="currentColor" d="M8 .75a7.25 7.25 0 1 1-3.3 13.7L1.6 15.3a.5.5 0 0 1-.6-.63l.95-3A7.25 7.25 0 0 1 8 .75Z"/><path d="M6.05 6.35a2 2 0 1 1 3.1 1.7c-.75.5-1.15.85-1.15 1.55" fill="none" stroke="var(--knock)" stroke-width="1.6" stroke-linecap="round"/><circle cx="8" cy="11.7" r="1" fill="var(--knock)"/>`),
    finished: () => `<circle cx="${c}" cy="${c}" r="${m}" fill="none" stroke="currentColor" stroke-width="${R - r}"/>` + inner(tick("currentColor", 1.7)),
    stopped: () => quads(all) + inner('<rect x="5.5" y="5.5" width="5" height="5" rx="1" fill="currentColor"/>'),
    blocked: () => quads(all) + inner('<path d="M1.6 7h12.8v2H1.6z" fill="currentColor"/>'),
    done: () => inner(`<circle cx="8" cy="8" r="7" fill="currentColor"/>${tick("var(--knock)", 1.8)}`),
  }[k]();
  const t = document.createElement("template");
  t.innerHTML = `<svg class="ring${live ? " live" : ""}" data-k="${k}" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" aria-hidden="true">${body}</svg>`;
  return t.content.firstChild;
}
const RING = { idea: ["brief", [0, 0, 0, 0]], info: ["brief", [1, 1, 0, 0]], ready: ["brief"], running: ["run"], unknown: ["run"], unreadable: ["run"], unstarted: ["run"], "needs-you": ["ask"] };
const glyph = (name, size = 16, live = false) => ring(RING[name]?.[0] || name, { on: RING[name]?.[1], size, live });
const taskRing = (t, size = 16, live = false) => ["idea", "info", "ready"].includes(t.status) ? ring("brief", { on: parts(t), size }) : glyph(kind(t), size, live);

// ---------- model ----------
const COLUMNS = [["idea", "Ideas"], ["info", "Needs info"], ["ready", "Ready"], ["running", "Running"], ["blocked", "Blocked"], ["done", "Done"]];
const COLS = Object.fromEntries(COLUMNS);
const STATES = {
  working: "Working", "needs-you": "Needs your answer", finished: "Finished, check it", stopped: "Stopped before finishing",
  unknown: "Checking T3 Code", unreadable: "Couldn’t read the thread", unstarted: "No thread",
};
const FIELDS = [
  ["goal", "Goal", "What should be true when this is finished?"],
  ["context", "Context", "Links, file paths, notes. As long as you like."],
  ["missing", "Still missing", "Nothing. Write a question here if one comes up."],
  ["done", "Done when", "How will you check it?"],
];
const RANK = { "needs-you": 0, finished: 1, stopped: 2, unreadable: 3, unstarted: 3, unknown: 4, working: 4, ready: 5, info: 6, blocked: 7, idea: 8, done: 9 };
const TUCK = { idea: 8, done: 8 }; // columns that only show their newest cards
const TILES = ["#6f56d9", "#0f7f78", "#c23a75", "#946115", "#44729b", "#4b7d2a", "#b04b33", "#8a4fb0"];
const MAC = /Mac|iPhone|iPad/.test(navigator.platform);
const MOD = MAC ? "⌘" : "Ctrl ";

const stored = (key, fallback) => { try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; } };
const store = (key, value) => localStorage.setItem(key, JSON.stringify(value));

let data = null;
const S = { view: "board", filter: "today", open: null, shut: new Set(), all: new Set(), showDone: false, editing: false, showBrief: false, find: "", more: false, fold: stored("fold", {}) };
const parts = (t) => [!!t.goal, !!t.context, !!t.goal && !t.missing, !!t.done];
const task = (id) => data.tasks.find((t) => t.id === id);
const kind = (t) => (t.status === "running" ? (t.thread ? t.state : "unstarted") : t.status);
const waits = (t) => ["needs-you", "finished", "stopped"].includes(kind(t));
const byRank = (a, b) => RANK[kind(a)] - RANK[kind(b)];
const count = (t) => parts(t).filter(Boolean).length;
const finishedAt = (t) => t.finished || t.updated || "";
const byFinish = (a, b) => finishedAt(b).localeCompare(finishedAt(a));
// Unsorted tasks and running work stay in sight whatever today's projects are.
const shown = (t) => S.filter === "all" || (S.filter === "today"
  ? !data.focus.projects.length || !t.project || t.status === "running" || data.focus.projects.includes(t.project) : t.project === S.filter);
const missingNames = (t) => FIELDS.filter((_, i) => !parts(t)[i]).map(([, l]) => l.toLowerCase()).join(", ");

// Hashed so a project keeps its color, then moved along if today's projects collide.
function colorOf(name) {
  const slot = (n) => [...n].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7) % TILES.length;
  const used = new Set();
  for (const p of data.focus.projects) {
    let s = slot(p);
    while (used.has(s) && used.size < TILES.length) s = (s + 1) % TILES.length;
    used.add(s);
    if (p === name) return TILES[s];
  }
  return TILES[slot(name)];
}
function letters(name) {
  const words = name.split("/").pop().split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  return (words.length > 1 ? words[0][0] + words[1][0] : (words[0] || name).slice(0, 2)).toUpperCase();
}
const tile = (p) => el("span", { className: `tile${p ? "" : " none"}`, textContent: p ? letters(p) : "", style: { "--p": p ? colorOf(p) : "transparent" }, aria: { hidden: "true" } });

// ---------- which projects to offer ----------
// Every folder is a project, so lists start with today's and the most used. Searching finds the rest.
const FEW = 8;
const matches = (q) => (name) => q.toLowerCase().split(/\s+/).every((w) => name.toLowerCase().includes(w));
function shortlist() {
  const list = [...new Set([...data.focus.projects, ...data.usual])];
  return data.projects.length <= FEW || !list.length ? [...new Set([...list, ...data.projects])] : list;
}

// ---------- times ----------
function ago(iso, short) {
  const min = Math.max(0, Math.floor((Date.now() - Date.parse(iso)) / 60000)), hr = Math.floor(min / 60), days = Math.floor(hr / 24);
  if (min < 1) return short ? "now" : "Just now";
  if (hr < 1) return short ? `${min}m` : `${min} min ago`;
  if (days < 1) return short ? `${hr}h` : `${hr} hr ago`;
  return short ? `${days}d` : days === 1 ? "1 day ago" : `${days} days ago`;
}
const since = (iso, className, short = false) => iso && el("time", { className, dateTime: iso, textContent: ago(iso, short), dataset: { short: short ? "1" : "" } });
setInterval(() => document.querySelectorAll("time[data-short]").forEach((n) => (n.textContent = ago(n.dateTime, !!n.dataset.short))), 30000);
function dayOf(iso) {
  const d = new Date(iso);
  if (!iso || isNaN(d)) return "";
  const midnight = (x) => new Date(x).setHours(0, 0, 0, 0);
  const days = Math.round((midnight(Date.now()) - midnight(d)) / 864e5);
  return days < 1 ? "Today" : days === 1 ? "Yesterday" : d.toLocaleDateString(undefined, days < 7 ? { weekday: "long" } : { day: "numeric", month: "short" });
}

// ---------- agent text ----------
// A small Markdown reader. It builds nodes rather than HTML, so a reply can't inject anything.
const mono = (text) => el("code", { textContent: text });
const rich = (text) => text.split(/((?:[\w.~-]*\/)?(?:[\w.-]+\/)+[\w.-]*\w|\b[\w-]+\.(?:md|js|mjs|ts|tsx|css|html|json|py|sh)\b)/).map((s, i) => (i % 2 ? mono(s) : s));
const link = (url, kids) => el("a", { href: url, target: "_blank", rel: "noreferrer" }, kids);
function inline(text) {
  return text.split(/(`[^`\n]+`|\*\*[^\n]+?\*\*|(?<![\w*])\*[^\s*][^*\n]*\*(?![\w*])|\[[^\]\n]+\]\([^)\s]+\)|https?:\/\/[^\s)<>\]]*[^\s)<>\].,;:!?])/).map((s, i) => {
    if (!(i % 2)) return rich(s);
    if (s[0] === "`") return mono(s.slice(1, -1));
    if (s[0] === "*" && s[1] !== "*") return el("em", {}, inline(s.slice(1, -1)));
    if (s[0] === "*") return el("strong", {}, inline(s.slice(2, -2)));
    if (s[0] !== "[") return link(s, s);
    const [, label, url] = /^\[(.+)\]\((.+)\)$/.exec(s);
    return /^https?:\/\//.test(url) ? link(url, label) : mono(label.replace(/`/g, ""));
  });
}
const ITEM = /^(\s*)([-*+]|\d+[.)])\s+/;
const BREAK = /^\s*(```|~~~|#{1,6}\s|\||>)/;
const indent = (line) => line.search(/\S/);
function table(lines) {
  const cells = (l) => l.trim().replace(/^\||\|$/g, "").split(/(?<!\\)\|/).map((c) => c.trim().replace(/\\\|/g, "|"));
  const [head, ...rows] = lines.filter((l) => !/^[\s|:-]+$/.test(l)).map(cells);
  if (!head) return el("p", { textContent: lines.join("\n") });
  const row = (tag, list) => el("tr", {}, list.map((c) => el(tag, {}, inline(c))));
  return el("div", { className: "table" }, el("table", {}, el("thead", {}, row("th", head)), el("tbody", {}, rows.map((x) => row("td", x)))));
}
function blocks(text) {
  const lines = text.split("\n"), out = [];
  const take = (ok) => { const got = []; while (i < lines.length && ok(lines[i])) got.push(lines[i++]); return got; };
  let i = 0;
  while (i < lines.length) {
    const line = lines[i], fence = /^\s*(```|~~~)/.exec(line);
    if (!line.trim()) i++;
    else if (fence) {
      i++;
      out.push(el("pre", { textContent: take((l) => !l.trim().startsWith(fence[1])).join("\n") }));
      i++;
    } else if (/^\s*#{1,6}\s/.test(line)) out.push(el("h3", {}, inline(lines[i++].replace(/^\s*#+\s+/, ""))));
    else if (/^\s*([-*_])(\s*\1){2,}\s*$/.test(line)) { out.push(el("hr")); i++; }
    else if (/^\s*\|/.test(line)) out.push(table(take((l) => /^\s*\|/.test(l))));
    else if (/^\s*>/.test(line)) out.push(el("blockquote", {}, blocks(take((l) => /^\s*>/.test(l)).map((l) => l.replace(/^\s*> ?/, "")).join("\n"))));
    else if (ITEM.test(line)) {
      const first = ITEM.exec(line), base = first[1].length, numbered = /\d/.test(first[2]);
      const list = el(numbered ? "ol" : "ul", numbered ? { start: parseInt(first[2], 10) } : {});
      for (let m; i < lines.length && (m = ITEM.exec(lines[i])) && m[1].length === base && /\d/.test(m[2]) === numbered;) {
        const body = [lines[i++].slice(m[0].length)];
        // Indented lines belong to this item, and so do blank lines between them.
        for (let next; (next = lines.findIndex((l, n) => n >= i && l.trim())) >= 0 && indent(lines[next]) > base;)
          while (i <= next) { const l = lines[i++]; body.push(l.slice(Math.min(m[0].length, Math.max(0, indent(l))))); }
        list.append(el("li", {}, blocks(body.join("\n"))));
        const next = lines.findIndex((l, n) => n >= i && l.trim());
        if (next >= 0 && ITEM.test(lines[next])) i = next;
      }
      out.push(list);
    } else out.push(el("p", {}, inline([lines[i++], ...take((l) => l.trim() && !BREAK.test(l) && !ITEM.test(l))].join("\n"))));
  }
  return out;
}

// ---------- talking to the server ----------
async function call(method, path, body) {
  let res, out;
  try {
    res = await fetch(`/api/${path}`, {
      method, headers: { "content-type": "application/json" }, body: method === "GET" ? undefined : JSON.stringify(body || {}),
    });
    out = await res.json();
  } catch {
    throw new Error("The task board server isn’t running. Start it again, then retry.");
  }
  if (!res.ok) throw Object.assign(new Error(out.error), { code: out.code, status: res.status });
  return out;
}

let toastTimer;
function toast(text, label, action) {
  const box = $("#toast"), hide = () => box.matches(":popover-open") && box.hidePopover();
  hide();
  box.replaceChildren(text, ...(label ? [el("button", { textContent: label, onclick: () => { hide(); action(); } })] : []));
  box.showPopover();
  clearTimeout(toastTimer);
  toastTimer = setTimeout(hide, 6000);
}
const attempt = (fn) => async (...args) => {
  try { return await fn(...args); } catch (e) { toast(e.message); }
};

let raw = "", latest = 0;
const edits = new Map(); // task id -> fields changed here and not saved yet
async function load() {
  const ticket = ++latest;
  const next = await call("GET", "state");
  next.usual ||= []; // the server is older than this page until it is restarted
  const text = JSON.stringify(next);
  if (ticket !== latest || text === raw) return; // a newer load has started, or nothing changed
  raw = text;
  // Each task stays the same object, so an open view keeps working on current values.
  const old = new Map(data?.tasks.map((t) => [t.id, t]));
  next.tasks = next.tasks.map((t) => {
    const keep = old.get(t.id) || {};
    for (const k in keep) if (!(k in t)) delete keep[k];
    return Object.assign(keep, { model: "", effort: "" }, t, edits.get(t.id));
  });
  const first = !data;
  data = next;
  first ? boot() : redraw();
}

let saveTimer, saving = Promise.resolve();
function edit(t, changes, now) {
  Object.assign(t, changes);
  edits.set(t.id, { ...edits.get(t.id), ...changes });
  if (t.id === S.open) seen = look(t);
  clearTimeout(saveTimer);
  if (now) attempt(flush)();
  else saveTimer = setTimeout(attempt(flush), 500);
}
function flush() {
  clearTimeout(saveTimer);
  saving = saving.catch(() => {}).then(async () => {
    if (!edits.size) return;
    for (const [id, changes] of [...edits]) {
      const sent = { ...changes };
      try {
        await call("PATCH", `tasks/${id}`, sent);
      } catch (e) {
        if (e.status === 404) edits.delete(id); // deleted elsewhere; anything else is tried again
        throw e;
      }
      const left = Object.fromEntries(Object.entries(edits.get(id) || {}).filter(([k, v]) => sent[k] !== v));
      Object.keys(left).length ? edits.set(id, left) : edits.delete(id);
    }
    await load();
  });
  return saving;
}
addEventListener("beforeunload", (e) => { if (edits.size) { attempt(flush)(); e.preventDefault(); } });

// ---------- redrawing when something changed elsewhere ----------
// Waits while a pointer is down, a card is being dragged or a menu is open, so nothing moves under the cursor.
let stale = false, held = false, dragging = false;
function later() { if (stale && !held && !dragging && !closeMenu) redraw(); }
const letGo = () => setTimeout(() => { held = false; later(); });
addEventListener("pointerdown", () => (held = true), true);
addEventListener("pointerup", letGo, true);
addEventListener("pointercancel", letGo, true);
addEventListener("dragstart", () => (dragging = true));
addEventListener("dragend", () => { dragging = false; letGo(); });

const ident = (n) => n.dataset.id || n.dataset.fold || n.ariaLabel || n.textContent;
function keepFocus(root, fn) {
  const was = root.contains(document.activeElement) ? document.activeElement : null;
  fn();
  if (was && document.activeElement !== was) (was.isConnected ? was : [...root.querySelectorAll(was.tagName)].find((n) => ident(n) === ident(was)))?.focus({ preventScroll: true });
}
function redraw() {
  if (held || dragging || closeMenu) { stale = true; return; }
  stale = false;
  if (S.view === "task" && !task(S.open)) S.view = "board";
  drawNotice();
  keepFocus($("#side"), drawSide);
  if (!document.activeElement.matches("#head .name")) keepFocus($("#head"), drawHead);
  if (S.view === "board") keepFocus($("#main"), drawBoard);
  else refreshTask();
}

// ---------- menu ----------
// `items` is a list, or for projects a function of the search text that returns one.
let closeMenu = null;
function menu(anchor, items, note) {
  const again = anchor.getAttribute("aria-expanded") === "true";
  closeMenu?.();
  if (again) return;
  const from = typeof items === "function" ? items : () => items;
  const find = from === items && data.projects.length > FEW && el("input", { className: "find", placeholder: `Search ${data.projects.length} projects`, autocomplete: "off", aria: { label: "Search projects" }, oninput: () => fill() });
  const list = el("div", { className: "menu-list" });
  let btns = [];
  const fill = (all) => {
    btns = from(find ? find.value.trim() : "", all).map((it) => el("button", { type: "button", onclick: () => { if (it.all) { fill(true); find.focus(); } else { close(true); it.pick(); } }, aria: it.all ? { role: "menuitem" } : { role: "menuitemradio", checked: String(!!it.on) } },
      it.icon, el("span", { className: "cut", textContent: it.label }), it.on && el("span", { className: "tick" }, icon("check", 14))));
    list.replaceChildren(...(btns.length ? btns : [el("p", { textContent: "No project matches." })]));
    list.scrollTop = 0;
  };
  const box = el("div", { className: `menu${find ? " finds" : ""}`, aria: { role: "menu" } }, note && el("p", { textContent: note }), find, list);
  fill();
  (anchor.closest("dialog") || document.body).append(box);
  const a = anchor.getBoundingClientRect(), b = box.getBoundingClientRect();
  // A dialog in the top layer is still positioned from the window here, since it has no transform.
  box.style.left = `${Math.max(8, Math.min(a.left, innerWidth - b.width - 8))}px`;
  box.style.top = `${a.bottom + 5 + b.height > innerHeight - 8 ? Math.max(8, a.top - b.height - 5) : a.bottom + 5}px`;
  if (find) Object.assign(box.style, { width: `${b.width}px`, height: `${b.height}px` }); // keeps still while searching
  anchor.setAttribute("aria-expanded", "true");
  (find || btns.find((x) => x.ariaChecked === "true") || btns[0])?.focus();
  const outside = (e) => { if (!box.contains(e.target) && !anchor.contains(e.target)) close(); };
  function close(back) {
    box.remove(); closeMenu = null; setTimeout(later); anchor.setAttribute("aria-expanded", "false");
    removeEventListener("pointerdown", outside, true);
    if (back) anchor.focus();
  }
  closeMenu = close;
  addEventListener("pointerdown", outside, true);
  box.onkeydown = (e) => {
    const typing = e.target === find, i = btns.indexOf(document.activeElement);
    if (e.isComposing) return;
    const go = { ArrowDown: i + 1, ArrowUp: typing ? -1 : i - 1, ...(typing ? {} : { Home: 0, End: -1 }) }[e.key];
    if (go !== undefined) { e.preventDefault(); (find && !typing && go < 0 && e.key === "ArrowUp" ? find : btns.at(go % btns.length))?.focus(); }
    else if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); close(true); }
    else if (e.key === "Tab") close(true);
    else if (typing) { if (e.key === "Enter") { e.preventDefault(); if (find.value.trim()) btns[0]?.click(); } }
    else if (e.key.length === 1 && e.key !== " " && !e.metaKey && !e.ctrlKey) find ? find.focus() : btns.find((x) => x.textContent.toLowerCase().startsWith(e.key.toLowerCase()))?.focus();
  };
}
const picker = (label, value, lead, items, props = {}) => {
  const b = el("button", { className: "btn", type: "button", ...props, aria: { haspopup: "menu", expanded: "false", label: `${label}: ${value}` } }, lead, el("span", { className: "cut", textContent: value }), icon("down", 13, "chev"));
  b.onclick = () => menu(b, items(), label);
  return b;
};
const projectItems = (current, pick) => (q, all) => {
  const names = [...new Set(q ? [...data.projects, current].filter((p) => p && matches(q)(p)) : ["", ...shortlist(), ...(all ? data.projects : []), current])];
  const items = names.map((p) => ({ icon: tile(p), label: p || "No project", on: p === current, pick: () => pick(p) }));
  if (!q && data.projects.some((p) => !names.includes(p))) items.push({ icon: icon("dots", 18), label: `Show all ${data.projects.length} projects`, all: true });
  return items;
};
const columnItems = (t) => COLUMNS.filter(([k]) => k !== "running" || t.thread)
  .map(([k, name]) => ({ icon: glyph(k), label: name, on: k === t.status, pick: () => move(t, k) }));
const modelOf = (t) => data.models.find((m) => m.id === t.model);
const modelName = (t) => (t.model ? modelOf(t)?.name || t.model : "T3 default");
const effortName = (x) => (x === "xhigh" ? "Extra high" : x && x[0].toUpperCase() + x.slice(1));
const modelPickers = (t, save, redraw) => [
  picker("Model", modelName(t), null, () => [{ id: "", name: "T3 default" }, ...data.models].map((m) => ({ label: m.name, on: m.id === t.model, pick: () => { save({ model: m.id, effort: m.efforts?.includes(t.effort) ? t.effort : "" }); redraw("Model"); } }))),
  el("span", { className: "sep" }),
  picker("Effort", effortName(t.effort) || (t.model ? "Default" : "Default effort"), null, () => ["", ...(modelOf(t)?.efforts || [])].map((x) => ({ label: effortName(x) || "Default", on: x === t.effort, pick: () => { save({ effort: x }); redraw("Effort"); } })), { disabled: !modelOf(t), title: t.model ? "" : "Pick a model first" }),
];

// ---------- changing tasks ----------
const patch = async (id, changes) => { await flush(); await call("PATCH", `tasks/${id}`, changes); await load(); };
const move = attempt(async (t, status) => {
  if (t.status === status) return;
  // Moving a card never launches an agent by itself.
  if (status === "running" && !t.thread) {
    openTask(t.id);
    $("#start")?.focus();
    return toast("Check the brief, then start the thread.");
  }
  const { id, status: was } = t;
  await patch(id, { status });
  toast(`Moved to ${COLS[status]}.`, "Undo", attempt(() => patch(id, { status: was })));
});
const moveTo = attempt(async (t, project) => {
  if (t.project === project) return;
  const { id, project: was } = t;
  await patch(id, { project });
  toast(`Moved to ${project || "No project"}.${t.thread && was ? ` Its thread stays in ${was} in T3 Code.` : ""}`, "Undo", attempt(() => patch(id, { project: was })));
});
// Cards and sidebar rows can be dropped on a column, or on a project in the sidebar.
const drags = (t, box = (n) => n) => ({
  draggable: true,
  ondragstart: (e) => {
    const n = box(e.currentTarget);
    e.dataTransfer.setData("text/plain", t.id);
    e.dataTransfer.effectAllowed = "move";
    requestAnimationFrame(() => { n.classList.add("drag"); $("#app").classList.add("moving"); });
  },
  ondragend: (e) => { box(e.currentTarget).classList.remove("drag"); $("#app").classList.remove("moving"); },
});
const drops = (put) => ({
  ondragover: (e) => { e.preventDefault(); e.currentTarget.classList.add("over"); },
  ondragleave: (e) => { if (!e.currentTarget.contains(e.relatedTarget)) e.currentTarget.classList.remove("over"); },
  ondrop: (e) => {
    e.preventDefault();
    e.currentTarget.classList.remove("over");
    dragging = held = false;
    const t = task(e.dataTransfer.getData("text/plain"));
    if (t) put(t, e.currentTarget);
    $("#app").classList.remove("moving");
  },
});
const remove = attempt(async (t) => {
  const { id } = t;
  await flush();
  await call("DELETE", `tasks/${id}`);
  if (S.open === id) { S.open = null; S.view = "board"; setHash(); }
  await load();
  draw();
  toast("Task deleted.", "Undo", attempt(async () => { await call("POST", `tasks/${id}/restore`); await load(); }));
});
const setHash = () => history.replaceState(null, "", S.view === "task" ? `#${S.open}` : location.pathname);
function openTask(id) {
  const t = task(id);
  if (!t) return;
  attempt(flush)();
  if (t.status === "done") S.showDone = true;
  Object.assign(S, { view: "task", open: id, editing: false, showBrief: false });
  setHash();
  $("#app").classList.remove("drawer");
  draw();
  $("#groups [aria-current]")?.scrollIntoView({ block: "nearest" });
  if (kind(t) === "needs-you" && matchMedia("(hover: hover)").matches) $("#reply")?.focus();
}
function toBoard() {
  attempt(flush)();
  S.view = "board";
  setHash();
  draw();
  $(`.card[data-id="${CSS.escape(S.open || "")}"]`)?.focus({ preventScroll: true });
}
const setFilter = (f) => { attempt(flush)(); S.filter = f; S.view = "board"; setHash(); draw(); };

const starting = new Set(); // task ids being started
const problems = new Map(); // task id -> why its last start failed
async function launch(t, addProject = false) {
  const { id } = t;
  if (starting.has(id)) return;
  starting.add(id);
  problems.delete(id);
  drawTask();
  const here = () => S.view === "task" && S.open === id;
  try {
    await flush();
    await call("POST", `tasks/${id}/start`, { addProject });
  } catch (e) {
    problems.set(id, e);
    starting.delete(id);
    return here() ? drawTask() : toast(e.message, "Open task", () => openTask(id));
  }
  await load().catch(() => {});
  starting.delete(id);
  if (here()) begin(task(id), $(".draft .composer"));
  else toast("Thread started.", "Open task", () => openTask(id));
}

// The brief card becomes the first message of the conversation: same card, new size and place.
function begin(t, card) {
  if (!t?.thread || !card) { if (card?.open) card.close(); return t ? openTask(t.id) : draw(); }
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const from = card.getBoundingClientRect();
  const rows = Object.fromEntries([...card.querySelectorAll(".part")].map((p) => [p.dataset.part, { left: p.querySelector(".lab").getBoundingClientRect().left + 22, top: p.querySelector(".lab").getBoundingClientRect().top }]));
  const words = Object.fromEntries([...card.querySelectorAll(".part")].map((p) => [p.dataset.part, p.querySelector("textarea").getBoundingClientRect()]));
  const look = getComputedStyle(card);
  const old = { background: look.backgroundColor, border: look.borderTopColor };
  const bar = card.querySelector(".bar").cloneNode(true);
  if (card.open) card.close();
  Object.assign(S, { view: "task", open: t.id, editing: false });
  setHash();
  draw();
  $("#scroll").scrollTop = 0;
  if (calm || document.hidden) return $("#reply")?.focus();

  const T = 320, ease = "cubic-bezier(.3, .8, .25, 1)";
  const wrap = $(".sent"), msg = $(".bubble", wrap), scroll = $("#scroll");
  const to = msg.getBoundingClientRect(), box = wrap.getBoundingClientRect(), after = getComputedStyle(msg);
  const inner = [...msg.querySelectorAll(".part")].map((p) => [p, p.getBoundingClientRect()]);
  const moves = inner.flatMap(([p]) => [[p.children[0], rows[p.dataset.part]], [p.children[1], words[p.dataset.part]]]).map(([n, was]) => [n, was, n.getBoundingClientRect()]);
  wrap.style.height = `${to.height}px`;
  inner.forEach(([p, r]) => { p.style.width = `${r.width}px`; });
  Object.assign(msg.style, { position: "absolute", left: `${to.left - box.left}px`, top: 0, maxWidth: "none", overflow: "hidden", zIndex: 5 });
  scroll.style.overflow = "visible";
  bar.removeAttribute("id"); bar.querySelectorAll("[id]").forEach((n) => n.removeAttribute("id"));
  Object.assign(bar.style, { position: "absolute", insetInline: 0, bottom: 0 });
  bar.inert = true;
  msg.append(bar);
  const end = msg.animate([
    { transform: `translate(${from.left - to.left}px, ${from.top - to.top}px)`, width: `${from.width}px`, height: `${from.height}px`, backgroundColor: old.background, borderColor: old.border, borderRadius: "18px" },
    { transform: "none", width: `${to.width}px`, height: `${to.height}px`, backgroundColor: after.backgroundColor, borderColor: "transparent", borderRadius: after.borderRadius },
  ], { duration: T, easing: ease });
  for (const [n, was, now] of moves) {
    n.animate([{ transform: `translate(${was.left - from.left - (now.left - to.left)}px, ${was.top - from.top - (now.top - to.top)}px)` }, { transform: "none" }], { duration: T, easing: ease });
  }
  bar.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 70, fill: "forwards" });
  const enter = { duration: 200, delay: T - 200, easing: "ease-out", fill: "backwards" };
  document.querySelectorAll(".agent, .meta").forEach((n) => n.animate([{ opacity: 0 }, { opacity: 1 }], enter));
  $("#dock").animate([{ opacity: 0, transform: "translateY(16px)" }, { opacity: 1, transform: "none" }], enter);
  Promise.race([end.finished.catch(() => {}), new Promise((done) => setTimeout(done, T + 150))]).then(() => {
    bar.remove(); msg.removeAttribute("style"); wrap.removeAttribute("style"); scroll.style.overflow = "";
    inner.forEach(([p]) => p.removeAttribute("style"));
    if (document.activeElement === document.body) $("#reply")?.focus();
  });
}

// ---------- sidebar ----------
function taskIcon(t, live) {
  const k = kind(t);
  return el("span", { className: `ico${t.status === "running" ? ` ${k}` : ""}` }, taskRing(t, 16, live), el("span", { className: "sr", textContent: STATES[k] || COLS[k] }));
}
// Kept between redraws, so typing isn't interrupted.
const sideFind = el("input", { className: "find", autocomplete: "off", aria: { label: "Search projects" }, onkeydown: (e) => {
  if (e.key !== "Escape" || !sideFind.value) return;
  e.stopPropagation();
  sideFind.value = "";
  sideFind.oninput();
} });
function drawSide() {
  const scroll = $("#groups")?.scrollTop || 0, high = $("#waiting")?.scrollTop || 0;
  const focus = data.focus.projects;
  const all = !focus.length || S.filter === "all" || (S.filter !== "today" && !focus.includes(S.filter));
  const unique = (list) => [...new Set(list)].filter(Boolean);
  const projectsOf = (ok) => data.tasks.filter(ok).map((t) => t.project).sort();
  const near = unique([...focus, ...(all ? data.usual : []), ...projectsOf((t) => t.status === "running" && !waits(t))]);
  const far = all ? unique(projectsOf((t) => t.status !== "done")).filter((p) => !near.includes(p)) : [];
  const names = S.more || far.length < 3 ? [...near, ...far] : near;
  const row = (t) => el("button", {
    className: `row${waits(t) ? " hot" : ""}`, title: t.title, dataset: { id: t.id }, onclick: () => openTask(t.id), ...drags(t),
    aria: { current: S.view === "task" && S.open === t.id ? "page" : null },
  }, t.status === "done" ? tile(t.project) : taskIcon(t), el("span", { className: "cut", textContent: t.title }),
    waits(t) ? [el("span", { className: "sr", textContent: `, ${t.project || "no project"}` }), tile(t.project)]
      : t.status === "running" ? since(t.started, "when", true) : t.status === "done" && el("span", { className: "when", textContent: dayOf(finishedAt(t)) }));
  const group = (p) => {
    const open = data.tasks.filter((t) => t.project === p && t.status !== "done");
    const rows = open.filter((t) => !waits(t)).sort(byRank); // waiting tasks are listed above instead
    if (!rows.length && !p) return null;
    const shut = S.shut.has(p) && !S.find;
    return el("section", { className: `grp${shut ? " shut" : ""}`, ...drops((t) => moveTo(t, p)), aria: { label: p || "No project" } },
      el("div", { className: "grp-h" },
        el("button", { onclick: () => { shut ? S.shut.delete(p) : S.shut.add(p); keepFocus($("#side"), drawSide); }, aria: { expanded: String(!shut) } }, tile(p), el("span", { className: "cut", textContent: p || "No project" }), icon("down", 13, "chev")),
        el("button", { className: "btn icon", title: p ? `Add task to ${p}` : "Add task", onclick: () => openNew(p), aria: { label: p ? `Add task to ${p}` : "Add task without a project" } }, icon("plus", 15))),
      !shut && [rows.map(row),
        !open.length && focus.includes(p) && el("p", { className: "row more" }, el("span", { className: "ico" }), "No open tasks")]);
  };
  const past = data.tasks.filter((t) => t.status === "done" && (all || !t.project || names.includes(t.project))).sort(byFinish);
  const found = () => unique([...data.projects, ...projectsOf(() => true)]).filter(matches(S.find)).sort((a, b) => a.localeCompare(b));
  const groups = () => el("div", { id: "groups" }, S.find ? [found().map(group), !found().length && el("p", { className: "hintline", textContent: "No project matches. Add its folder to config.json." })] : [
    !focus.length && el("p", { className: "hintline", textContent: "Choose the few projects you’ll work on today, and the rest stay out of the way." }),
    names.map(group),
    far.length > 2 && el("button", { className: "row more", dataset: { id: "more" }, onclick: () => { S.more = !S.more; keepFocus($("#side"), drawSide); }, aria: { expanded: String(S.more) } }, el("span", { className: "ico" }, icon("dots", 15)), S.more ? "Show fewer projects" : `Show ${far.length} more projects`),
    group(""),
    past.length > 0 && el("section", { className: "grp", aria: { label: "Done" } },
      el("button", { className: "row more", dataset: { id: "past" }, onclick: () => { S.showDone = !S.showDone; keepFocus($("#side"), drawSide); if (S.showDone) $('[data-id="past"]').scrollIntoView({ block: "start" }); }, aria: { expanded: String(S.showDone) } }, el("span", { className: "ico" }, glyph("done")), S.showDone ? "Hide done" : `Show ${past.length} done`),
      S.showDone && past.map(row))]);
  sideFind.placeholder = `Search ${data.projects.length} projects`;
  sideFind.oninput = () => { S.find = sideFind.value.trim(); $("#groups").replaceWith(groups()); };
  const waiting = data.tasks.filter(waits).sort(byRank);
  $("#side").replaceChildren(...[
    el("div", { className: "brand" }, "Task board", el("button", { className: "btn icon", title: "Hide sidebar", onclick: toggleSide, aria: { label: "Hide sidebar" } }, icon("panel"))),
    el("div", { className: "acts" },
      el("button", { onclick: () => openNew() }, icon("plus"), "Add task", el("kbd", { textContent: "N" })),
      el("button", { onclick: openCmd }, icon("search"), "Search", el("kbd", { textContent: `${MOD}K` }))),
    waiting.length > 0 && el("section", { id: "waiting", aria: { label: "Waiting on you" } }, el("h2", { textContent: "Waiting on you" }), waiting.map(row)),
    el("div", { className: "sect" }, el("h2", { textContent: !focus.length ? "Projects" : all ? "All projects" : "Today’s projects" }),
      el("button", { className: "btn", onclick: openPicker, title: "Choose today’s projects" }, icon("sliders", 14), "Choose projects")),
    (data.projects.length > FEW || S.find) && sideFind,
    groups(),
    el("button", { id: "elsewhere", className: "row", ...drops((t, zone) => menu(zone, projectItems(t.project, (p) => moveTo(t, p)), "Move to project")), aria: { expanded: "false" } }, el("span", { className: "ico" }, icon("search", 14)), "Drop here for another project"),
    data.release && el("a", { id: "release", className: "row", href: data.release.url, target: "_blank", rel: "noreferrer", title: "See what changed" }, el("span", { className: "cut", textContent: `Version ${data.release.version} is available` }), icon("out", 13)),
    el("div", { className: "side-f" }, el("span", { className: "cut", style: { "margin-inline-end": "auto" }, textContent: new Date().toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" }) }),
      el("button", { className: "btn icon", onclick: openLegend, title: "What the rings mean", aria: { label: "What the rings mean" } }, glyph("info")),
      el("button", { className: "btn icon", onclick: flipTheme, title: themeLabel(), aria: { label: themeLabel() } }, icon(isDark() ? "sun" : "moon"))),
  ].filter(Boolean));
  $("#groups").scrollTop = scroll;
  if ($("#waiting")) $("#waiting").scrollTop = high;
  document.title = `${waiting.length ? `(${waiting.length}) ` : ""}Task board`;
}
const narrow = matchMedia("(max-width: 760px)");
function toggleSide() {
  if (narrow.matches) return $("#app").classList.toggle("drawer");
  store("closed", $("#app").classList.toggle("closed"));
  if (S.view === "board") drawBoard();
}
$("#scrim").onclick = toggleSide;
const system = matchMedia("(prefers-color-scheme: dark)");
const isDark = () => (document.documentElement.dataset.theme || (system.matches ? "dark" : "light")) === "dark";
const themeLabel = () => (isDark() ? "Use light theme" : "Use dark theme");
function flipTheme() {
  const next = isDark() ? "light" : "dark";
  document.documentElement.dataset.theme = next;
  store("theme", next);
  drawSide();
}
system.addEventListener("change", () => data && drawSide());

// ---------- header ----------
function drawHead() {
  const t = S.view === "task" && task(S.open), focus = data.focus.projects;
  const chip = (f, ...kids) => el("button", { className: "chip", onclick: () => setFilter(S.filter === f && f !== "all" ? "today" : f), aria: { pressed: String(S.filter === f) } }, ...kids);
  const extra = !["today", "all", ...focus].includes(S.filter) ? [S.filter] : [];
  const left = t
    ? [picker("Project", t.project || "No project", tile(t.project), () => projectItems(t.project, (project) => { edit(t, { project }, true); draw(); })),
      (t.thread || t.status === "done") && el("input", {
        className: "name", value: t.title, maxLength: 200, title: t.title, aria: { label: "Title" }, oninput: (e) => { const title = e.target.value.trim(); if (title) { edit(t, { title }); drawSide(); } },
        onblur: (e) => { e.target.value = t.title; attempt(flush)(); }, onkeydown: (e) => { if (e.key === "Enter") e.target.blur(); } }),
      picker("Column", COLS[t.status], glyph(t.status, 16), () => columnItems(t), { id: "column" })]
    : [chip("today", "Today"), [...focus, ...extra].map((p) => chip(p, tile(p), p)), chip("all", "Everything")];
  const seg = (view, name, text, go) => el("button", { onclick: go, aria: { pressed: String(S.view === view) } }, icon(name, 14), text);
  const first = () => (task(S.open) || [...data.tasks].sort(byRank)[0])?.id;
  const url = t && /^https:\/\//.test(t.link || "") ? t.link : "";
  $("#head").replaceChildren(
    el("button", { className: "btn icon only-closed", title: "Show sidebar", onclick: toggleSide, aria: { label: "Show sidebar" } }, icon("panel")),
    el("button", { className: "btn icon only-closed", title: "Search", onclick: openCmd, aria: { label: "Search" } }, icon("search")),
    el("button", { className: "btn icon only-closed", title: "Add task", onclick: () => openNew(), aria: { label: "Add task" } }, icon("plus")),
    el("div", { className: "left" }, left.flat().filter(Boolean)),
    el("div", { className: "right" },
      url && el("a", { className: "btn line", href: url, target: "_blank", rel: "noreferrer", title: "Open in T3 Code", aria: { label: "Open in T3 Code" } }, icon("out", 14), el("span", { className: "opt-w", textContent: "Open in T3 Code" })),
      t && el("button", { className: "btn icon", title: "Delete task", onclick: () => remove(t), aria: { label: "Delete task" } }, icon("trash", 15)),
      el("div", { className: "seg", aria: { role: "group", label: "View" } },
        seg("board", "board", "Board", toBoard),
        seg("task", "chat", "Task", () => (first() ? openTask(first()) : openNew())))));
}
function drawNotice() {
  const { date, projects } = data.focus, box = $("#notice");
  box.hidden = !projects.length || date === data.today;
  if (!box.hidden) box.replaceChildren("New day. These are the projects you picked last time.",
    el("button", { textContent: "Keep them", onclick: () => setFocus(projects) }),
    el("button", { textContent: "Choose again", onclick: openPicker }));
}

// ---------- board ----------
function drawCard(t) {
  const running = t.status === "running", k = kind(t);
  const say = running ? plain(t.say) : ["info", "blocked"].includes(t.status) ? t.missing : "";
  const n = count(t);
  const card = el("button", {
    className: `card${k === "needs-you" ? " ask" : ""}${t.status === "done" ? " past" : ""}`, dataset: { id: t.id }, onclick: () => openTask(t.id), ...drags(t, () => item),
    oncontextmenu: (e) => { e.preventDefault(); more.click(); },
  },
    taskRing(t, 16, true), el("b", { textContent: t.title }),
    running && el("span", { className: `state ${k}`, textContent: STATES[k] }),
    say && el("span", { className: "say", textContent: say }),
    el("span", { className: "foot" }, tile(t.project), el("span", { className: "cut", textContent: t.project || "No project" }),
      running ? since(t.started, "end")
        : t.status === "done" ? el("span", { className: "end", textContent: dayOf(finishedAt(t)) })
        : el("span", { className: "end", title: n === 4 ? "The brief is complete" : `Still empty: ${missingNames(t)}` }, el("span", {}, `${n} of 4`, el("span", { className: "sr", textContent: " parts of the brief filled in" })))));
  const more = el("button", { className: "btn icon", title: "Move to another column", aria: { label: `Move ${t.title}`, haspopup: "menu", expanded: "false" } }, icon("dots", 15));
  more.onclick = () => menu(more, COLUMNS.map(([key, name]) => ({ icon: glyph(key), label: name, on: key === t.status, pick: () => move(t, key) })), "Move to");
  const item = el("div", { className: "item" }, card, more);
  return item;
}
// A card preview has no room for formatting.
const plain = (text) => (text || "").replace(/```\w*|\*\*|`|^\s*#+\s+/gm, "").replace(/\[([^\]]+)\]\([^)\s]+\)/g, "$1").replace(/\s+/g, " ").trim();
// Columns fold to a rail when there isn't room: Done first, then Ideas, then the rest. One opened by hand stays open.
const RAIL = 40, MIN = 196;
function openCols() {
  const keys = COLUMNS.map(([k]) => k);
  if (matchMedia("(max-width: 760px)").matches) return new Set(keys);
  const open = new Set(keys.filter((k) => S.fold[k] !== "shut")), width = $("#main").clientWidth - 40;
  const each = () => (width - (6 - open.size) * RAIL) / (open.size + (open.has("running") ? .25 : 0));
  for (const k of ["done", "idea", "blocked", "info", "ready"]) if (open.has(k) && S.fold[k] !== "open" && open.size > 1 && each() < MIN) open.delete(k);
  return open;
}
function setFold(k, how) {
  // Only the latest one opened by hand is held open, so the board always fits.
  if (how === "open") for (const x in S.fold) if (S.fold[x] === "open") delete S.fold[x];
  S.fold[k] = how;
  store("fold", S.fold);
  drawBoard();
  $(`[data-fold="${k}"]`)?.focus();
}
function drawBoard() {
  const open = openCols();
  const keep = Object.fromEntries([...document.querySelectorAll("#board .col")].map((c) => [c.dataset.col, $(".stack, .dots", c)?.scrollTop]));
  const x = $("#board")?.scrollLeft || 0;
  const jump = el("nav", { id: "jump", aria: { label: "Columns" } });
  const cols = COLUMNS.map(([key, name], i) => {
    const list = data.tasks.filter((t) => t.status === key && shown(t));
    if (key === "running") list.sort(byRank);
    if (key === "done") list.sort(byFinish);
    const cut = TUCK[key] && list.length > TUCK[key] ? list.length - TUCK[key] : 0;
    jump.append(el("button", { title: name, onclick: () => cols[i].scrollIntoView({ inline: "start", block: "nearest" }), aria: { label: `${name}, ${list.length}`, pressed: "false" } }, key === "running" && list.length ? taskIcon(list[0], true) : glyph(key), String(list.length)));
    return el("section", {
      className: `col${open.has(key) ? "" : " rail"}`, dataset: { col: key }, aria: { label: name },
      ...drops((t) => move(t, key)),
    }, !open.has(key) ? [
      el("button", { className: "unfold", title: `Open ${name}`, dataset: { fold: key }, onclick: () => setFold(key, "open"), aria: { expanded: "false", label: `Open ${name}, ${list.length} ${list.length === 1 ? "task" : "tasks"}` } },
        glyph(key), el("span", { className: "n", textContent: list.length }), el("span", { className: "v", textContent: name })),
      key !== "done" && list.length > 0 && el("div", { className: "dots" }, list.map((t) => el("button", { title: t.title, dataset: { id: t.id }, onclick: () => openTask(t.id), aria: { label: t.title } }, taskRing(t, 16, true)))),
    ] : [el("h2", {}, glyph(key), name, el("span", { className: "n", textContent: list.length }),
      el("button", { className: "btn icon fold", title: `Fold ${name}`, dataset: { fold: key }, onclick: () => setFold(key, "shut"), aria: { expanded: "true", label: `Fold ${name}` } }, icon("fold", 15))),
      el("div", { className: "stack" }, (cut && !S.all.has(key) ? list.slice(0, TUCK[key]) : list).map(drawCard),
        cut > 0 && el("button", { className: "show", dataset: { id: `show-${key}` }, textContent: S.all.has(key) ? "Show fewer" : `Show ${cut} more`, onclick: () => { S.all.has(key) ? S.all.delete(key) : S.all.add(key); keepFocus($("#main"), drawBoard); } }),
        key === "idea" && el("button", { className: "add", onclick: () => openNew() }, icon("plus", 15), "Add task", el("kbd", { textContent: "N" })),
        key === "idea" && !data.tasks.length && el("p", { className: "none-here", textContent: "Add a rough task. Details can wait." }),
        key !== "idea" && !list.length && el("p", { className: "none-here", textContent: "No tasks" }))]);
  });
  const board = el("div", { id: "board", style: { "grid-template-columns": COLUMNS.map(([k]) => !open.has(k) ? `${RAIL}px` : k === "running" ? "minmax(0, 1.25fr)" : "minmax(0, 1fr)").join(" ") } }, cols);
  board.onscroll = () => { const at = Math.round(board.scrollLeft / board.clientWidth); [...jump.children].forEach((b, i) => b.setAttribute("aria-pressed", String(i === at))); };
  $("#main").replaceChildren(jump, board);
  board.scrollLeft = x;
  board.onscroll();
  cols.forEach((c) => { const s = $(".stack, .dots", c); if (s) s.scrollTop = keep[c.dataset.col] || 0; });
}

// ---------- task ----------
function partMark(t, i) {
  const [key] = FIELDS[i], on = parts(t)[i];
  const open = key === "missing" && !!t.missing;
  return { on, open, mark: ring("brief", { on: [0, 1, 2, 3].map((n) => n === i && (on || open)) }), say: open ? "open question" : on ? "filled in" : "empty" };
}
function editPart(t, i, save) {
  const [key, label, hint] = FIELDS[i];
  const lab = el("span", { className: "lab" });
  const box = el("textarea", { value: t[key], placeholder: hint, rows: 1, aria: { label }, oninput: (e) => save({ [key]: e.target.value.trim() }) });
  const node = el("label", { className: "part", dataset: { part: key } }, lab, box);
  node.refresh = () => {
    const m = partMark(t, i);
    node.classList.toggle("on", m.on); node.classList.toggle("open", m.open);
    lab.replaceChildren(m.mark, label, el("span", { className: "sr", textContent: `, ${m.say}` }));
  };
  node.refresh();
  return node;
}
function drawDraft(t) {
  const busy = starting.has(t.id), problem = problems.get(t.id);
  const refresh = () => {
    fields.forEach((f) => f.refresh());
    const full = count(t) === 4;
    const stop = !t.project ? "Choose a project to start this." : !(t.goal || t.context) ? "Add a goal or some context to start this." : "";
    go.disabled = !!stop || busy;
    go.classList.toggle("soft", !full);
    go.firstChild.textContent = busy ? "Starting…" : full ? "Start thread" : "Start anyway";
    hint.textContent = stop || (full ? "The brief is sent to the agent as its first message." : `Still empty: ${missingNames(t)}.`);
    tally.textContent = `${count(t)} of 4 parts`;
    if (!full && t.missing && !stop) hint.textContent = `There’s an open question${missingNames(t) === "still missing" ? "" : ", and some parts are empty"}. The agent will start with what’s here.`;
  };
  const go = el("button", { className: "btn go", id: "start", onclick: () => launch(t) }, el("span"), el("kbd", { textContent: `${MOD}↵` }));
  const hint = el("p"), tally = el("span");
  const save = (changes) => { edit(t, changes); refresh(); };
  const fields = FIELDS.map((_, i) => editPart(t, i, save));
  const redraw = (label) => { attempt(flush)(); drawTask(); $(`.bar [aria-label^="${label}"]`)?.focus(); };
  const card = el("div", { className: "composer", inert: busy }, fields, el("div", { className: "bar" }, modelPickers(t, save, redraw), go));
  card.onkeydown = (e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey) && !go.disabled) { e.preventDefault(); launch(t); } };
  refresh();
  return el("div", { id: "scroll" }, el("div", { className: "wide draft" },
    el("textarea", { className: "big", rows: 1, value: t.title, maxLength: 200, aria: { label: "Title" },
      oninput: (e) => { const title = e.target.value.replace(/\s+/g, " ").trim(); if (title) { edit(t, { title }); drawSide(); } },
      onkeydown: (e) => { if (e.key === "Enter") { e.preventDefault(); $(".composer textarea").focus(); } }, onblur: (e) => (e.target.value = t.title) }),
    card,
    problem && el("p", { className: "problem", aria: { role: "alert" } }, problem.code === "not-in-t3"
      ? [`${t.project} isn’t a project in T3 Code yet.`, el("button", { textContent: "Add it and start", onclick: () => launch(t, true) })] : problem.message),
    el("div", { className: "under" }, hint, tally)));
}
function briefMessage(t) {
  if (!t.thread && !S.showBrief) return el("div", {}, el("div", { className: "sent" }, el("button", { className: "bubble words", style: { "flex-direction": "row", "align-items": "center" }, onclick: () => { S.showBrief = true; drawTask(); } }, ring("brief", { on: parts(t) }), `Show the brief, ${count(t)} of 4 parts`)));
  const fields = FIELDS.map(([key, label], i) => S.editing ? editPart(t, i, (changes) => { edit(t, changes); fields.forEach((f) => f.refresh()); })
    : t[key] ? el("div", { className: "part", dataset: { part: key } }, el("span", { className: "lab", textContent: label }), el("p", {}, inline(t[key]))) : null);
  const empty = !S.editing && !fields.some(Boolean);
  return el("div", {},
    el("div", { className: "sent" }, el("div", { className: `bubble${S.editing ? " editing" : ""}` }, empty ? el("p", { textContent: "The brief is empty." }) : fields)),
    el("div", { className: "meta" }, S.editing && t.thread ? "The agent won’t see changes made here." : t.started && ["Started ", since(t.started)],
      el("button", { className: "btn", onclick: () => { S.editing = !S.editing; attempt(flush)(); drawTask(); if (S.editing) $(".bubble textarea").focus(); } }, icon(S.editing ? "check" : "pencil", 12), S.editing ? "Save brief" : "Edit brief")));
}
function drawPast(t) {
  const day = dayOf(finishedAt(t));
  return [el("div", { id: "scroll" }, el("div", { className: "wide" }, briefMessage(t),
    el("div", { className: "past-line" }, glyph("done", 16), `Finished ${!day ? "" : /^(Today|Yesterday)$/.test(day) ? day.toLowerCase() : `on ${day}`}`,
      el("button", { className: "btn line", textContent: "Move to Ready", onclick: () => move(t, "ready") }))))];
}

const logs = new Map(); // task id -> the conversation as last read
const unsent = new Map(); // task id -> reply being written
const echoes = new Map(); // task id -> replies sent but not in the thread yet
let chat = null, chatTimer, reading = 0;
async function readThread(id) {
  clearTimeout(chatTimer);
  const ticket = ++reading;
  try {
    const log = await call("GET", `tasks/${id}/thread`);
    if (ticket !== reading) return;
    logs.set(id, log);
    const said = (text) => log.messages.filter((m) => m.role === "user" && m.text.trim() === text).length;
    echoes.set(id, (echoes.get(id) || []).filter((e) => said(e.text) <= e.before));
    if (task(id)) task(id).state = log.state;
  } catch (e) {
    if (ticket !== reading) return;
    logs.set(id, { messages: [], ...logs.get(id), error: e.message });
  }
  if (S.view !== "task" || S.open !== id || !task(id)?.thread) return;
  chat?.update();
  chatTimer = setTimeout(() => readThread(id), document.hidden || task(id).status !== "running" ? 20000 : 5000);
}
function drawChat(t) {
  const { id } = t;
  const send = el("button", { className: "btn go soft", textContent: "Send reply", title: "Enter", onclick: () => reply() });
  const box = el("textarea", { id: "reply", rows: 2, value: unsent.get(id) || "", aria: { label: "Reply to the agent" },
    oninput: () => { unsent.set(id, box.value); send.classList.toggle("soft", !box.value.trim()); },
    onkeydown: (e) => { if (e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); reply(); } } });
  send.classList.toggle("soft", !box.value.trim());
  const reply = attempt(async () => {
    const text = box.value.trim();
    if (!text) return box.focus();
    if (send.disabled) return;
    send.disabled = true;
    const before = (logs.get(id)?.messages || []).filter((m) => m.role === "user" && m.text.trim() === text).length;
    try {
      await call("POST", `tasks/${id}/reply`, { text });
      if (box.value.trim() === text) { box.value = ""; unsent.delete(id); send.classList.add("soft"); }
      echoes.set(id, [...(echoes.get(id) || []), { text, before: before + (echoes.get(id) || []).filter((e) => e.text === text).length }]);
      reading++; // a read that began before this reply is out of date
      await load();
      chat?.update();
      $("#scroll").scrollTop = 1e6;
      clearTimeout(chatTimer);
      chatTimer = setTimeout(() => S.open === id && readThread(id), 1500);
    } finally { send.disabled = false; }
  });
  const brief = el("div"), log = el("div"), strip = el("div");
  const used = el("span", { className: "used" });
  const drawn = {};
  // Each piece is only redrawn when its own content changes, so reading and typing aren't interrupted.
  const piece = (name, key, fn) => { const k = JSON.stringify(key); if (drawn[name] !== k) { drawn[name] = k; fn(); } };
  const update = () => {
    const k = kind(t), live = t.status === "running", { messages = [], more, error } = logs.get(id) || {};
    if (!S.editing) piece("brief", [FIELDS.map(([f]) => t[f]), t.started, S.editing], () => brief.replaceChildren(briefMessage(t)));
    else if (!brief.firstChild) brief.replaceChildren(briefMessage(t));
    piece("strip", [k], () => {
      strip.className = `strip ${live ? k : "working"}`;
      strip.replaceChildren(...[glyph(k, 16, true), STATES[k] || COLS[k],
        live && k === "finished" && el("button", { className: "btn line", textContent: "Move to Done", onclick: () => move(t, "done") })].filter(Boolean));
      box.placeholder = k === "needs-you" ? "Answer the agent" : k === "finished" ? "Ask for a change" : "Reply to the agent";
    });
    piece("used", [t.model, t.effort], () => (used.textContent = [modelName(t), effortName(t.effort)].filter(Boolean).join(", ")));
    const said = [...messages, ...(echoes.get(id) || []).map((e) => ({ role: "user", text: e.text }))];
    piece("log", [said, more, error, k === "working", logs.has(id)], () => {
      const scroll = $("#scroll"), first = !log.childNodes.length || !drawn.read;
      const low = scroll && scroll.scrollHeight - scroll.scrollTop - scroll.clientHeight < 80;
      log.replaceChildren(...[
        more && el("p", { className: "aside", textContent: "Earlier messages are in T3 Code." }),
        ...said.map((m) => m.role === "user" ? el("div", { className: "sent" }, el("p", { className: "bubble words" }, m.text)) : el("div", { className: "agent" }, blocks(m.text))),
        error ? el("p", { className: "problem", textContent: error })
          : !said.length && el("p", { className: "aside", textContent: !logs.has(id) ? "Reading the thread…" : k === "working" ? "The agent hasn’t replied yet." : "No replies in this thread." }),
      ].filter(Boolean));
      if (logs.has(id)) drawn.read = "1";
      if (scroll && (low || (first && said.length))) scroll.scrollTop = 1e6;
    });
  };
  update();
  chat = { id, update };
  readThread(id);
  return [
    el("div", { id: "scroll" }, el("div", { className: "wide" }, brief, log)),
    el("div", { id: "dock" }, el("div", { className: "wide composer" }, strip, box, el("div", { className: "bar" }, used, send))),
  ];
}
// What an open brief was drawn from, to tell whether something else has changed it.
const look = (t) => JSON.stringify([t.title, t.project, t.status, t.thread, t.model, t.effort, ...FIELDS.map(([k]) => t[k])]);
let seen = "";
function drawTask() {
  const t = task(S.open), keep = $("#scroll")?.scrollTop || 0, same = $("#main").dataset.open === t.id;
  clearTimeout(chatTimer);
  chat = null;
  seen = look(t);
  const out = t.thread ? drawChat(t) : t.status === "done" ? drawPast(t) : drawDraft(t);
  $("#main").dataset.open = t.id;
  $("#main").replaceChildren(...[out].flat());
  if (!CSS.supports("field-sizing", "content")) $("#main").querySelectorAll("textarea").forEach(fit);
  $("#scroll").scrollTop = same ? keep : logs.has(t.id) ? 1e6 : 0;
}
function refreshTask() {
  const t = task(S.open);
  if (starting.has(t.id)) return;
  if (chat && t.thread) return chat.update();
  if (look(t) === seen) return;
  if (document.activeElement.matches("#main textarea")) return void (stale = true); // not while someone is typing
  keepFocus($("#main"), drawTask);
}
$("#main").addEventListener("focusout", () => setTimeout(later));
const fit = (n) => { n.style.height = "auto"; n.style.height = `${n.scrollHeight}px`; };
if (!CSS.supports("field-sizing", "content")) addEventListener("input", (e) => { if (e.target.matches("textarea")) fit(e.target); });

function draw() {
  closeMenu?.();
  stale = false;
  if (S.view === "task" && !task(S.open)) S.view = "board";
  drawNotice(); drawSide(); drawHead();
  if (S.view === "board") { chat = null; clearTimeout(chatTimer); delete $("#main").dataset.open; drawBoard(); } else drawTask();
}

// ---------- add task ----------
// Opens small: a title and a project. It expands into the same brief the task view has, so a task
// you already understand can be written and started in one go. Closing keeps the draft.
// A task without a title is named after the first sentence of its goal.
function titleFrom(goal) {
  const line = goal.split("\n").map((l) => plain(l.replace(/^\s*([-*+>]|\d+[.)])\s+(\[[ x]\]\s+)?/i, ""))).find(Boolean) || "";
  const first = (/^.{12,}?[.!?](?=\s+\p{Lu})/u.exec(line)?.[0] || line).replace(/[.:]+$/, "");
  return first.length <= 80 ? first : `${first.slice(0, 80).replace(/\s+\S*$/, "")}…`;
}
let draft = stored("draft", null);
function openNew(project, full = false) {
  if ($("#new").open || !data) return;
  const dlg = $("#new"), kept = !!draft, focus = data.focus.projects;
  const known = (p) => data.projects.includes(p);
  const usual = [S.filter, stored("project", ""), focus[0]].find((p) => p && known(p)) || "";
  const t = draft ||= { title: "", project: usual, model: "", effort: "", goal: "", context: "", missing: "", done: "" };
  if (project !== undefined) t.project = project;
  if (t.project && !known(t.project)) t.project = "";
  const wrote = () => FIELDS.some(([k]) => t[k]) || t.model;
  let big = full || !!wrote(), busy = false;
  const named = () => t.title || titleFrom(t.goal);
  const goes = () => (count(t) === 4 ? "ready" : t.missing ? "info" : "idea");

  const title = el("textarea", { className: "ttl", placeholder: "What needs doing?", maxLength: 200, rows: 1, value: t.title, aria: { label: "Title" },
    oninput: () => { t.title = title.value.replace(/\s+/g, " ").trim(); refresh(); },
    onkeydown: (e) => {
      if (e.key !== "Enter" || e.isComposing || e.metaKey || e.ctrlKey) return;
      e.preventDefault();
      if (big) fields[0].querySelector("textarea").focus(); else if (e.shiftKey) grow(); else add();
    } });
  const ask = el("p", { className: "problem", hidden: true, aria: { role: "alert" } });
  const save = (changes) => { Object.assign(t, changes); refresh(); };
  const fields = FIELDS.map((_, i) => editPart(t, i, save));
  const list = el("div", { className: "parts" }, fields), tell = el("div", { className: "tell", aria: { live: "polite" } }), bar = el("div", { className: "bar" });
  const addBtn = el("button", { className: "btn", onclick: () => add() }, "Add task", el("kbd", { textContent: "↵" }));
  const go = el("button", { className: "btn go", onclick: () => begun() }, el("span"), el("kbd", { textContent: `${MOD}↵` }));

  function refresh() {
    if (draft) store("draft", t.title || wrote() ? t : null);
    title.placeholder = titleFrom(t.goal) || "What needs doing?";
    if (named()) { ask.hidden = true; title.removeAttribute("aria-invalid"); }
    if (!big) return;
    fields.forEach((f) => f.refresh());
    const n = count(t), done = n === 4;
    const need = !named() ? "" : !t.project ? " Choose a project to start it." : !(t.goal || t.context) ? " Add a goal or some context to start it." : "";
    tell.replaceChildren(ring("brief", { on: parts(t) }), el("span", { textContent: `${n} of 4 parts. Adds to ${COLS[goes()]}.${!t.title && named() ? " The title comes from the goal." : ""}${need}` }), kept ? el("button", { className: "btn", textContent: "Clear draft", onclick: clear }) : "");
    go.disabled = !named() || !t.project || !(t.goal || t.context);
    go.firstChild.textContent = busy ? "Starting…" : done ? "Start thread" : "Start anyway";
    // One main button at a time: Start once the brief is complete, Add until then.
    const lead = done && !go.disabled;
    go.className = lead ? "btn go" : "btn line"; addBtn.className = lead ? "btn line" : "btn go";
    go.lastChild.hidden = !lead; addBtn.lastChild.hidden = lead; addBtn.lastChild.textContent = `${MOD}↵`;
  }
  function fill(focus) {
    const pick = picker("Project", t.project || "No project", tile(t.project), () => projectItems(t.project, (v) => { t.project = v; fill("Project"); }));
    if (big) bar.replaceChildren(pick, el("span", { className: "sep" }), ...modelPickers(t, save, fill), el("span", { className: "ends" }, addBtn, go));
    else bar.replaceChildren(pick, el("button", { className: "btn", onclick: () => grow(), title: "Goal, context, model and effort" }, "Fill in the brief", el("kbd", { textContent: MAC ? "⇧↵" : "Shift ↵" })), addBtn);
    if (!big) addBtn.className = "btn go";
    dlg.classList.toggle("full", big);
    dlg.replaceChildren(...(big ? [title, ask, list, tell, bar] : [title, ask, bar]));
    refresh();
    if (focus) bar.querySelector(`[aria-label^="${focus}"]`)?.focus();
  }
  function grow() {
    const a = dlg.getBoundingClientRect();
    big = true; fill();
    const b = dlg.getBoundingClientRect();
    if (!matchMedia("(prefers-reduced-motion: reduce)").matches)
      dlg.animate([{ width: `${a.width}px`, height: `${a.height}px`, marginTop: `${a.top}px`, overflow: "hidden" }, { width: `${b.width}px`, height: `${b.height}px`, marginTop: `${b.top}px`, overflow: "hidden" }], { duration: 200, easing: "cubic-bezier(.3, .8, .25, 1)" });
    (t.title ? fields[0].querySelector("textarea") : title).focus();
  }
  function clear() { draft = null; store("draft", null); dlg.close(); openNew(); }
  // Saves the task. The draft is only dropped once that has worked.
  async function create() {
    const made = await call("POST", "tasks", { ...t, title: named(), status: goes() });
    draft = null;
    store("draft", null);
    store("project", t.project);
    if (!["today", "all", t.project].includes(S.filter)) S.filter = "today";
    return made.id;
  }
  const lock = (on) => { busy = on; dlg.dataset.busy = on ? "1" : ""; [title, list, bar].forEach((n) => (n.inert = on)); refresh(); };
  async function add() {
    if (!named()) {
      ask.textContent = big ? "Add a title, or fill in the goal to use that." : "Add a title first.";
      ask.hidden = false;
      title.setAttribute("aria-invalid", "true");
      return title.focus();
    }
    if (busy) return;
    lock(true);
    try {
      const id = await create();
      dlg.close();
      await load();
      draw();
      const now = task(id);
      if (!shown(now)) toast(`Task added to ${now.project}, which isn’t in today’s projects.`, "Show everything", () => setFilter("all"));
      else if (now.status === "ready") toast("Task added to Ready.", "Open task", () => openTask(id));
      else toast(`Task added to ${COLS[now.status]}.`, "Fill in the brief", () => openTask(id));
    } catch (e) { toast(e.message); }
    lock(false);
  }
  async function begun() {
    if (go.disabled || busy) return;
    lock(true);
    let id;
    try {
      id = await create();
      await call("POST", `tasks/${id}/start`, {});
      await load().catch(() => {});
      begin(task(id), dlg);
    } catch (e) {
      if (!id) toast(e.message);
      else {
        // The task is saved, so carry on from its own page.
        problems.set(id, e);
        dlg.close();
        await load().catch(() => {});
        openTask(id);
      }
    }
    lock(false);
  }
  dlg.oncancel = (e) => { if (busy) e.preventDefault(); };
  dlg.onkeydown = (e) => {
    if (e.key !== "Enter" || !(e.metaKey || e.ctrlKey) || closeMenu) return;
    e.preventDefault();
    big && count(t) === 4 && !go.disabled ? begun() : add();
  };
  dlg.onclose = () => { if (draft && !t.title && !wrote()) draft = null; };
  fill();
  $("#app").classList.remove("drawer");
  dlg.showModal();
  title.focus();
}

// ---------- what the rings mean ----------
function openLegend() {
  const item = (r, text) => el("li", {}, r, text), dlg = $("#legend");
  dlg.replaceChildren(
    el("div", { className: "dlg-h" }, el("h2", { id: "legend-t", textContent: "What the rings mean" }), el("p", { textContent: "Each arc is one part of the brief. It turns solid when that part is filled in." })),
    el("div", { className: "anatomy" }, ring("brief", { size: 84 }), el("span", { className: "l", textContent: "Done when" }), el("span", { className: "r", textContent: "Goal" }), el("span", { className: "l", textContent: "Still missing, answered" }), el("span", { className: "r", textContent: "Context" })),
    el("ul", { className: "key" }, item(glyph("info"), "Two parts filled in"), item(glyph("ready"), "Brief complete"), ["working", "needs-you", "finished", "stopped"].map((k) => item(glyph(k), STATES[k])), item(glyph("blocked"), "Blocked"), item(glyph("done"), "Done")),
    el("div", { className: "dlg-f" }, el("span"), el("button", { className: "btn line", textContent: "Close", onclick: () => dlg.close() })));
  $("#app").classList.remove("drawer");
  dlg.showModal();
}

// ---------- today's projects ----------
const setFocus = attempt(async (projects) => { await call("PUT", "focus", { projects }); await load(); });
function openPicker() {
  const dlg = $("#picker");
  const start = shortlist();
  let query = "", every = false;
  const hint = el("p", { aria: { live: "polite" } }), list = el("div", { id: "picker-list" }), tally = el("span");
  const fill = () => {
    const picked = data.focus.projects, n = picked.length, limit = data.focusLimit;
    hint.textContent = n > limit ? `${n} picked. ${limit} or fewer is easier to finish.` : `Pick up to ${limit}. The rest stay hidden until you need them.`;
    tally.textContent = `${n} of ${limit} picked`;
    const names = [...new Set([...picked, ...(query || every ? data.projects : start)])].filter(matches(query)).sort((a, b) => a.localeCompare(b));
    list.replaceChildren(...names.map((p) => {
      const open = data.tasks.filter((t) => t.project === p && t.status !== "done").length;
      return el("label", { className: "pick" }, el("input", { type: "checkbox", checked: picked.includes(p), onchange: async (e) => {
        const on = e.target.checked, rest = data.focus.projects.filter((x) => x !== p);
        await setFocus(on ? [...rest, p] : rest);
        if (S.filter === p && !on) { S.filter = "today"; draw(); }
        fill();
        list.querySelectorAll("input")[names.indexOf(p)]?.focus();
      } }), tile(p), el("span", { className: "cut", textContent: p }), el("span", { className: "end", textContent: open ? `${open} open ${open === 1 ? "task" : "tasks"}` : "No open tasks" }));
    }));
    if (!query && data.projects.some((p) => !names.includes(p))) list.append(el("button", { className: "show", textContent: `Show all ${data.projects.length} projects`, onclick: () => { every = true; fill(); list.querySelector("input")?.focus(); } }));
    if (!names.length) list.append(el("p", { className: "none-here", textContent: data.projects.length ? "No project matches. Add its folder to config.json." : "No projects yet. Add your folders to config.json." }));
  };
  fill();
  dlg.replaceChildren(el("div", { className: "dlg-h" }, el("h2", { id: "picker-t", textContent: "Today’s projects" }), hint),
    el("input", { className: "find", placeholder: "Find a project", aria: { label: "Find a project" }, oninput: (e) => { query = e.target.value.trim(); fill(); } }),
    list, el("div", { className: "dlg-f" }, tally, el("button", { className: "btn go", textContent: "Done", onclick: () => dlg.close() })));
  $("#app").classList.remove("drawer");
  dlg.showModal();
}

// ---------- command menu ----------
let hits = [], at = 0;
function openCmd() {
  if ($("#cmd").open) return;
  document.querySelectorAll("dialog[open]").forEach((d) => d.close());
  closeMenu?.();
  $("#app").classList.remove("drawer");
  $("#cmd-q").value = "";
  $("#cmd").showModal();
  fillCmd();
}
function fillCmd() {
  const q = $("#cmd-q").value.trim().toLowerCase();
  const t = S.view === "task" && task(S.open);
  const match = (...s) => q.split(/\s+/).every((w) => s.join(" ").toLowerCase().includes(w));
  const act = (label, ic, run, key) => ({ label, ic, run, key });
  const here = t ? [
    !t.thread && t.status !== "done" && !$("#start")?.disabled && act(count(t) === 4 ? "Start thread" : "Start anyway", icon("play"), () => launch(t), `${MOD}↵`),
    ...columnItems(t).filter((c) => !c.on).map((c) => act(`Move to ${c.label}`, c.icon, c.pick)),
    act("Delete task", icon("trash"), () => remove(t)),
  ].filter(Boolean) : [];
  const general = [
    act("Add task", icon("plus"), () => openNew(), "N"),
    t && act("Show the board", icon("board"), toBoard, "Esc"),
    S.filter !== "today" && act("Show today", icon("layers"), () => setFilter("today")),
    S.filter !== "all" && act("Show everything", icon("layers"), () => setFilter("all")),
    act("Choose projects", icon("sliders"), openPicker),
    act("What the rings mean", glyph("info"), openLegend),
    act(themeLabel(), icon(isDark() ? "sun" : "moon"), flipTheme),
    ...(q ? data.projects.map((p) => act(`Show only ${p}`, tile(p), () => setFilter(p))) : []),
  ].filter(Boolean);
  const tasks = [...data.tasks].sort(byRank).filter((x) => match(x.title, x.goal, x.context, x.missing, x.done, x.project, COLS[x.status], STATES[kind(x)] || "")).slice(0, q ? 20 : 5)
    .map((x) => ({ label: x.title, ic: taskIcon(x), run: () => openTask(x.id), end: [el("span", { textContent: x.project || "No project" }), tile(x.project)] }));
  const groups = [["This task", here.filter((a) => match(a.label))], ["Tasks", tasks], ["Actions", general.filter((a) => match(a.label))]].filter(([, l]) => l.length);
  hits = groups.flatMap(([, l]) => l);
  at = 0;
  let i = 0;
  $("#cmd-list").replaceChildren(...groups.flatMap(([name, l]) => [el("h3", { textContent: name }), ...l.map((h) => {
    const n = i++;
    return el("div", { className: "opt", id: `opt-${n}`, aria: { role: "option", selected: "false" }, onclick: () => run(n), onpointermove: () => { if (at !== n) { at = n; mark(); } } },
      h.ic, el("span", { className: "cut", textContent: h.label }), (h.key || h.end) && el("span", { className: "end" }, h.end || el("kbd", { textContent: h.key })));
  })]));
  if (!hits.length) $("#cmd-list").append(el("p", { className: "none-here", textContent: "Nothing matches. Try a word from the title or a project name." }));
  mark();
}
function mark(scroll) {
  document.querySelectorAll("#cmd-list .opt").forEach((o, i) => o.setAttribute("aria-selected", String(i === at)));
  $("#cmd-q").setAttribute("aria-activedescendant", hits.length ? `opt-${at}` : "");
  if (scroll) $(`#opt-${at}`)?.scrollIntoView({ block: "nearest" });
}
function run(i) { const h = hits[i]; if (!h) return; $("#cmd").close(); h.run(); }
$("#cmd-q").oninput = fillCmd;
$("#cmd-q").onkeydown = (e) => {
  const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
  if (step && hits.length) { e.preventDefault(); at = (at + step + hits.length) % hits.length; mark(true); }
  if (e.key === "Enter" && !e.isComposing) { e.preventDefault(); run(at); }
};

// ---------- keys, polling and start-up ----------
document.querySelectorAll("dialog").forEach((d) => d.addEventListener("pointerdown", (e) => {
  const r = d.getBoundingClientRect();
  if (e.target === d && !d.dataset.busy && (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)) d.close();
}));
addEventListener("keydown", (e) => {
  if (!data || $("#new").dataset.busy) return;
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") { e.preventDefault(); return $("#cmd").open ? $("#cmd").close() : openCmd(); }
  if ($("dialog[open]") || closeMenu || e.metaKey || e.ctrlKey || e.altKey) return;
  if (e.key === "Escape") {
    if ($("#app").classList.contains("drawer")) return toggleSide();
    if (S.editing) { S.editing = false; attempt(flush)(); return drawTask(); }
    if (S.view === "task") return toBoard();
  }
  if (e.key === "n" && !e.target.closest?.("input, textarea")) { e.preventDefault(); openNew(); }
});
let wide = innerWidth;
addEventListener("resize", () => { if (data && innerWidth !== wide && S.view === "board") { wide = innerWidth; drawBoard(); } });

const theme = stored("theme", "");
if (theme) document.documentElement.dataset.theme = theme;
$("#app").classList.toggle("closed", stored("closed", false));
function boot() {
  const id = decodeURIComponent(location.hash.slice(1));
  task(id) ? openTask(id) : draw();
}
addEventListener("hashchange", () => data && boot());
let offline = false;
async function poll() {
  if (!data || !document.hidden) {
    try {
      await load();
      if (offline && edits.size) await flush();
      offline = false;
    } catch (e) { if (!offline) toast(e.message); offline = true; }
  }
  setTimeout(poll, 4000);
}
addEventListener("visibilitychange", () => { if (!document.hidden) load().catch(() => {}); });
poll();
