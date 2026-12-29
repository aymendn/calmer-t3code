// @ts-nocheck
import { expect, it, vi } from "vite-plus/test";
import { commands, page, userEvent } from "vite-plus/test/browser";
import "~/index.css";
import "~/calmer/calmer.css";
import "~/calmer/calmerMotion";
import * as primaryAuth from "~/environments/primary/auth";
import { updateClientSettings } from "~/hooks/useSettings";
import { setAppearanceMode, setTheme } from "~/hooks/useTheme";
import { CLAUDE_PROVIDER, CODEX_PROVIDER, ENVIRONMENT_ID, installFakeEnvironment, threadWithHistory } from "../../test/fakeEnvironmentCalmer";
import { openApp } from "../../test/openApp";
import * as DateTime from "effect/DateTime";
vi.mock("~/environments/primary/auth", { spy: true });
vi.mock("~/state/environments", async (o) => ({ ...(await o()), usePullRequestsSupported: () => true, useIssuesSupported: () => true }));
vi.mock("~/components/sidebar/useUpdateEverything", () => ({ useUpdateEverything: () => ({ hasUpdates: true, summary: "Update everything", version: null, providerCount: 0, rows: [], machines: [], restarts: [], uncheckedProvidersNote: null }) }));
vi.mock("../../../../packages/client-runtime/src/connection/driver.ts", async (importOriginal) => {
  const [actual, { fakeDriver }, Layer] = await Promise.all([importOriginal(), import("../../test/fakeEnvironmentCalmer"), import("effect/Layer")]);
  return { ...actual, layer: Layer.succeed(actual.ConnectionDriver, fakeDriver) };
});
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];

it("folds the shelves", async () => {
  localStorage.clear();
  const past = DateTime.makeUnsafe("2026-03-17T19:12:28.000Z");
  const later = DateTime.makeUnsafe("2099-01-01T00:00:00.000Z");
  const list = (p, n, shell) => Array.from({ length: n }, (_, i) => ({ ...threadWithHistory(`${p}-${i}`, 1), title: `${p} thread ${i}`, shell }));
  const threads = [
    ...list("active", 6, {}),
    ...list("snoozed", 4, { snoozedAt: past, snoozedUntil: later }),
    ...list("settled", 60, { settledOverride: "settled", settledAt: past }),
  ];
  await using _fake = installFakeEnvironment(threads, { acceptCommands: true });
  await using _auth = vi.spyOn(primaryAuth, "resolveInitialServerAuthGateState").mockResolvedValue({ status: "authenticated" });
  await page.viewport(900, 900);
  await using app = await openApp(`/${ENVIRONMENT_ID}/active-0`);
  setTheme("calmer");
  setAppearanceMode("dark");
  await updateClientSettings({ boringSidebarEnabled: true });
  await wait(1500);
  const out = {};
  const head = (n) => $(`[data-sidebar-row="shelf:${n}"]`);
  const view = head("settled").closest('[data-slot="scroll-area-viewport"]');
  const toggle = async (n, name, shot) => {
    const frames = [];
    const t0 = performance.now();
    head(n).click();
    let done = false;
    const loop = () => {
      const ul = head("settled").closest("ul");
      const fades = [...ul.children].filter((li) => li.getAnimations().length > 0);
      const chevron = getComputedStyle(head(n).querySelector("svg:last-child")).rotate;
      frames.push([Math.round(performance.now() - t0), Math.round(head("snoozed").getBoundingClientRect().top), Math.round(head("settled").getBoundingClientRect().top), fades.length, [...ul.children].filter((li) => li.inert).length, chevron, Math.round(view.scrollTop)]);
      if (!done) requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
    await wait(700);
    done = true;
    out[name] = frames.filter((_, i) => i % 4 === 0 || i === frames.length - 1);
    if (shot) await page.screenshot({ path: `gallery/sh-${name}.png` });
  };
  await page.screenshot({ path: "gallery/sh-start.png" });
  await toggle("snoozed", "openSnoozed", true);
  await toggle("snoozed", "closeSnoozed");
  await toggle("settled", "openSettled", true);
  await toggle("settled", "closeSettled");
  await toggle("settled", "reopen");
  view.scrollTop = 99999;
  await wait(300);
  await toggle("snoozed", "openSnoozedScrolled", true);
  await page.viewport(900, 480);
  await wait(400);
  view.scrollTop = 0;
  await wait(200);
  await toggle("settled", "closeShort", true);
  await toggle("settled", "openShort", true);
  // A frozen frame part-way through, to look at.
  await page.viewport(900, 900);
  await wait(400);
  await toggle("settled", "x");
  head("settled").click();
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  for (const a of document.getAnimations()) { a.pause(); a.currentTime = 90; }
  await page.screenshot({ path: "gallery/sh-mid.png" });
  for (const a of document.getAnimations()) a.play();
  await commands.writeFile("src/calmer/gallery/cal-SHELF.json", JSON.stringify(out));
  expect(out.openSettled.some((f) => f[3] > 0)).toBe(true);
  expect(out.closeSettled.some((f) => f[4] > 0)).toBe(true);
});
