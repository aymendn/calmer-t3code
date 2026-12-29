// @ts-nocheck
import * as DateTime from "effect/DateTime";
import { expect, it, vi } from "vite-plus/test";
import { commands, page, userEvent } from "vite-plus/test/browser";
import "~/index.css";
import "~/calmer/calmer.css";
import "~/calmer/calmerMotion";
import * as primaryAuth from "~/environments/primary/auth";
import { setAppearanceMode, setTheme } from "~/hooks/useTheme";
import { ENVIRONMENT_ID, installFakeEnvironment, pushThreadEvent, replaceThreads, dispatchedCommands, threadWithHistory } from "../../test/fakeEnvironmentCalmer";
import { openApp } from "../../test/openApp";
vi.mock("~/environments/primary/auth", { spy: true });
vi.mock("../../../../packages/client-runtime/src/connection/driver.ts", async (importOriginal) => {
  const [actual, { fakeDriver }, Layer] = await Promise.all([importOriginal(), import("../../test/fakeEnvironmentCalmer"), import("effect/Layer")]);
  return { ...actual, layer: Layer.succeed(actual.ConnectionDriver, fakeDriver) };
});
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const ago = (s) => DateTime.makeUnsafe(Date.now() - s * 1000);
const make = (name, title, patch = {}) => ({ ...threadWithHistory(name, 2), title, ...patch });
const last = (t) => t.runs[t.runs.length - 1];
const withRun = (t, patch) => ({ ...t, runs: [...t.runs.slice(0, -1), { ...last(t), ...patch }] });
const running = (t) => ({
  ...withRun(t, { status: "running", completedAt: null, startedAt: ago(74), requestedAt: ago(74) }),
  shell: { status: "running", activeRunId: last(t).id, ...t.shell },
});
const itemOf = (t, id, ordinal, extra) => ({ ...t.items[0], id, messageId: undefined, ordinal, runId: last(t).id, ...extra });
const request = (id, kind) => ({ id, nodeId: id, providerTurnId: null, nativeRequestRef: null, kind, status: "pending", responseCapability: { type: "live", providerSessionId: "s", supportsFeedback: true }, createdAt: ago(5), resolvedAt: null });
const limit = (name, title, seconds, extra = {}) => {
  const resetAt = new Date(Date.now() + seconds * 1000).toISOString();
  const t = make(name, title);
  return { ...withRun(t, { status: "failed" }),
    items: [...t.items, itemOf(t, `${name}-err`, 9, { type: "error", status: "failed", failure: { class: "usage_limit", message: "Usage limit reached", code: null, retryable: true, resetAt } })],
    shell: { status: "failed", lastErrorClass: "usage_limit", lastError: "Usage limit reached", usageLimitResetAt: resetAt, ...extra } };
};
const approval = () => {
  const t = running(make("approval", "Needs approval"));
  return { ...t, runtimeRequests: [request("ap", "command")], shell: { ...t.shell, status: "waiting", pendingRuntimeRequest: null },
    items: [...t.items, itemOf(t, "ap-item", 9, { type: "approval_request", requestId: "ap", requestKind: "command", prompt: "rm -rf node_modules && pnpm install --frozen-lockfile", reason: "Reinstall dependencies" })] };
};
const question = () => {
  const t = running(make("question", "Asks a question"));
  return { ...t, runtimeRequests: [request("q", "user_input")],
    items: [...t.items, itemOf(t, "q-item", 9, { type: "user_input_request", requestId: "q", questions: [
      { id: "a", header: "Approach", question: "How should the migration run?", multiSelect: false, options: [{ label: "Incremental", description: "One module at a time" }, { label: "All at once", description: "A single large change" }] },
      { id: "b", header: "Tests", question: "Which tests first?", multiSelect: false, options: [{ label: "Unit", description: "Fast" }] }] })] };
};
const queued = () => {
  const t = running(make("queued", "Has a queue"));
  const q = (n) => ({ ...last(t), id: `queued-${n}`, ordinal: 10 + n, userMessageId: `queued-user-${n}`, status: "queued", queuePosition: n, startedAt: null, completedAt: null });
  return { ...t, runs: [...t.runs, q(1), q(2)] };
};
const failed = () => {
  const t = make("failed", "Provider failed");
  return { ...withRun(t, { status: "failed" }), shell: { status: "failed", lastErrorClass: "provider_error", lastError: "The provider closed the connection." },
    items: [...t.items, itemOf(t, "err", 9, { type: "error", status: "failed", failure: { class: "provider_error", message: "The provider closed the connection.", code: null, retryable: true } })] };
};
const tools = () => {
  const t = running(make("tools", "Running tools"));
  const cmd = (n, status) => itemOf(t, `cmd-${n}`, 10 + n, { type: "command_execution", input: `pnpm test --filter pkg-${n}`, output: "ok", status, completedAt: status === "completed" ? ago(1) : null, ...(status === "completed" ? { exitCode: 0 } : {}) });
  return { ...t, items: [...t.items, itemOf(t, "todo", 9, { type: "todo_list", planId: "p", steps: [{ id: "1", text: "Read the code", status: "completed" }, { id: "2", text: "Write the fix", status: "running" }] }),
    itemOf(t, "edit", 10, { type: "file_change", fileName: "src/app.ts", additions: 12, deletions: 3 }), cmd(1, "completed"), cmd(2, "completed"), cmd(3, "running")] };
};
const cases = () => [
  make("idle", "Finished"),
  running(make("working", "Working")),
  limit("limit-past", "Limit already reset", -86400),
  limit("limit-soon", "Limit resets later", 7200),
  { ...limit("limit-stacked", "Limit plus notice", 7200), providerSessions: [{ id: "s", driver: "codex", providerInstanceId: "codex", status: "ready", cwd: "/w", model: null, capabilities: { sessions: {}, threads: {}, turns: {} }, extensionStatuses: [{ key: "k", text: "Indexing workspace" }], createdAt: ago(9), updatedAt: ago(9), lastError: null }] },
  approval(), question(), queued(), failed(), tools(),
  withRun(make("stopped", "Interrupted"), { status: "interrupted" }),
  { ...make("empty", "Empty thread"), runs: [], items: [] },
];

it("draws every state", async () => {
  localStorage.clear();
  const all = cases();
  await using _fake = installFakeEnvironment(all, { acceptCommands: true });
  await using _auth = vi.spyOn(primaryAuth, "resolveInitialServerAuthGateState").mockResolvedValue({ status: "authenticated" });
  await page.viewport(1180, 760);
  await using app = await openApp(`/${ENVIRONMENT_ID}/${all[0].id}`);
  setTheme("calmer"); setAppearanceMode("dark");
  await wait(900);
  const problems = [];
  const check = (name) => {
    const host = document.querySelector('[data-slot="composer-host"]');
    if (!host) return problems.push(`${name}: no composer`);
    const main = host.querySelector("[data-chat-composer-main-surface]");
    const attached = [...host.querySelectorAll('[data-composer-banner-surface="attached"]')].filter((e) => e.offsetHeight);
    const clear = getComputedStyle(host).backgroundColor === "rgba(0, 0, 0, 0)";
    if ((attached.length > 0) !== clear) problems.push(`${name}: host painted=${!clear} with ${attached.length} attached`);
    if (attached.length && getComputedStyle(main).backgroundColor === "rgba(0, 0, 0, 0)") problems.push(`${name}: main surface unpainted`);
    if (/limit|question/.test(name) && !attached.length) problems.push(`${name}: nothing attached`);
    for (const f of document.querySelectorAll(".cal-dock-frame")) if (f.offsetWidth < f.firstElementChild.offsetWidth) problems.push(`${name}: pill clipped`);
    const col = document.querySelector("[data-chat-column]").getBoundingClientRect();
    for (const e of [host, ...attached, ...document.querySelectorAll(".cal-dock-frame")]) {
      const r = e.getBoundingClientRect();
      if (r.left < col.left || r.right > col.right + 0.5 || r.bottom > col.bottom) problems.push(`${name}: ${e.dataset.slot ?? e.className} leaves the card`);
    }
  };
  for (const width of [1180, 760]) {
    await page.viewport(width, 760);
    for (const t of all) {
      await app.router.navigate({ to: `/${ENVIRONMENT_ID}/${t.id}` });
      await wait(700);
      check(`${t.id}@${width}`);
      await page.screenshot({ path: `gallery/${width}-${t.id}.png` });
    }
  }
  await page.viewport(1180, 760);
  setAppearanceMode("light");
  for (const id of ["limit-past", "limit-stacked", "question", "approval", "queued"]) {
    await app.router.navigate({ to: `/${ENVIRONMENT_ID}/${id}` });
    await wait(700);
    await page.screenshot({ path: `gallery/light-${id}.png` });
  }
  setAppearanceMode("dark");
  await app.router.navigate({ to: "/" });
  await wait(700);
  await page.screenshot({ path: `gallery/new.png` });
  expect(problems).toEqual([]);
}, 180000);

it("plays a live turn", async () => {
  localStorage.clear();
  const t = make("live", "Live turn");
  await using _fake = installFakeEnvironment([t, make("other", "Other")], { acceptCommands: true });
  await using _auth = vi.spyOn(primaryAuth, "resolveInitialServerAuthGateState").mockResolvedValue({ status: "authenticated" });
  await page.viewport(1180, 760);
  await using app = await openApp(`/${ENVIRONMENT_ID}/${t.id}`);
  setTheme("calmer"); setAppearanceMode("dark");
  await wait(1200);
  const seen = {};
  const count = (e) => { seen[e.animationName] = (seen[e.animationName] ?? 0) + 1; };
  document.addEventListener("animationstart", count);
  let n = 0;
  const push = (type, payload) => pushThreadEvent({ id: `e-${n++}`, type, threadId: t.id, occurredAt: ago(0), payload });
  const live = { ...last(t), id: "live-run", ordinal: 3, userMessageId: "live-user", status: "running", requestedAt: ago(0), startedAt: ago(0), completedAt: null };
  const it = (id, ordinal, extra) => ({ ...t.items[0], id, ordinal, runId: "live-run", startedAt: ago(0), updatedAt: ago(0), completedAt: null, status: "running", ...extra });
  await userEvent.click(page.getByTestId("composer-editor"));
  await userEvent.keyboard("Make the sidebar calmer");
  await wait(200);
  await page.screenshot({ path: "gallery/live-0-typed.png" });
  const frames = []; let rec = true;
  const tick = () => { const b = [...document.querySelectorAll("[data-user-message-bubble]")].at(-1); const s = getComputedStyle(b); const q = b.getBoundingClientRect(); frames.push([Math.round(performance.now()), b.textContent.slice(0, 12), Math.round(q.top * 10) / 10, +(+s.opacity).toFixed(2), s.transform]); if (rec) requestAnimationFrame(tick); };
  requestAnimationFrame(tick);
  setTimeout(() => { rec = false; commands.writeFile("src/calmer/gallery/cal-ARRIVE.json", JSON.stringify(frames)); }, 800);
  await userEvent.keyboard("{Enter}");
  await wait(120);
  await page.screenshot({ path: "gallery/live-1-sent.png" });
  await wait(900);
  const sent = { ...seen };
  const messageId = dispatchedCommands().find((c) => c.type === "message.dispatch").messageId;
  live.userMessageId = messageId;
  push("run.created", live);
  push("turn-item.updated", it("live-user", 20, { messageId, text: "Make the sidebar calmer", status: "completed", completedAt: ago(0) }));
  replaceThreads([{ ...t, shell: { status: "running", activeRunId: "live-run" } }]);
  await wait(900);
  await page.screenshot({ path: "gallery/live-2-working.png" });
  for (let i = 1; i <= 3; i++) {
    push("turn-item.updated", it(`c${i}`, 20 + i, { messageId: undefined, type: "command_execution", input: `rg -n sidebar pkg-${i}`, status: "completed", completedAt: ago(0), exitCode: 0, output: "" }));
    await wait(250);
  }
  await page.screenshot({ path: "gallery/live-3-tools.png" });
  const words = "The sidebar now uses one spring for every edge, so nothing drifts.\n\n- The toggle follows the drag\n- The highlight keeps its inset\n\nThat covers it.".split(" ");
  for (let i = 4; i <= words.length + 3; i += 4) {
    push("turn-item.updated", it("a", 30, { messageId: "a", createdBy: undefined, type: "assistant_message", text: words.slice(0, i).join(" "), streaming: true }));
    await wait(90);
  }
  await page.screenshot({ path: "gallery/live-4-streaming.png" });
  push("turn-item.updated", it("a", 30, { messageId: "a", type: "assistant_message", text: words.join(" "), streaming: false, status: "completed", completedAt: ago(0) }));
  push("run.updated", { ...live, status: "completed", completedAt: ago(0) });
  replaceThreads([t]);
  await wait(900);
  await page.screenshot({ path: "gallery/live-5-done.png" });
  document.removeEventListener("animationstart", count);
  expect(seen["cal-arrive"]).toBe(1);
  await commands.writeFile("src/calmer/gallery/cal-SEEN.json", JSON.stringify({ sent, seen }));
  expect(seen["cal-row-enter"]).toBeUndefined();
}, 60000);
