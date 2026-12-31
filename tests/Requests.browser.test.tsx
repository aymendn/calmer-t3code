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
  return { ...t, runtimeRequests: [request("ap", "command")], shell: { ...t.shell, status: "waiting", pendingRuntimeRequest: request("ap", "command") },
    items: [...t.items, itemOf(t, "ap-item", 9, { type: "approval_request", requestId: "ap", requestKind: "command", prompt: "rm -rf node_modules && pnpm install --frozen-lockfile", reason: "Reinstall dependencies" })] };
};
const question = () => {
  const t = running(make("question", "Asks a question"));
  return { ...t, runtimeRequests: [request("q", "user_input")], shell: { ...t.shell, status: "waiting", pendingRuntimeRequest: request("q", "user_input") },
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
  make("idle", "Revisit unresolved complaints about it"),
  running(make("working", "Working")),
  limit("limit-past", "Limit already reset", -86400),
  limit("limit-soon", "Limit resets later", 7200),
  { ...limit("limit-stacked", "Limit plus notice", 7200), providerSessions: [{ id: "s", driver: "codex", providerInstanceId: "codex", status: "ready", cwd: "/w", model: null, capabilities: { sessions: {}, threads: {}, turns: {} }, extensionStatuses: [{ key: "k", text: "Indexing workspace" }], createdAt: ago(9), updatedAt: ago(9), lastError: null }] },
  approval(), question(), queued(), failed(), tools(),
  withRun(make("stopped", "Interrupted"), { status: "interrupted" }),
  { ...make("empty", "Empty thread"), runs: [], items: [] },
];

import { updateClientSettings } from "~/hooks/useSettings";
import { DEFAULT_CLIENT_SETTINGS } from "@t3tools/contracts/settings";

const secret = () => {
  const t = running(make("secret", "Needs a token"));
  return { ...t, items: [...t.items, itemOf(t, "sec", 9, { type: "secret_request", status: "running", label: "npm token", reason: "Publishing the package needs an automation token.", url: "https://www.npmjs.com/settings/tokens", placeholder: "npm_…", secretStatus: "pending" })] };
};
it("requests", async () => {
  localStorage.clear();
  await using _fake = installFakeEnvironment([approval(), question(), secret(), failed(), ...cases().slice(0,2)], { acceptCommands: true });
  await using _auth = vi.spyOn(primaryAuth, "resolveInitialServerAuthGateState").mockResolvedValue({ status: "authenticated" });
  await page.viewport(1180, 740);
  await using app = await openApp(`/${ENVIRONMENT_ID}/working`);
  await updateClientSettings({ persistComposerContextStrip: true, boringSidebarEnabled: true });
  setTheme("calmer"); setAppearanceMode("dark"); await wait(1400);
  const out = {};
  for (const id of ["approval", "secret", "question", "failed"]) {
    await app.router.navigate({ to: `/${ENVIRONMENT_ID}/${id}` }); await wait(1100);
    out[id] = { asks: [...document.querySelectorAll(".cal-ask")].map((e) => e.textContent), text: document.querySelector("[data-chat-column]").innerText.slice(-900) };
    await page.screenshot({ path: `gallery/rq-${id}.png` });
  }
  await app.router.navigate({ to: `/${ENVIRONMENT_ID}/approval` }); await wait(900);
  const fold = document.querySelector(".cal-request > button");
  out.fold = fold?.outerHTML.slice(0, 300);
  // Closing, the dock keeps its last line in the middle, never turns into an oval, and fades a copy of the card.
  const frame = document.querySelector(".cal-dock-frame");
  fold.click(); await wait(60);
  const [dock, line] = [frame, fold].map((e) => e.getBoundingClientRect());
  expect(frame.querySelectorAll(".cal-request-gone").length).toBe(1);
  expect(dock.height).toBeGreaterThan(31);
  expect(Math.abs(dock.left + dock.width / 2 - line.left - line.width / 2)).toBeLessThan(1);
  expect(Math.abs(dock.bottom - line.bottom)).toBeLessThan(1);
  expect(parseFloat(getComputedStyle(frame).borderRadius)).toBeLessThanOrEqual(15);
  await wait(640);
  expect(frame.querySelector(".cal-request-gone")).toBeNull();
  expect(Math.round(frame.getBoundingClientRect().height)).toBe(30);
  await page.screenshot({ path: "gallery/rq-folded.png" });
  setAppearanceMode("light"); fold?.click(); await wait(900);
  await page.screenshot({ path: "gallery/rq-light.png" });
  setAppearanceMode("dark");
  const geo = () => ["[data-slot=sidebar-inset]", "[data-app-modal]"].map((q) => { const b = document.querySelector(q)?.getBoundingClientRect(); return b && [b.left, b.top, b.width, b.height].map(Math.round); });
  await app.router.navigate({ to: "/settings/general" }); await wait(1500); out.settings = geo();
  await page.screenshot({ path: "gallery/rq-settings.png" });
  await app.router.navigate({ to: "/usage" }); await wait(1500);
  await page.screenshot({ path: "gallery/rq-usage.png" });
  await app.router.navigate({ to: "/settings/appearance" }); await wait(1000);
  document.querySelector("[data-sidebar-control] button").click(); await wait(1000); out.collapsed = geo();
  await page.screenshot({ path: "gallery/rq-settings-collapsed.png" });
  document.querySelector("[data-sidebar-control] button").click(); await wait(800);
  const row = [...document.querySelectorAll("[data-app-sidebar] a, [data-app-sidebar] [role=button], [data-app-sidebar] button")].find((e) => e.textContent.includes("Provider failed"));
  row?.click(); await wait(900); out.afterRow = [location.pathname, app.router.state.location.pathname, geo()];
  await commands.writeFile("src/calmer/gallery/cal-RQ.json", JSON.stringify(out, null, 1));
}, 90000);

// The line that says what a thread waits for opens over several frames, and the highlight behind the open row follows it.
it("highlight follows an ask", async () => {
  localStorage.clear();
  const asks = approval();
  const works = { ...asks, runtimeRequests: [], shell: { ...asks.shell, status: "running", pendingRuntimeRequest: null } };
  const others = [failed(), running(make("working", "Working"))];
  await using _fake = installFakeEnvironment([works, ...others], { acceptCommands: true });
  await using _auth = vi.spyOn(primaryAuth, "resolveInitialServerAuthGateState").mockResolvedValue({ status: "authenticated" });
  await page.viewport(1180, 740);
  await using app = await openApp(`/${ENVIRONMENT_ID}/approval`);
  await updateClientSettings({ boringSidebarEnabled: true });
  setTheme("calmer"); setAppearanceMode("dark"); await wait(1400);
  const push = (open) => {
    pushThreadEvent({ id: `event-${performance.now()}`, type: "runtime-request.updated", threadId: "approval", occurredAt: ago(1), payload: { ...request("ap", "command"), status: open ? "pending" : "resolved", resolvedAt: open ? null : ago(1) } });
    replaceThreads([open ? asks : works, ...others]);
  };
  const row = (id) => document.querySelector(`[data-sidebar-row="environment-render:${id}"]`);
  const fits = (id) => {
    const [a, b] = [document.querySelector(".cal-sidebar-selection"), row(id)].map((e) => e.getBoundingClientRect());
    expect(Math.abs(a.top - b.top)).toBeLessThan(1);
    expect(Math.abs(a.height - b.height)).toBeLessThan(1);
  };
  const before = row("approval").offsetHeight;
  push(true); await wait(700);
  expect(row("approval").offsetHeight).toBeGreaterThan(before + 10);
  fits("approval");
  push(false); await wait(700);
  fits("approval");
  await app.router.navigate({ to: `/${ENVIRONMENT_ID}/working` }); await wait(900);
  const below = row("working").getBoundingClientRect().top > row("approval").getBoundingClientRect().top;
  expect(below).toBe(true);
  replaceThreads([asks, ...others]); await wait(900);
  fits("working");
}, 60000);
