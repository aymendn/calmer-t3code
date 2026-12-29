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

it("pill", async () => {
  localStorage.clear();
  const bg = make("bg", "Background");
  bg.shell = { status: "completed", pendingBackgroundTasks: [{ kind: "command", taskId: "t1", description: "Dev server", runId: last(bg).id }] };
  await using _fake = installFakeEnvironment([bg, running(make("working", "Working"))], { acceptCommands: true });
  await using _auth = vi.spyOn(primaryAuth, "resolveInitialServerAuthGateState").mockResolvedValue({ status: "authenticated" });
  await page.viewport(1000, 700);
  await using app = await openApp(`/${ENVIRONMENT_ID}/bg`);
  setTheme("calmer");
  for (const mode of ["dark", "light"]) for (const id of ["bg", "working"]) {
    setAppearanceMode(mode); await app.router.navigate({ to: `/${ENVIRONMENT_ID}/${id}` }); await wait(1300);
    await page.screenshot({ path: `gallery/pill-${mode}-${id}.png` });
  }
}, 60000);
it("icons", async () => {
  localStorage.clear();
  await using _fake = installFakeEnvironment([tools(), ...cases().slice(0, 3)], { acceptCommands: true });
  await using _auth = vi.spyOn(primaryAuth, "resolveInitialServerAuthGateState").mockResolvedValue({ status: "authenticated" });
  await page.viewport(1000, 760);
  await using app = await openApp(`/${ENVIRONMENT_ID}/tools`);
  setTheme("calmer"); setAppearanceMode("dark"); await wait(1500);
  const px = () => [...document.querySelectorAll("svg.lucide")].filter((e) => e.getBoundingClientRect().width).map((e) => {
    const w = e.getBoundingClientRect().width, part = e.querySelector("[stroke], path") ?? e;
    return `${(parseFloat(getComputedStyle(part).strokeWidth) * w / e.viewBox.baseVal.width / w * 16).toFixed(2)} ${e.getAttribute("class").slice(0, 60)}`;
  });
  await page.screenshot({ path: "gallery/icons.png" });
  const chat = px();
  await app.router.navigate({ to: "/settings/general" }); await wait(1200);
  await commands.writeFile("src/calmer/gallery/cal-ICONS.json", JSON.stringify([...new Set([...chat, ...px()])].sort(), null, 1));
}, 60000);
