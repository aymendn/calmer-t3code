// @ts-nocheck
import { expect, it, vi } from "vite-plus/test";
import { commands, page, userEvent } from "vite-plus/test/browser";
import * as DateTime from "effect/DateTime";
import * as Stream from "effect/Stream";
import "~/index.css";
import "~/calmer/calmer.css";
import "~/calmer/calmerMotion";
import * as primaryAuth from "~/environments/primary/auth";
import { updateClientSettings } from "~/hooks/useSettings";
import { setAppearanceMode, setTheme } from "~/hooks/useTheme";
import { answerRpc, CLAUDE_PROVIDER, ENVIRONMENT_ID, installFakeEnvironment, threadWithHistory } from "../../test/fakeEnvironmentCalmer";
import { openApp } from "../../test/openApp";
vi.mock("~/environments/primary/auth", { spy: true });
vi.mock("../../../../packages/client-runtime/src/connection/driver.ts", async (importOriginal) => {
  const [actual, { fakeDriver }, Layer] = await Promise.all([importOriginal(), import("../../test/fakeEnvironmentCalmer"), import("effect/Layer")]);
  return { ...actual, layer: Layer.succeed(actual.ConnectionDriver, fakeDriver) };
});
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const $ = (s) => document.querySelector(s);

it("shows context and changes on the composer", async () => {
  localStorage.clear();
  const model = { instanceId: "claudeAgent", model: "claude-opus-4-6" };
  const now = DateTime.makeUnsafe(new Date().toISOString());
  const thread = (id, usedTokens) => ({
    ...threadWithHistory(id, 4, model),
    title: `Revisit ${id}`,
    providerThreads: [{ id: `pt-${id}`, providerInstanceId: "claudeAgent", contextUsage: { usedTokens, maxTokens: 1000000 }, updatedAt: now, createdAt: now }],
    shell: { activeProviderThreadId: `pt-${id}`, branch: "main" },
  });
  await using _fake = installFakeEnvironment([thread("calm", 197000), thread("full", 930000), thread("t60", 60000), thread("t90", 90000), thread("t121", 121000), thread("t165", 165000), thread("t210", 210000), thread("t250", 250000)], { acceptCommands: true, providers: [CLAUDE_PROVIDER] });
  const local = { isRepo: true, hasPrimaryRemote: true, isDefaultRef: true, refName: "main", hasWorkingTreeChanges: true, workingTree: { files: [{ path: "a.ts", insertions: 1082, deletions: 72 }], insertions: 1082, deletions: 72 } };
  await using _vcs = answerRpc("subscribeVcsStatus", () => Stream.concat(Stream.make({ _tag: "snapshot", local, remote: { hasUpstream: true, aheadCount: 0, behindCount: 0, pr: null } }), Stream.never));
  await using _auth = vi.spyOn(primaryAuth, "resolveInitialServerAuthGateState").mockResolvedValue({ status: "authenticated" });
  await page.viewport(1300, 620);
  await using app = await openApp(`/${ENVIRONMENT_ID}/calm`);
  setTheme("calmer");
  setAppearanceMode("dark");
  await updateClientSettings({ boringSidebarEnabled: true, persistComposerContextStrip: true });
  await wait(1800);
  const out = {};
  out.detailsOpen = !!$("[data-thread-details-panel]");
  out.ring = $(".cal-context")?.ariaLabel;
  out.changes = $(".cal-changes")?.ariaLabel;
  await page.screenshot({ path: "gallery/mt-rest.png" });
  await userEvent.hover($(".cal-context"));
  await wait(900);
  out.pop = $(".cal-usage")?.innerText;
  await page.screenshot({ path: "gallery/mt-open.png" });
  await userEvent.hover($("[data-chat-header]"));
  await wait(600);
  await app.router.navigate({ to: `/${ENVIRONMENT_ID}/full` });
  await wait(1000);
  out.full = [$(".cal-context")?.ariaLabel, $(".cal-context")?.dataset.low];
  await page.screenshot({ path: "gallery/mt-full.png" });
  setAppearanceMode("light");
  await wait(500);
  await page.screenshot({ path: "gallery/mt-light.png" });
  setAppearanceMode("dark");
  await userEvent.click($("[data-thread-panel-toggle] button"));
  await wait(700);
  out.toggled = !!$("[data-thread-details-panel]");
  await page.screenshot({ path: "gallery/mt-details.png" });
  await userEvent.click($("[data-thread-panel-toggle] button"));
  await page.viewport(560, 620);
  await wait(700);
  await page.screenshot({ path: "gallery/mt-narrow.png" });
  await page.viewport(1300, 620);
  await wait(500);
  await userEvent.click($(".cal-changes"));
  await wait(900);
  out.diff = !!$("[data-preview-panel-mode='inline']");
  await page.screenshot({ path: "gallery/mt-diff.png" });
  out.tones = [];
  for (const mode of ["dark", "light"]) {
    setAppearanceMode(mode);
    for (const id of ["t60", "t90", "t121", "t165", "t210", "t250"]) {
      await app.router.navigate({ to: `/${ENVIRONMENT_ID}/${id}` });
      await wait(900);
      const ring = $(".cal-context");
      out.tones.push([mode, ring?.innerText, ring?.style.getPropertyValue("--cal-warm"), ring?.style.getPropertyValue("--cal-hot"), getComputedStyle(ring).color]);
      await page.screenshot({ element: ring, path: `gallery/mt-tone-${mode}-${id}.png` });
    }
  }
  await commands.writeFile("src/calmer/gallery/cal-META.json", JSON.stringify(out, null, 1));
  expect(out.detailsOpen).toBe(false);
  expect(out.toggled).toBe(true);
  expect(out.ring).toContain("197k");
  expect(out.tones.slice(0, 6).map((tone) => [tone[2], tone[3]])).toEqual([["", ""], ["20%", "0%"], ["80%", "0%"], ["100%", "29%"], ["100%", "66%"], ["100%", "100%"]]);
  expect(out.changes).toContain("72");
}, 60000);
