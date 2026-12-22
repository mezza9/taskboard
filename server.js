#!/usr/bin/env node
// Task board: a local page over a folder of Markdown task files. Starts and follows T3 Code
// threads through the `t3` CLI. No dependencies.
import { createServer } from "node:http";
import { execFile, spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { copyFile, mkdir, readFile, readdir, rename, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { basename, delimiter, dirname, extname, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL(".", import.meta.url));
const DATA = resolve(process.env.TASK_BOARD_DATA || join(ROOT, "data"));
const TASKS = join(DATA, "tasks");
const TRASH = join(DATA, "trash");
const FOCUS = join(DATA, "focus.json");
const CONFIG = resolve(process.env.TASK_BOARD_CONFIG || join(ROOT, "config.json"));
const PORT = Number(process.env.PORT || 4747);

const STATUSES = ["idea", "info", "ready", "running", "blocked", "done"];
const SECTIONS = { goal: "Goal", context: "Context", missing: "Still missing", done: "Done when" };
const META = ["title", "project", "status", "model", "effort", "thread", "link", "created", "updated", "started", "finished"];
const EDITABLE = ["title", "project", "status", "model", "effort", ...Object.keys(SECTIONS)];

class HttpError extends Error {
  constructor(status, message, code) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

// ---------- task files ----------

export function serialize(task) {
  const head = META.filter((k) => task[k]).map((k) => `${k}: ${JSON.stringify(task[k])}`);
  const body = Object.entries(SECTIONS).map(
    ([k, label]) => `# ${label} <!-- ${k} -->\n\n${(task[k] || "").trim()}\n`,
  );
  return `---\n${head.join("\n")}\n---\n\n${body.join("\n")}`;
}

export function parse(id, raw) {
  const task = { id, title: id, project: "", status: "idea", model: "", effort: "" };
  for (const k of Object.keys(SECTIONS)) task[k] = "";
  const text = raw.replace(/\r\n/g, "\n");
  const front = /^---\n([\s\S]*?)\n---\n?/.exec(text);
  for (const line of front ? front[1].split("\n") : []) {
    const m = /^(\w+):\s*(.*)$/.exec(line);
    if (!m || !META.includes(m[1])) continue;
    let value = m[2].trim();
    // Hand-written files may leave values unquoted.
    try {
      value = JSON.parse(value);
    } catch {}
    task[m[1]] = value == null ? "" : String(value);
  }
  // Only marked headings split the body, so notes can contain their own headings.
  const parts = (front ? text.slice(front[0].length) : text).split(/^# .*<!-- (goal|context|missing|done) -->[ \t]*$/m);
  for (let i = 1; i < parts.length; i += 2) task[parts[i]] = parts[i + 1].trim();
  if (parts.length === 1) task.context = parts[0].trim();
  if (!STATUSES.includes(task.status)) task.status = "idea";
  return task;
}

const fileFor = (id, dir = TASKS) => {
  if (!/^[a-z0-9][a-z0-9-]*$/i.test(id)) throw new HttpError(400, "That task id isn't valid.");
  return join(dir, `${id}.md`);
};

async function readTask(id) {
  try {
    return parse(id, await readFile(fileFor(id), "utf8"));
  } catch (e) {
    if (e.code === "ENOENT") throw new HttpError(404, "That task no longer exists.");
    throw e;
  }
}

async function writeAtomic(path, text) {
  const tmp = `${path}.${process.pid}.${Math.random().toString(36).slice(2)}.tmp`;
  await writeFile(tmp, text);
  await rename(tmp, path);
}

// Changes to one task run in order, so an autosave can't undo a thread id written by Start.
const locks = new Map();
function withLock(id, fn) {
  const next = (locks.get(id) || Promise.resolve()).then(fn, fn);
  const settled = next.catch(() => {});
  locks.set(id, settled);
  settled.then(() => locks.get(id) === settled && locks.delete(id));
  return next;
}

const update = (id, changes) =>
  withLock(id, async () => {
    const before = await readTask(id);
    const now = new Date().toISOString();
    const task = { ...before, ...changes, updated: now };
    if (task.status !== before.status) task.finished = task.status === "done" ? now : "";
    await writeAtomic(fileFor(id), serialize(task));
    return task;
  });

async function listTasks() {
  const files = (await readdir(TASKS)).filter((f) => /^[a-z0-9][a-z0-9-]*\.md$/i.test(f));
  const tasks = await Promise.all(files.map((f) => readTask(f.slice(0, -3)).catch(() => null)));
  return tasks.filter(Boolean).sort((a, b) => (b.created || "").localeCompare(a.created || ""));
}

// ---------- config and projects ----------

const expand = (p) => resolve(p.replace(/^~(?=[\\/]|$)/, homedir()));
const readJson = async (path, fallback) => {
  try {
    return JSON.parse(await readFile(path, "utf8"));
  } catch (e) {
    if (e.code === "ENOENT") return fallback;
    throw new HttpError(500, `${basename(path)} isn't valid JSON: ${e.message}`);
  }
};
const config = () => readJson(CONFIG, {});

async function listProjects(cfg) {
  const paths = new Set((cfg.projects || []).map(expand));
  for (const root of (cfg.projectRoots || []).map(expand)) {
    const entries = await readdir(root, { withFileTypes: true }).catch(() => []);
    for (const e of entries) if (e.isDirectory() && !e.name.startsWith(".")) paths.add(join(root, e.name));
  }
  const seen = new Map();
  for (const path of paths) {
    if (!existsSync(path)) continue;
    // Tasks refer to projects by name, so a repeated folder name gets its parent added.
    let name = basename(path);
    if (seen.has(name)) name = `${basename(resolve(path, ".."))}/${name}`;
    seen.set(name, { name, path });
  }
  return [...seen.values()].sort((a, b) => a.name.localeCompare(b.name));
}

const projectPath = async (name) => {
  const project = (await listProjects(await config())).find((p) => p.name === name);
  if (!project) throw new HttpError(400, "Choose a project for this task first.");
  return project.path;
};

// ---------- T3 Code ----------

// Windows gets a `t3.cmd`. Node only runs those through a shell, which would reinterpret task text
// in the arguments, so this reads which program the launcher starts and that is run directly.
// Knows the launcher T3 Code writes, and the ones npm and pnpm write.
export function readLauncher(path, text) {
  const literal = (s) => s.replaceAll("%%", "%");
  const env = {};
  for (const [, unlessSet, key, value] of text.matchAll(/^(if not defined \w+ )?set "(T3CODE_\w+|ELECTRON_RUN_AS_NODE)=([^"\r\n]*)"/gim))
    if (!unlessSet || !process.env[key]) env[key] = literal(value);
  const direct = /^@?"((?!%\w)[^"\r\n]+)"(?:[ \t]+"([^"\r\n]+)")?[ \t]+%\*/m.exec(text);
  if (direct) return { file: literal(direct[1]), args: direct[2] ? [literal(direct[2])] : [], env };
  const script = /"%(?:dp0%|~dp0)\\?([^"\r\n]+\.[cm]?js)"[ \t]+%\*/i.exec(text);
  if (script) return { file: process.execPath, args: [join(dirname(path), script[1].replaceAll("\\", sep))], env };
  throw new HttpError(502, `Couldn't tell what ${path} runs. Set T3_BIN to the t3 program it starts.`);
}

// Looked up on every call, because a T3 Code update can move the program.
async function findT3() {
  const set = process.env.T3_BIN;
  let path = set;
  if (process.platform === "win32") {
    const folders = [...(process.env.PATH || "").split(delimiter).filter(Boolean), join(homedir(), ".t3", "bin")];
    const names = set ? (extname(set) ? [set] : [`${set}.exe`, `${set}.cmd`]) : ["t3.exe", "t3.cmd"];
    path = [...(set ? names : []), ...folders.flatMap((f) => names.map((n) => join(f, n)))].find((p) => existsSync(p)) || set || "t3";
  } else if (!set) {
    const local = join(homedir(), ".local/bin/t3");
    path = existsSync(local) ? local : "t3";
  }
  if (/\.(cmd|bat)$/i.test(path)) return readLauncher(path, await readFile(path, "utf8"));
  if (/\.[cm]?js$/i.test(path)) return { file: process.execPath, args: [path] };
  return { file: path, args: [] };
}

async function t3(args, input) {
  const run = await findT3().catch((e) => {
    throw e.code === "ENOENT" ? new HttpError(502, "The t3 command wasn't found on this machine.") : e;
  });
  const options = { cwd: homedir(), env: { ...process.env, ...run.env }, timeout: 60_000, maxBuffer: 64 << 20, windowsHide: true };
  return new Promise((ok, fail) => {
    const child = execFile(run.file, [...run.args, ...args], options, (err, out, errOut) => {
      if (!err) return ok(out);
      if (err.code === "ENOENT") return fail(new HttpError(502, "The t3 command wasn't found on this machine."));
      const text = (errOut || out || err.message).trim();
      fail(new HttpError(502, text.slice(0, 600), /No T3 Code project matches/.test(text) ? "not-in-t3" : undefined));
    });
    child.stdin.on("error", () => {});
    child.stdin.end(input ?? "");
  });
}

const THREAD_ID = /^[\w:-]+$/;
const live = new Map(); // task id -> { state, say, at }
let refreshing = null;
let refreshedAt = 0;

export function threadState(t) {
  if (t.waitingForInput || t.pendingRequestCount > 0 || t.status === "waiting") return "needs-you";
  if (["failed", "interrupted", "cancelled"].includes(t.status)) return "stopped";
  if (["completed", "idle", "rolled_back"].includes(t.status)) return "finished";
  return "working";
}

const readThread = async (id, messages) => JSON.parse(await t3(["thread", "show", id, "--messages", String(messages), "--json"]));
const listThreads = async (path) => JSON.parse(await t3(["thread", "list", "--project", path, "--json"]));
const lastWords = (messages) => messages.findLast((m) => m.role === "assistant" && m.text)?.text.slice(0, 400) || "";

// The list has no messages, so a thread is only read again when it has changed.
async function refreshOne(task, found) {
  const old = live.get(task.id);
  const state = threadState(found);
  if (old?.at && old.at === found.updatedAt) return live.set(task.id, { ...old, state });
  const { messages = [] } = await readThread(task.thread, 10);
  live.set(task.id, { state, say: lastWords(messages) || old?.say || "", at: found.updatedAt });
}

async function refreshThreads() {
  const running = (await listTasks()).filter((t) => t.status === "running" && THREAD_ID.test(t.thread || ""));
  await Promise.all(
    [...new Set(running.map((t) => t.project))].map(async (name) => {
      const mine = running.filter((t) => t.project === name);
      const lost = (task) => live.set(task.id, { ...live.get(task.id), state: "unreadable", at: "" });
      try {
        // No such project here or in T3 is fine: the thread may belong to another one.
        const threads = await projectPath(name).then(listThreads).catch((e) => {
          if (e.status === 400 || e.code === "not-in-t3") return [];
          throw e;
        });
        for (const task of mine) {
          // A task moved to another project after it started is missing from that project's list.
          const found = threads.find((x) => x.threadId === task.thread);
          await (found ? refreshOne(task, found) : readThread(task.thread, 1).then((x) => refreshOne(task, x.thread))).catch(() => lost(task));
        }
      } catch {
        mine.forEach(lost);
      }
    }),
  );
}

// Polled by open pages; never blocks them, and never overlaps itself.
function refreshSoon() {
  if (refreshing || Date.now() - refreshedAt < 5000) return;
  refreshing = refreshThreads()
    .catch((e) => console.error("Could not refresh threads:", e.message))
    .finally(() => {
      refreshing = null;
      refreshedAt = Date.now();
    });
}

// ---------- most used projects ----------

const USUAL = 6;
const HALF_LIFE = 14; // days until a thread or task counts half as much
let threadDates = new Map(); // project name -> when each of its T3 threads was last active
let countedAt = 0;
let counting = false;

async function countThreads() {
  const queue = await listProjects(await config());
  const found = [];
  const worker = async () => {
    for (let p; (p = queue.shift()); ) {
      const threads = await listThreads(p.path).catch(() => []);
      if (threads.length) found.push({ name: p.name, id: threads[0].projectId, dates: threads.map((t) => t.updatedAt) });
    }
  };
  await Promise.all([worker(), worker(), worker()]);
  // Folders inside one T3 project all list the same threads, which doesn't show which folder is used.
  const alone = found.filter((f) => found.filter((x) => x.id === f.id).length === 1);
  if (found.length) threadDates = new Map(alone.map((f) => [f.name, f.dates]));
  return found.length > 0;
}

// Every ten minutes while a page is open, or after one minute if T3 had nothing to say.
function countSoon() {
  if (counting || Date.now() < countedAt) return;
  counting = true;
  countThreads()
    .catch(() => false)
    .then((ok) => {
      counting = false;
      countedAt = Date.now() + (ok ? 600_000 : 60_000);
    });
}

export function mostUsed(names, tasks, dates, now = Date.now()) {
  const score = new Map(names.map((n) => [n, 0]));
  const add = (name, iso) => {
    const days = Math.max(0, now - Date.parse(iso)) / 864e5;
    if (score.has(name) && !isNaN(days)) score.set(name, score.get(name) + 0.5 ** (days / HALF_LIFE));
  };
  for (const [name, list] of dates) for (const iso of list) add(name, iso);
  for (const t of tasks) add(t.project, t.updated || t.created);
  return names.filter((n) => score.get(n) > 0).sort((a, b) => score.get(b) - score.get(a)).slice(0, USUAL);
}

// ---------- new releases ----------

const REPO = "mezza9/taskboard";
const RELEASES = process.env.TASK_BOARD_RELEASES || `https://api.github.com/repos/${REPO}/releases/latest`;
const { version: VERSION } = JSON.parse(await readFile(join(ROOT, "package.json"), "utf8"));
let release = null; // { version, url } when it is newer than this copy
let checkAt = 0;

export function isNewer(a, b) {
  const [x, y] = [a, b].map((v) => /^v?(\d+)\.(\d+)\.(\d+)$/.exec(v)?.slice(1).map(Number));
  if (!x || !y) return false;
  const i = x.findIndex((n, k) => n !== y[k]);
  return i >= 0 && x[i] > y[i];
}

// Once a day while a page is open. Sends nothing about this machine or its tasks.
function checkSoon() {
  if (Date.now() < checkAt) return;
  checkAt = Date.now() + 864e5;
  fetch(RELEASES, { headers: { accept: "application/vnd.github+json", "user-agent": "taskboard" }, signal: AbortSignal.timeout(10_000) })
    .then(async (res) => {
      if (res.status === 404) return; // nothing released yet
      if (!res.ok) throw new Error(`GitHub answered ${res.status}`);
      const { tag_name: tag } = await res.json();
      release = isNewer(tag, VERSION) ? { version: tag.replace(/^v/, ""), url: `https://github.com/${REPO}/releases/tag/${tag}` } : null;
    })
    .catch(() => (checkAt = Date.now() + 36e5)); // offline, so try again in an hour
}

// ---------- starting and reading threads ----------

export function buildPrompt(task) {
  const out = [task.title];
  if (task.goal) out.push(`Goal:\n${task.goal}`);
  if (task.context) out.push(`Context:\n${task.context}`);
  if (task.missing) out.push(`Still unknown (ask me if it blocks you):\n${task.missing}`);
  if (task.done) out.push(`Done when:\n${task.done}`);
  return out.join("\n\n");
}

const starting = new Set();
async function start(id, { addProject = false } = {}) {
  if (starting.has(id)) throw new HttpError(409, "This task is already starting.");
  starting.add(id);
  try {
    const task = await readTask(id);
    if (task.thread) throw new HttpError(409, "This task already has a thread.");
    const path = await projectPath(task.project);
    const args = ["thread", "start", "--json", `--title=${task.title}`];
    if (task.model) {
      const model = ((await config()).models || []).find((m) => m.id === task.model);
      if (!model) throw new HttpError(400, `${task.model} isn't in config.json.`);
      args.push("--provider", model.provider, "--model", model.id);
      if (task.effort) args.push("--option", `${model.effortOption}=${task.effort}`);
    }
    if (addProject) await t3(["project", "add", path]);
    const out = JSON.parse(await t3([...args, path, "-"], buildPrompt(task)));
    const thread = out.threadId || out.thread?.threadId;
    if (!thread) throw new HttpError(502, "T3 Code didn't return a thread id. Check T3 before starting again.");
    live.set(id, { state: "working" });
    return await update(id, { status: "running", thread, link: out.link || out.thread?.link || "", started: new Date().toISOString() });
  } finally {
    starting.delete(id);
  }
}

const MESSAGES = 60;
async function showThread(id) {
  const task = await readTask(id);
  if (!THREAD_ID.test(task.thread || "")) throw new HttpError(400, "This task has no thread yet.");
  const { thread, messages = [] } = await readThread(task.thread, MESSAGES);
  const state = threadState(thread);
  live.set(id, { state, say: lastWords(messages), at: thread.updatedAt });
  if (thread.link && thread.link !== task.link) await update(id, { link: thread.link });
  // The first message is the brief, which the page shows from the task file.
  const more = messages.length >= MESSAGES;
  const log = (more ? messages : messages.slice(messages[0]?.role === "user" ? 1 : 0)).filter((m) => m.text);
  return { state, link: thread.link, more, messages: log.map(({ role, text }) => ({ role, text })) };
}

// ---------- http ----------

const today = () => new Date().toLocaleDateString("en-CA");
const text = (v, max = 200_000) => {
  if (typeof v !== "string") throw new HttpError(400, "Expected text.");
  if (v.length > max) throw new HttpError(413, "That's too long to save.");
  return v;
};

async function state() {
  refreshSoon();
  countSoon();
  const cfg = await config();
  const updates = cfg.checkForUpdates !== false;
  if (updates) checkSoon();
  const [tasks, projects, focus] = await Promise.all([listTasks(), listProjects(cfg), readJson(FOCUS, { date: "", projects: [] })]);
  return {
    tasks: tasks.map((t) => ({ ...t, state: t.thread ? live.get(t.id)?.state || "unknown" : "", say: live.get(t.id)?.say || "" })),
    projects: projects.map((p) => p.name),
    usual: mostUsed(projects.map((p) => p.name), tasks, threadDates),
    models: (cfg.models || []).map(({ id, name, efforts }) => ({ id, name, efforts })),
    focus,
    focusLimit: cfg.focusLimit || 5,
    today: today(),
    release: updates ? release : null,
  };
}

function pick(body) {
  const changes = {};
  for (const k of EDITABLE) if (k in body) changes[k] = text(body[k]);
  if ("title" in changes) {
    changes.title = changes.title.replace(/\s+/g, " ").trim().slice(0, 200);
    if (!changes.title) throw new HttpError(400, "Give the task a title.");
  }
  if ("status" in changes && !STATUSES.includes(changes.status)) throw new HttpError(400, "Unknown column.");
  return changes;
}

async function api(method, path, body) {
  const [, kind, id, action] = path.split("/").slice(1);
  if (method === "GET" && kind === "state") return state();
  if (method === "PUT" && kind === "focus") {
    if (!Array.isArray(body.projects)) throw new HttpError(400, "Expected a list of projects.");
    const focus = { date: today(), projects: [...new Set(body.projects.map((p) => text(p, 300)))] };
    await writeAtomic(FOCUS, JSON.stringify(focus, null, 2));
    return focus;
  }
  if (kind !== "tasks") throw new HttpError(404, "Not found.");
  if (method === "POST" && !id) {
    const task = { project: "", status: "idea", ...pick({ title: "", ...body }), created: new Date().toISOString() };
    const slug = task.title.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 50).replace(/-$/, "");
    const newId = `${slug || "task"}-${Math.random().toString(36).slice(2, 7)}`;
    await writeFile(fileFor(newId), serialize(task), { flag: "wx" });
    return readTask(newId);
  }
  if (!id) throw new HttpError(404, "Not found.");
  if (method === "PATCH" && !action) return update(id, pick(body));
  if (method === "DELETE" && !action)
    return withLock(id, async () => {
      await readTask(id);
      await rename(fileFor(id), fileFor(id, TRASH));
      return { ok: true };
    });
  if (method === "POST" && action === "restore") {
    if (existsSync(fileFor(id))) throw new HttpError(409, "That task is already on the board.");
    if (!existsSync(fileFor(id, TRASH))) throw new HttpError(404, "That task isn't in the trash.");
    await rename(fileFor(id, TRASH), fileFor(id));
    return readTask(id);
  }
  if (method === "POST" && action === "start") return start(id, { addProject: body.addProject === true });
  if (method === "GET" && action === "thread") return showThread(id);
  if (method === "POST" && action === "reply") {
    const task = await readTask(id);
    if (!THREAD_ID.test(task.thread || "")) throw new HttpError(400, "This task has no thread yet.");
    const message = text(body.text).trim();
    if (!message) throw new HttpError(400, "Write a reply first.");
    await t3(["thread", "send", task.thread, "-"], message);
    live.set(id, { ...live.get(id), state: "working", at: "" });
    return update(id, { status: "running" });
  }
  throw new HttpError(404, "Not found.");
}

async function readBody(req) {
  let raw = "";
  req.setEncoding("utf8");
  for await (const chunk of req) {
    raw += chunk;
    if (raw.length > 2_000_000) throw new HttpError(413, "That's too long to save.");
  }
  try {
    const body = JSON.parse(raw || "{}");
    if (body && typeof body === "object" && !Array.isArray(body)) return body;
  } catch {}
  throw new HttpError(400, "Expected a JSON object.");
}

// This server can start agents, so other websites must not be able to reach it. The Host check
// stops DNS rebinding; the Origin and JSON checks stop cross-site requests.
function guard(req) {
  const hosts = [`localhost:${PORT}`, `127.0.0.1:${PORT}`];
  if (!hosts.includes(req.headers.host)) throw new HttpError(403, "Forbidden.");
  const { origin } = req.headers;
  if (origin && !hosts.some((h) => origin === `http://${h}`)) throw new HttpError(403, "Forbidden.");
  if (req.method !== "GET" && !/^application\/json\b/.test(req.headers["content-type"] || ""))
    throw new HttpError(415, "Expected JSON.");
}

const FILES = {
  "/": ["index.html", "text/html; charset=utf-8"],
  "/app.js": ["app.js", "text/javascript; charset=utf-8"],
  "/style.css": ["style.css", "text/css; charset=utf-8"],
  "/dm-sans.woff2": ["dm-sans.woff2", "font/woff2"],
};

const server = createServer(async (req, res) => {
  const send = (status, type, body) => {
    res.writeHead(status, {
      "content-type": type,
      "cache-control": "no-store",
      "x-content-type-options": "nosniff",
      "content-security-policy":
        "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'none'",
    });
    res.end(body);
  };
  try {
    guard(req);
    const { pathname } = new URL(req.url, "http://localhost");
    if (pathname.startsWith("/api/")) {
      const body = req.method === "GET" ? {} : await readBody(req);
      return send(200, "application/json", JSON.stringify(await api(req.method, pathname, body)));
    }
    if (!Object.hasOwn(FILES, pathname)) throw new HttpError(404, "Not found.");
    const [file, type] = FILES[pathname];
    send(200, type, await readFile(join(ROOT, "public", file)));
  } catch (e) {
    if (!e.status) console.error(e);
    send(e.status || 500, "application/json", JSON.stringify({ error: e.message, code: e.code }));
  }
});

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await mkdir(TASKS, { recursive: true });
  await mkdir(TRASH, { recursive: true });
  const url = `http://localhost:${PORT}`;
  // A first run starts from the example settings.
  if (!existsSync(CONFIG)) await copyFile(join(ROOT, "config.example.json"), CONFIG);
  const open = () => {
    if (!process.argv.includes("--open")) return;
    const [cmd, ...args] = { darwin: ["open"], win32: ["cmd", "/c", "start"] }[process.platform] || ["xdg-open"];
    spawn(cmd, [...args, url], { stdio: "ignore" }).on("error", () => console.log(`Open ${url} in your browser.`));
  };
  server.on("error", (e) => {
    if (e.code !== "EADDRINUSE") throw e;
    console.log(`Port ${PORT} is already in use. If that's the task board, it's at ${url}`);
    open();
  });
  server.listen(PORT, "127.0.0.1", () => {
    console.log(`Task board: ${url}\nTasks: ${TASKS}`);
    open();
  });
}
