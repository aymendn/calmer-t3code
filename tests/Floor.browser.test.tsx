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
it("floor", async () => {
  localStorage.clear();
  const long = { ...threadWithHistory("long", 14), title: "Long" };
  await using _fake = installFakeEnvironment([long], { acceptCommands: true });
  await using _auth = vi.spyOn(primaryAuth, "resolveInitialServerAuthGateState").mockResolvedValue({ status: "authenticated" });
  await page.viewport(900, 700);
  await using app = await openApp(`/${ENVIRONMENT_ID}/long`);
  await updateClientSettings({ glassOpacity: 40, persistComposerContextStrip: true });
  setTheme("calmer"); setAppearanceMode("dark"); await wait(1500);
  const out = [];
  const scroller = () => [...document.querySelectorAll("[data-assistant-citation-viewport], [data-assistant-citation-viewport] *")].find((e) => e.scrollHeight > e.clientHeight + 200 && /auto|scroll/.test(getComputedStyle(e).overflowY));
  for (const [n, w, mode] of [["a", 900, "dark"], ["b", 1500, "light"], ["c", 420, "dark"]]) {
    await page.viewport(w, 700); setAppearanceMode(mode); await wait(600);
    const sc = scroller(); sc.scrollTop = 500; await wait(500);
    const host = document.querySelector('[data-slot="composer-host"]'); const shell = host.closest('[data-slot="composer-shell"]'); const sr = shell.getBoundingClientRect(); const a = getComputedStyle(shell, "::after");
    const card = document.querySelector('[data-chat-composer-overlay]').getBoundingClientRect();
    out.push([n, { strip: !!document.querySelector('[data-slot="composer-context-strip"]'), hostBg: getComputedStyle(host, "::before").backgroundColor, shellBg: getComputedStyle(shell, "::before").backgroundColor + getComputedStyle(shell, "::before").display, floorBottom: sr.bottom - parseFloat(a.bottom), overlayBottom: card.bottom, bg: a.backgroundColor, page: getComputedStyle(document.querySelector('[data-slot="sidebar-inset"]')).backgroundColor, overflowX: document.documentElement.scrollWidth - innerWidth }]);
    await page.screenshot({ path: `gallery/fl-${n}.png` });
    sc.scrollTop = sc.scrollHeight; await wait(500); await page.screenshot({ path: `gallery/fl-${n}-end.png` });
  }
  await commands.writeFile("src/calmer/gallery/cal-FLOOR.json", JSON.stringify(out));
}, 60000);
