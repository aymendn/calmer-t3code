// @ts-nocheck
// Takes the README's screenshots, from invented data.
import * as DateTime from "effect/DateTime";
import * as Stream from "effect/Stream";
import { expect, it, vi } from "vite-plus/test";
import { cdp, commands, page, userEvent } from "vite-plus/test/browser";
import "@fontsource-variable/inter";
import "~/index.css";
import "~/calmer/calmer.css";
import "~/calmer/calmerMotion";
import * as primaryAuth from "~/environments/primary/auth";
import { updateClientSettings } from "~/hooks/useSettings";
import { setAppearanceMode, setTheme } from "~/hooks/useTheme";
import { answerRpc, CLAUDE_PROVIDER, CODEX_PROVIDER, ENVIRONMENT_ID, installFakeEnvironment, threadWithHistory } from "../../test/fakeEnvironmentCalmer";
import { openApp } from "../../test/openApp";
import { saveProfiles } from "./profilePages";
// The desktop app's layout on a Mac, on a machine with a name people recognize.
vi.hoisted(() => {
  globalThis.CAL_MACHINE = { label: "MacBook Pro", platform: { os: "darwin", arch: "arm64", machine: "laptop" } };
  globalThis.CAL_ISSUES = true;
  globalThis.CAL_EDITORS = ["vscode", "file-manager"];
});
vi.mock("~/env", () => ({ isElectron: true }));
// An app update waits, so the footer shows its button and folds the usage rings into one.
vi.mock("~/state/desktopUpdate", async (importOriginal) => {
  const state = { enabled: true, status: "available", channel: "nightly", currentVersion: "0.1.19", hostArch: "arm64", appArch: "arm64", runningUnderArm64Translation: false, availableVersion: "0.1.20", downloadedVersion: null, releaseNotes: [], omittedReleaseCount: 0, downloadPercent: null, checkedAt: null, message: null, errorContext: null, canRetry: false };
  return { ...(await importOriginal()), useDesktopUpdateState: () => state };
});
vi.mock("~/environments/primary/auth", { spy: true });
vi.mock("../../../../packages/client-runtime/src/connection/driver.ts", async (importOriginal) => {
  const [actual, { fakeDriver }, Layer] = await Promise.all([importOriginal(), import("../../test/fakeEnvironmentCalmer"), import("effect/Layer")]);
  return { ...actual, layer: Layer.succeed(actual.ConnectionDriver, fakeDriver) };
});
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];
const ago = (s) => DateTime.makeUnsafe(Date.now() - s * 1000);
const last = (t) => t.runs[t.runs.length - 1];
const itemOf = (t, id, ordinal, extra) => ({ ...t.items[0], id, messageId: undefined, createdBy: undefined, ordinal, runId: last(t).id, ...extra });
const running = (t) => ({
  ...t,
  runs: [...t.runs.slice(0, -1), { ...last(t), status: "running", completedAt: null, startedAt: ago(74), requestedAt: ago(74) }],
  shell: { ...t.shell, status: "running", activeRunId: last(t).id },
});
const ANSWER = `Every key press sent a request, and slow replies could land after newer ones. Both are fixed.

## What changed

- **Waits for a pause.** A search starts 200 ms after you stop typing.
- **Drops old replies.** Starting a new search cancels the one before it.
- **Keeps the last results** on screen while the next ones load.

\`\`\`ts
const query = useDebounced(input, 200);
const { results, isStale } = useSearch(query, { keepPrevious: true });
\`\`\`

## Before and after

| Typing "running shoes" | Before | After |
| --- | --- | --- |
| Requests sent | 13 | 1 |
| Time to final results | 1.4 s | 380 ms |

I added a test in \`search.test.ts\`, and **all 48 tests pass**.`;

const UPGRADE = `The new version is a safe upgrade. I read its changelog against the 14 places that use it.

- **Smaller downloads.** Product photos can now be sent as AVIF.
- **Fewer packages.** Two old dependencies go away.
- **Nothing to rewrite.** None of the functions we call have changed.

| Product page | Now | Expected |
| --- | --- | --- |
| Photos | 2.1 MB | 640 KB |
| Fully loaded | 2.8 s | 1.3 s |

I updated \`package.json\`. Next I need to refresh the lockfile, then I will run the tests and compare the product pages.`;

const PROJECTS = [
  { name: "storefront" },
  { name: "orders-api", projectIcon: { kind: "lucide", name: "database", color: "cyan" } },
  { name: "mobile-app" },
  { name: "cookbook" },
];

it("takes the README screenshots", async () => {
  localStorage.clear();
  const claude = { instanceId: "claudeAgent", model: "claude-opus-5-5" };
  const codex = { instanceId: "codex", model: "gpt-5.5" };
  const make = (id, title, project, minutes, { question = title, answer = "Done.", model = claude, tokens = 118000, shell = {} } = {}) => {
    const at = ago(60 * minutes);
    const t = threadWithHistory(id, 1, model);
    return { ...t, title, runs: t.runs.map((r) => ({ ...r, requestedAt: at, startedAt: at, completedAt: DateTime.makeUnsafe(Date.now() - 60000 * minutes + 134000) })),
      shell: { projectId: `project-${project}`, branch: "main", activeProviderThreadId: `pt-${id}`, createdAt: at, updatedAt: at, latestUserMessageAt: at, lastVisitedAt: ago(0), ...shell },
      providerThreads: [{ id: `pt-${id}`, providerInstanceId: model.instanceId, contextUsage: { usedTokens: tokens, maxTokens: 200000 }, updatedAt: ago(9), createdAt: ago(9) }],
      items: [{ ...t.items[0], text: question }, { ...t.items[1], ordinal: 50, text: answer }] };
  };
  const approval = running(make("approval", "Upgrade image library", "storefront", 6, { question: "Upgrade the image library and check that nothing breaks.", answer: UPGRADE }));
  const pending = { id: "ap", nodeId: "ap", providerTurnId: null, nativeRequestRef: null, kind: "command", status: "pending", responseCapability: { type: "live", providerSessionId: "s", supportsFeedback: true }, createdAt: ago(5), resolvedAt: null };
  const search = make("search", "Fix the jumpy search", "storefront", 2, { question: "The search results jump around while I type. Can you find out why and fix it?", answer: ANSWER });
  const command = (n, input) => itemOf(search, `cmd-${n}`, 10 + n, { type: "command_execution", input, output: "", exitCode: 0 });
  const shelved = (n, shell) => Array.from({ length: n }, (_, i) => make(`${Object.keys(shell)[0]}-${i}`, `Older thread ${i + 1}`, "cookbook", 9000 + i, { shell }));
  const threads = [
    { ...search, items: [search.items[0],
      command(1, "rg -n useSearch src"), command(2, "cat src/search/useSearch.ts"),
      itemOf(search, "edit", 14, { type: "file_change", fileName: "src/search/useSearch.ts", additions: 31, deletions: 9 }),
      command(5, "pnpm test search"), search.items[1]] },
    { ...approval, runtimeRequests: [pending],
      shell: { ...approval.shell, status: "waiting", pendingRuntimeRequest: pending },
      items: [...approval.items, itemOf(approval, "ap-item", 59, { type: "approval_request", requestId: "ap", requestKind: "command", prompt: "pnpm install --no-frozen-lockfile", reason: "Update the lockfile" })] },
    make("checkout", "Shorten the checkout", "storefront", 48, { model: codex, shell: { lastVisitedAt: ago(9000) } }),
    make("gift", "Add gift cards", "storefront", 130),
    running(make("orders", "Speed up order lists", "orders-api", 9, { model: codex })),
    make("webhooks", "Retry failed webhooks", "orders-api", 180),
    make("pay", "Add Apple Pay", "mobile-app", 26, { shell: { lastVisitedAt: ago(9000) } }),
    make("offline", "Keep the cart offline", "mobile-app", 240, { model: codex }),
    make("push", "Quiet push alerts", "mobile-app", 320),
    make("recipes", "Sort by season", "cookbook", 420),
    make("photos", "Shrink recipe photos", "cookbook", 840),
    ...shelved(4, { snoozedUntil: DateTime.makeUnsafe(Date.now() + 2 * 86400e3), snoozedAt: ago(600) }),
    ...shelved(37, { settledOverride: "settled", settledAt: ago(80000) }),
  ];
  const soon = (h) => new Date(Date.now() + h * 3600e3).toISOString();
  const limits = (a, b) => ({ checkedAt: new Date().toISOString(), windows: [
    { id: "five_hour", kind: "session", label: "Session", usedPercent: a, resetsAt: soon(2.2), windowDurationMins: 300 },
    { id: "seven_day", kind: "weekly", label: "Weekly", usedPercent: b, resetsAt: soon(127), windowDurationMins: 10080 },
  ] });
  await using _fake = installFakeEnvironment(threads, {
    acceptCommands: true,
    providers: [
      { ...CLAUDE_PROVIDER, displayName: "Claude", models: [{ slug: "claude-opus-5-5", name: "Claude Opus 5.5", isCustom: false, capabilities: null }], usageLimits: limits(42, 17) },
      { ...CODEX_PROVIDER, usageLimits: limits(12, 36) },
    ],
    extraProjects: PROJECTS.map(({ name, ...rest }) => ({ id: `project-${name}`, title: name, ...rest })),
  });
  const local = { isRepo: true, hasPrimaryRemote: true, isDefaultRef: true, refName: "main", hasWorkingTreeChanges: true, workingTree: { files: [{ path: "src/search/useSearch.ts", insertions: 46, deletions: 12 }], insertions: 46, deletions: 12 } };
  await using _vcs = answerRpc("subscribeVcsStatus", () => Stream.concat(Stream.make({ _tag: "snapshot", local, remote: { hasUpstream: true, aheadCount: 0, behindCount: 0, pr: null } }), Stream.never));
  await using _ports = answerRpc("subscribeDiscoveredLocalServers", () => Stream.concat(Stream.make({ servers: [{ host: "localhost", port: 5173, url: "http://localhost:5173", processName: "vite", pid: 5173, terminal: null, agent: { threadId: "search" } }], scannedAt: new Date().toISOString() }), Stream.never));
  await using _auth = vi.spyOn(primaryAuth, "resolveInitialServerAuthGateState").mockResolvedValue({ status: "authenticated" });
  await page.viewport(1512, 945);
  await using app = await openApp(`/${ENVIRONMENT_ID}/search`);
  setTheme("calmer");
  setAppearanceMode("dark");
  await updateClientSettings({ boringSidebarEnabled: true, persistComposerContextStrip: true, threadDetailsItems: { usage: true, context: true, gitActions: false } });
  saveProfiles([
    { id: "a", name: "Work", icon: { kind: "lucide", name: "briefcase", color: "blue" }, keys: [] },
    { id: "b", name: "Home", icon: { kind: "lucide", name: "house", color: "amber" }, keys: [] },
  ]);
  // What the Mac app sets and macOS draws: room for the window buttons, and the buttons.
  const shell = $('[data-slot="sidebar-container"]').parentElement.parentElement;
  shell.style.setProperty("--sidebar-width", "224px");
  shell.style.setProperty("--workspace-controls-left", "90px");
  document.documentElement.style.setProperty("--workspace-topbar-height", "52px");
  document.body.insertAdjacentHTML("beforeend", ["#ff5f57", "#febc2e", "#28c840"].map((color, i) =>
    `<i style="position:fixed;z-index:60;left:${17 + i * 23}px;top:19px;width:14px;height:14px;border-radius:50%;background:${color};pointer-events:none"></i>`).join(""));
  await document.fonts.ready;
  await wait(2000);
  // Test builds show a "Dev" badge that people never see.
  const badge = $$('[data-slot="sidebar-container"] *').find((e) => !e.children.length && e.textContent.trim() === "Dev");
  if (badge) badge.style.visibility = "hidden";
  const rest = async () => { document.activeElement?.blur(); await userEvent.hover($("[data-chat-header]")); await wait(700); };
  const go = async (id) => { await app.router.navigate({ to: `/${ENVIRONMENT_ID}/${id}` }); await wait(900); await rest(); };
  // Drawn at the density of a Retina screen or more, never enlarged, so hairlines and text stay sharp.
  // A detail is a part of the window, `width` wide and 8 by 5, around the elements it shows.
  const shot = async (name, width = 1512, elements = [], { dx = 0, dy = 0 } = {}) => {
    const frame = window.frameElement.getBoundingClientRect();
    const height = width * 0.625;
    let [x, y] = [0, 0];
    if (elements.length) {
      const boxes = elements.map((e) => e.getBoundingClientRect());
      const middle = (from, to) => (Math.min(...boxes.map((b) => b[from])) + Math.max(...boxes.map((b) => b[to]))) / 2;
      x = Math.round(Math.max(0, Math.min(1512 - width, middle("left", "right") - width / 2 + dx)));
      y = Math.round(Math.max(0, Math.min(945 - height, middle("top", "bottom") - height / 2 + dy)));
    }
    await cdp().send("Emulation.setDeviceMetricsOverride", { width: window.top.innerWidth, height: window.top.innerHeight, deviceScaleFactor: elements.length ? 3 : 2, mobile: false });
    await wait(400);
    const { data } = await cdp().send("Page.captureScreenshot", { format: "png", clip: { x: frame.x + x, y: frame.y + y, width, height, scale: 1 } });
    await commands.writeFile(`src/calmer/gallery/readme-${name}.png`, data, "base64");
  };
  await userEvent.click($("[data-thread-panel-toggle] button"));
  await wait(900);
  await rest();
  await shot("dark");
  setAppearanceMode("light");
  await wait(600);
  await shot("light");
  setAppearanceMode("dark");
  await wait(600);
  const composer = () => $('[data-slot="composer-host"]');
  await userEvent.hover($$('[data-slot="sidebar-footer"] button').find((b) => /^Usage/.test(b.ariaLabel)));
  await wait(900);
  await shot("usage", 560, [$('[data-slot="sidebar-footer"]'), $(".cal-usage")]);
  await rest();
  await go("gift");
  await userEvent.hover($(".cal-context"));
  await wait(900);
  await shot("context", 512, [$(".cal-context")]);
  await go("approval");
  await shot("approval", 800, [$(".cal-dock-frame"), composer()]);
  await go("search");
  $(".cal-strip-add").click();
  await vi.waitFor(() => expect($('[aria-label="Profile name"]')).toBeTruthy(), 8000);
  await page.getByLabelText("Profile name").fill("Side projects");
  $(".cal-editor-icon").click();
  await wait(900);
  await shot("profiles", 800, [$('[role="dialog"]')]);
}, 90000);
