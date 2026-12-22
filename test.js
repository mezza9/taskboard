// Runs the real server against a temporary data folder and a fake `t3`.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { request } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { buildPrompt, parse, serialize, threadState } from "./server.js";

const dir = mkdtempSync(join(tmpdir(), "task-board-"));
const log = join(dir, "calls.jsonl");
const fake = join(dir, "t3.mjs");
writeFileSync(fake, `#!${process.execPath}
import { appendFileSync, readFileSync, existsSync } from "node:fs";
const args = process.argv.slice(2), input = readFileSync(0, "utf8");
appendFileSync(${JSON.stringify(log)}, JSON.stringify({ args, input }) + "\\n");
if (args[1] === "start" && input.includes("UNKNOWN") && !readFileSync(${JSON.stringify(log)}, "utf8").includes('"add"')) {
  console.error("No T3 Code project matches 'x'."); process.exit(1);
}
if (args[1] === "start") console.log(JSON.stringify({ threadId: "th-1", link: "https://app.t3.codes/threads/e/th-1" }));
else if (args[1] === "show") console.log(JSON.stringify({ thread: { status: "completed", model: "m" }, messages: [{ role: "user", text: "the brief" }, { role: "assistant", text: "hi" }] }));
else console.log("[]");
`);
chmodSync(fake, 0o755);
// Its own settings, so the tests don't depend on this machine's projects.
const settings = join(dir, "config.json");
mkdirSync(join(dir, "projects/vault"), { recursive: true });
writeFileSync(settings, JSON.stringify({
  projectRoots: [join(dir, "projects")],
  models: [{ id: "gpt-6.2-sol", name: "Sol", provider: "codex", effortOption: "reasoningEffort", efforts: ["high"] }],
}));
const port = 40000 + Math.floor(Math.random() * 20000);
let child;
const calls = () => readFileSync(log, "utf8").trim().split("\n").map(JSON.parse);

const api = (method, path, body, headers = {}) =>
  new Promise((ok, fail) => {
    const payload = method === "GET" ? "" : JSON.stringify(body || {});
    const framing = { "content-type": "application/json", "content-length": Buffer.byteLength(payload) };
    const req = request({ port, host: "127.0.0.1", method, path: `/api/${path}`, headers: { ...framing, ...headers } }, (res) => {
      let raw = "";
      res.on("data", (c) => (raw += c)).on("end", () => ok({ status: res.statusCode, body: JSON.parse(raw) }));
    });
    req.on("error", fail);
    req.end(payload);
  });

before(async () => {
  child = spawn(process.execPath, ["server.js"], {
    cwd: import.meta.dirname, env: { ...process.env, PORT: port, TASK_BOARD_DATA: dir, TASK_BOARD_CONFIG: settings, T3_BIN: fake }, stdio: ["ignore", "pipe", "inherit"],
  });
  await new Promise((ok) => child.stdout.once("data", ok));
});
after(() => child.kill());

test("task files survive a round trip, including headings inside notes", () => {
  const task = { id: "a", title: 'Say "hi": now', project: "vault", status: "ready", model: "", effort: "", goal: "g", context: "# My heading\n\n## Goal\ntext\n---\nend", missing: "", done: "d" };
  assert.deepEqual(parse("a", serialize(task)), task);
});

test("hand-written files still load", () => {
  const t = parse("x", "---\ntitle: Plain title\nstatus: nonsense\n---\nJust some notes");
  assert.equal(t.title, "Plain title");
  assert.equal(t.status, "idea");
  assert.equal(t.context, "Just some notes");
});

test("thread states and prompt", () => {
  assert.equal(threadState({ status: "running", waitingForInput: true }), "needs-you");
  assert.equal(threadState({ status: "running" }), "working");
  assert.equal(threadState({ status: "failed" }), "stopped");
  assert.equal(threadState({ status: "completed", pendingRequestCount: 0 }), "finished");
  assert.equal(buildPrompt({ title: "T", goal: "G", done: "D" }), "T\n\nGoal:\nG\n\nDone when:\nD");
});

test("start passes project, model and effort, once", async () => {
  const { body: t } = await api("POST", "tasks", { title: "--sneaky title", project: "vault" });
  await api("PATCH", `tasks/${t.id}`, { goal: "Do it", model: "gpt-6.2-sol", effort: "high" });
  const [a, b] = await Promise.all([api("POST", `tasks/${t.id}/start`), api("POST", `tasks/${t.id}/start`)]);
  assert.deepEqual([a.status, b.status].sort(), [200, 409]);
  assert.equal((await api("POST", `tasks/${t.id}/start`)).status, 409);
  const starts = calls().filter((c) => c.args[1] === "start");
  assert.equal(starts.length, 1);
  assert.deepEqual(starts[0].args.slice(0, -2), ["thread", "start", "--json", "--title=--sneaky title", "--provider", "codex", "--model", "gpt-6.2-sol", "--option", "reasoningEffort=high"]);
  assert.match(starts[0].input, /Goal:\nDo it/);
  const shown = (await api("GET", `tasks/${t.id}/thread`)).body;
  assert.deepEqual(shown.messages, [{ role: "assistant", text: "hi" }]);
  assert.equal(shown.state, "finished");
  const onBoard = (await api("GET", "state")).body.tasks.find((x) => x.id === t.id);
  assert.equal(onBoard.say, "hi");
  assert.ok(Date.parse(onBoard.started));
  assert.equal((await api("POST", `tasks/${t.id}/reply`, { text: "more" })).status, 200);
  assert.deepEqual(calls().findLast((c) => c.args[1] === "send"), { args: ["thread", "send", "th-1", "-"], input: "more" });
});

test("a project missing from T3 is only added when asked", async () => {
  const { body: t } = await api("POST", "tasks", { title: "UNKNOWN", project: "vault" });
  const first = await api("POST", `tasks/${t.id}/start`);
  assert.equal(first.body.code, "not-in-t3");
  assert.ok(!calls().some((c) => c.args[1] === "add"));
  assert.equal((await api("POST", `tasks/${t.id}/start`, { addProject: true })).status, 200);
});

test("a new task can carry its whole brief", async () => {
  const { body: t } = await api("POST", "tasks", { title: "Full", status: "ready", project: "vault", goal: "g", context: "c", done: "d", thread: "nope" });
  assert.deepEqual([t.status, t.goal, t.context, t.done, t.thread], ["ready", "g", "c", "d", undefined]);
  assert.equal((await api("POST", "tasks", { title: "Bare" })).body.status, "idea");
});

test("the finish time follows the Done column", async () => {
  const { body: t } = await api("POST", "tasks", { title: "Finish me" });
  const done = (await api("PATCH", `tasks/${t.id}`, { status: "done" })).body;
  assert.ok(Date.parse(done.finished));
  assert.equal((await api("PATCH", `tasks/${t.id}`, { goal: "later edit" })).body.finished, done.finished);
  assert.equal((await api("PATCH", `tasks/${t.id}`, { status: "ready" })).body.finished, "");
});

test("delete can be undone", async () => {
  const { body: t } = await api("POST", "tasks", { title: "Bin me" });
  await api("DELETE", `tasks/${t.id}`);
  assert.equal((await api("PATCH", `tasks/${t.id}`, { goal: "x" })).status, 404);
  assert.equal((await api("POST", `tasks/${t.id}/restore`)).body.title, "Bin me");
});

test("other sites and bad ids are refused", async () => {
  assert.equal((await api("GET", "state", null, { host: "evil.example" })).status, 403);
  assert.equal((await api("POST", "tasks", { title: "x" }, { origin: "https://evil.example" })).status, 403);
  assert.equal((await api("POST", "tasks", { title: "x" }, { "content-type": "text/plain" })).status, 415);
  assert.equal((await api("PATCH", "tasks/..%2Fconfig", { goal: "x" })).status, 400);
});
