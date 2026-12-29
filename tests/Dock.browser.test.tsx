// @ts-nocheck
import { expect, it, vi } from "vite-plus/test";
import { commands, page, userEvent } from "vite-plus/test/browser";
import "~/index.css";
import "~/calmer/calmer.css";
import "~/calmer/calmerMotion";
import * as primaryAuth from "~/environments/primary/auth";
import { updateClientSettings } from "~/hooks/useSettings";
import { setAppearanceMode, setTheme } from "~/hooks/useTheme";
import * as Effect from "effect/Effect";
import * as Stream from "effect/Stream";
import * as DateTime from "effect/DateTime";
import { CLAUDE_PROVIDER, ENVIRONMENT_ID, answerRpc, installFakeEnvironment, threadWithHistory } from "../../test/fakeEnvironmentCalmer";
import { useThreadRepositoryPinsStore } from "~/threadRepositoryPinsStore";
import { openApp } from "../../test/openApp";
vi.mock("~/environments/primary/auth", { spy: true });
vi.mock("../../../../packages/client-runtime/src/connection/driver.ts", async (importOriginal) => {
  const [actual, { fakeDriver }, Layer] = await Promise.all([importOriginal(), import("../../test/fakeEnvironmentCalmer"), import("effect/Layer")]);
  return { ...actual, layer: Layer.succeed(actual.ConnectionDriver, fakeDriver) };
});
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const $ = (s) => document.querySelector(s);
it("docks details", async () => {
  globalThis.CAL_EDITORS = ["file-manager", "vscode"];
  globalThis.CAL_PROJECT = { trackedFolders: [{ path: "/w/.upstream" }] };
  const model = { instanceId: "claudeAgent", model: "claude-opus-4-6" };
  const soon = (h) => new Date(Date.now() + h * 3600e3).toISOString();
  const claude = { ...CLAUDE_PROVIDER, displayName: "Claude", usageLimits: { checkedAt: new Date().toISOString(), windows: [
    { id: "five_hour", kind: "session", label: "Session", usedPercent: 38, resetsAt: soon(2), windowDurationMins: 300 },
    { id: "seven_day", kind: "weekly", label: "Weekly", usedPercent: 85, resetsAt: soon(60), windowDurationMins: 10080 },
  ] } };
  const threads = [1, 2, 3].map((n) => ({ ...threadWithHistory(`dock-${n}`, 4, model), title: `Retest unconfirmed diagnosis ${n}`,
    providerThreads: [{ id: "pt-1", providerInstanceId: "claudeAgent", contextUsage: { usedTokens: 124000, maxTokens: 200000 }, updatedAt: DateTime.makeUnsafe(new Date().toISOString()), createdAt: DateTime.makeUnsafe(new Date().toISOString()) }],
    shell: { activeProviderThreadId: "pt-1", branch: "main" } }));
  await using _fake = installFakeEnvironment(threads, { acceptCommands: true, providers: [claude] });
  const local = { isRepo: true, hasPrimaryRemote: true, isDefaultRef: true, refName: "main", hasWorkingTreeChanges: true,
    workingTree: { files: [{ path: "a.ts", insertions: 22, deletions: 4 }], insertions: 22, deletions: 4 } };
  await using _vcs = answerRpc("subscribeVcsStatus", (input) => Stream.concat(Stream.make({ _tag: "snapshot", local: JSON.stringify(input ?? null).includes(".upstream") ? { ...local, refName: null, workingTree: { ...local.workingTree, insertions: 951, deletions: 645 } } : { ...local, workingTree: { ...local.workingTree, insertions: 5883, deletions: 1015 } }, remote: { hasUpstream: true, aheadCount: 0, behindCount: 0, pr: null } }), Stream.never));
  await using _ports = answerRpc("subscribeDiscoveredLocalServers", () => Stream.concat(Stream.make({ servers: [5173, 3000].map((port) => ({ host: "localhost", port, url: `http://localhost:${port}`, processName: "node", pid: port, terminal: null, agent: { threadId: "dock-1" } })), scannedAt: new Date().toISOString() }), Stream.never));
  await using _auth = vi.spyOn(primaryAuth, "resolveInitialServerAuthGateState").mockResolvedValue({ status: "authenticated" });
  await page.viewport(1440, 860);
  await using app = await openApp(`/${ENVIRONMENT_ID}/dock-1`);
  setTheme("calmer");
  setAppearanceMode("dark");
  await wait(1500);
  await updateClientSettings({ boringSidebarEnabled: true, threadDetailsItems: { usage: true, context: true, gitActions: true } });
  document.querySelector("[data-thread-panel-toggle] button").click(); await wait(900);
  const out = {};
  const shot = (n) => page.screenshot({ path: `gallery/dk-${n}.png` });
  const r = (e) => e && e.getBoundingClientRect();
  const col = () => $("[data-chat-column]");
  const card = () => $("[data-thread-details-card]");
  const toggle = () => $("[data-thread-panel-toggle] button").click();
  const state = () => ({
    inline: !!$('[data-thread-details-panel="inline"]'),
    pop: !!$('[data-thread-details-panel="popover"]'),
    card: card() && [r(card()).left, r(card()).top, r(card()).width, r(card()).height].map(Math.round),
    chat: [r(col()).left, r(col()).right].map(Math.round),
    composer: [r($('[data-slot="composer-host"]')).left, r($('[data-slot="composer-host"]')).right].map(Math.round),
    faint: card() && [getComputedStyle(card().firstElementChild).opacity, getComputedStyle(card()).backgroundColor],
  });
  const away = async () => { await userEvent.hover($('[data-slot="composer-host"]')); await wait(400); };
  await updateClientSettings({ threadDetailsItems: { usage: true, context: true, gitActions: false, repositories: true } });
  useThreadRepositoryPinsStore.getState().pin({ environmentId: ENVIRONMENT_ID, threadId: "dock-1" }, { repositoryPath: "/w/.upstream", name: ".upstream" });
  await wait(600);
  await away();
  out.rows = [...document.querySelectorAll("[data-thread-details-unit] *")].filter((e) => r(e).height >= 28 && r(e).height <= 34).map((e) => [Math.round(r(e).height), e.tagName, String(e.className).slice(0, 60)]);
  out.rest = state();
  await shot("rest");
  await userEvent.hover(card());
  await wait(400);
  out.hover = state();
  await shot("hover");
  await away();
  toggle();
  await wait(500);
  out.closed = state();
  toggle();
  await wait(500);
  await page.viewport(1000, 860);
  await wait(700);
  out.narrow = state();
  if (!out.narrow.pop) { toggle(); await wait(500); }
  await away();
  out.popover = state();
  await shot("popover");
  await page.viewport(1440, 860);
  setAppearanceMode("light");
  await wait(700);
  await away();
  await shot("light");
  await commands.writeFile("src/calmer/gallery/cal-DOCK.json", JSON.stringify(out, null, 1));
  expect(out.rest.faint[0]).toBe("0.45");
  expect(out.hover.faint[0]).toBe("1");
  expect(out.closed.inline).toBe(false);
  expect(out.popover.pop).toBe(true);
});
