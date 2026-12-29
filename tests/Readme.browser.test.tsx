// @ts-nocheck
// Takes the README's screenshots, from invented data.
import * as DateTime from "effect/DateTime";
import * as Stream from "effect/Stream";
import { expect, it, vi } from "vite-plus/test";
import { cdp, commands, page, userEvent } from "vite-plus/test/browser";
import "~/index.css";
import "~/calmer/calmer.css";
import "~/calmer/calmerMotion";
import * as primaryAuth from "~/environments/primary/auth";
import { updateClientSettings } from "~/hooks/useSettings";
import { setAppearanceMode, setTheme } from "~/hooks/useTheme";
import { answerRpc, CLAUDE_PROVIDER, CODEX_PROVIDER, ENVIRONMENT_ID, installFakeEnvironment, threadWithHistory } from "../../test/fakeEnvironmentCalmer";
import { openApp } from "../../test/openApp";
import { saveProfiles } from "./profilePages";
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
const itemOf = (t, id, ordinal, extra) => ({ ...t.items[0], id, messageId: undefined, ordinal, runId: last(t).id, ...extra });
const running = (t) => ({
  ...t,
  runs: [...t.runs.slice(0, -1), { ...last(t), status: "running", completedAt: null, startedAt: ago(74), requestedAt: ago(74) }],
  shell: { ...t.shell, status: "running", activeRunId: last(t).id },
});
const ANSWER = `The search box sent a request on every key press, and slow replies could land after newer ones. Both are fixed.

## What changed

- **Waits for a pause.** A search starts 200 ms after you stop typing.
- **Drops old replies.** Starting a new search cancels the one before it.
- **Keeps the last results** on screen while the next ones load.

\`\`\`ts
const results = useSearch(useDebounced(query, 200));
\`\`\`

The rest of the page is unchanged, and all the search tests pass.`;

it("takes the README screenshots", async () => {
  localStorage.clear();
  const model = { instanceId: "claudeAgent", model: "claude-opus-4-6" };
  let minutes = 0;
  const make = (id, title, project, question = title, answer = "Done.") => {
    const at = ago(60 * (minutes += 7 + minutes));
    const t = threadWithHistory(id, 1, model);
    return { ...t, title, shell: { projectId: `project-${project}`, branch: "main", activeProviderThreadId: `pt-${id}`, createdAt: at, updatedAt: at, latestUserMessageAt: at, lastVisitedAt: ago(0) },
      providerThreads: [{ id: `pt-${id}`, providerInstanceId: "claudeAgent", contextUsage: { usedTokens: 84000, maxTokens: 200000 }, updatedAt: ago(9), createdAt: ago(9) }],
      items: [{ ...t.items[0], text: question }, { ...t.items[1], text: answer }] };
  };
  const approval = running(make("approval", "Upgrade the image library", "storefront", "Upgrade the image library and check that nothing breaks.", "The new version is ready to install. I need to refresh the lockfile first."));
  const threads = [
    make("search", "Fix the jumpy search results", "storefront", "The search results jump around while I type. Can you find out why and fix it?", ANSWER),
    { ...approval, runtimeRequests: [{ id: "ap", nodeId: "ap", providerTurnId: null, nativeRequestRef: null, kind: "command", status: "pending", responseCapability: { type: "live", providerSessionId: "s", supportsFeedback: true }, createdAt: ago(5), resolvedAt: null }],
      shell: { ...approval.shell, status: "waiting" },
      items: [...approval.items, itemOf(approval, "ap-item", 9, { type: "approval_request", requestId: "ap", requestKind: "command", prompt: "pnpm install --no-frozen-lockfile", reason: "Update the lockfile" })] },
    make("checkout", "Shorten the checkout form", "storefront"),
    running(make("orders", "Speed up the orders query", "orders-api")),
    make("webhooks", "Retry failed webhooks", "orders-api"),
    make("recipes", "Sort recipes by season", "cookbook"),
    make("photos", "Shrink the recipe photos", "cookbook"),
  ];
  const soon = (h) => new Date(Date.now() + h * 3600e3).toISOString();
  const limits = (a, b) => ({ checkedAt: new Date().toISOString(), windows: [
    { id: "five_hour", kind: "session", label: "Session", usedPercent: a, resetsAt: soon(2), windowDurationMins: 300 },
    { id: "seven_day", kind: "weekly", label: "Weekly", usedPercent: b, resetsAt: soon(60), windowDurationMins: 10080 },
  ] });
  await using _fake = installFakeEnvironment(threads, {
    acceptCommands: true,
    providers: [{ ...CLAUDE_PROVIDER, usageLimits: limits(38, 61) }, { ...CODEX_PROVIDER, usageLimits: limits(12, 40) }],
    extraProjects: ["storefront", "orders-api", "cookbook"].map((n) => ({ id: `project-${n}`, title: n, workspaceRoot: `/workspace/${n}` })),
  });
  const local = { isRepo: true, hasPrimaryRemote: true, isDefaultRef: true, refName: "main", hasWorkingTreeChanges: true, workingTree: { files: [{ path: "search.ts", insertions: 46, deletions: 12 }], insertions: 46, deletions: 12 } };
  await using _vcs = answerRpc("subscribeVcsStatus", () => Stream.concat(Stream.make({ _tag: "snapshot", local, remote: { hasUpstream: true, aheadCount: 0, behindCount: 0, pr: null } }), Stream.never));
  await using _auth = vi.spyOn(primaryAuth, "resolveInitialServerAuthGateState").mockResolvedValue({ status: "authenticated" });
  await page.viewport(1280, 800);
  await using app = await openApp(`/${ENVIRONMENT_ID}/search`);
  setTheme("calmer");
  setAppearanceMode("dark");
  await updateClientSettings({ boringSidebarEnabled: true, persistComposerContextStrip: true });
  saveProfiles([
    { id: "a", name: "Work", icon: { kind: "emoji", emoji: "🚀" }, keys: [] },
    { id: "b", name: "Home", icon: { kind: "emoji", emoji: "🏠" }, keys: [] },
  ]);
  $('[data-slot="sidebar-container"]').parentElement.parentElement.style.setProperty("--sidebar-width", "290px");
  await wait(2000);
  // Test builds show a "Dev" badge that people never see.
  const badge = $$('[data-slot="sidebar-container"] *').find((e) => !e.children.length && e.textContent.trim() === "Dev");
  if (badge) badge.style.visibility = "hidden";
  const rest = async () => { document.activeElement?.blur(); await userEvent.hover($("[data-chat-header]")); await wait(700); };
  const go = async (id) => { await app.router.navigate({ to: `/${ENVIRONMENT_ID}/${id}` }); await wait(900); await rest(); };
  // Double resolution, so the images stay sharp on GitHub.
  const shot = async (name) => {
    const { x, y, width, height } = window.frameElement.getBoundingClientRect();
    const { data } = await cdp().send("Page.captureScreenshot", { format: "png", clip: { x, y, width, height, scale: 2 } });
    await commands.writeFile(`src/calmer/gallery/readme-${name}.png`, data, "base64");
  };
  await rest();
  await shot("dark");
  setAppearanceMode("light");
  await wait(600);
  await shot("light");
  setAppearanceMode("dark");
  await go("approval");
  await shot("approval");
  await go("search");
  await userEvent.hover($(".cal-context"));
  await wait(900);
  await shot("context");
  await rest();
  await userEvent.hover($$('[data-slot="sidebar-footer"] button').at(-1));
  await wait(900);
  await shot("usage");
  await rest();
  await userEvent.click($("[data-thread-panel-toggle] button"));
  await wait(900);
  await shot("details");
  await userEvent.click($("[data-thread-panel-toggle] button"));
  $(".cal-strip-add").click();
  await vi.waitFor(() => expect($('[aria-label="Profile name"]')).toBeTruthy(), 8000);
  await page.getByLabelText("Profile name").fill("Side projects");
  $(".cal-editor-icon").click();
  await wait(900);
  await shot("profiles");
}, 60000);
