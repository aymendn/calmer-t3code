// @ts-nocheck
import { expect, it, vi } from "vite-plus/test";
import { commands, page, userEvent } from "vite-plus/test/browser";
import "~/index.css";
import "~/calmer/calmer.css";
import "~/calmer/calmerMotion";
import * as primaryAuth from "~/environments/primary/auth";
import { setAppearanceMode, setTheme } from "~/hooks/useTheme";
import { ENVIRONMENT_ID, installFakeEnvironment, threadWithHistory } from "../../test/fakeEnvironmentCalmer";
import { openApp } from "../../test/openApp";
vi.mock("~/environments/primary/auth", { spy: true });
vi.mock("../../../../packages/client-runtime/src/connection/driver.ts", async (importOriginal) => {
  const [actual, { fakeDriver }, Layer] = await Promise.all([importOriginal(), import("../../test/fakeEnvironmentCalmer"), import("effect/Layer")]);
  return { ...actual, layer: Layer.succeed(actual.ConnectionDriver, fakeDriver) };
});
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
/** Runs `act` and records, per frame, one element's opacity/scale/offset; also every animation that ran. */
async function record(selector, act, pseudo, ms = 900) {
  const frames = [];
  const names = new Set();
  const layout = new Set();
  let on = true;
  let prev = performance.now();
  let worst = 0;
  const tick = () => {
    const now = performance.now();
    worst = Math.max(worst, now - prev);
    prev = now;
    const el = document.querySelector(selector);
    if (el) {
      const s = getComputedStyle(el, pseudo);
      frames.push([Math.round(now - t0), +(+s.opacity).toFixed(3), s.scale, s.transform]);
    }
    for (const a of document.getAnimations()) {
      names.add(a.animationName ?? a.transitionProperty ?? a.id);
      for (const k of a.effect.getKeyframes()) for (const p of Object.keys(k)) if (/^(width|height|top|left|right|bottom|margin|padding)/.test(p)) layout.add(`${p}:${a.effect.target?.dataset?.slot ?? a.effect.target?.className}`.slice(0, 80));
    }
    if (on) requestAnimationFrame(tick);
  };
  const t0 = performance.now();
  requestAnimationFrame(tick);
  await act();
  await wait(ms);
  on = false;
  const distinct = (i) => new Set(frames.map((f) => String(f[i]))).size;
  return { opacities: distinct(1), scales: distinct(2), transforms: distinct(3), first: frames[0], worst: Math.round(worst), names: [...names], layout: [...layout], frames: frames.filter((_, i) => i % 3 === 0).slice(0, 14) };
}
it("moves everywhere", async () => {
  localStorage.clear();
  const threads = [{ ...threadWithHistory("one", 3), title: "One" }, { ...threadWithHistory("two", 3), title: "Two" }];
  await using _fake = installFakeEnvironment(threads, { acceptCommands: true });
  await using _auth = vi.spyOn(primaryAuth, "resolveInitialServerAuthGateState").mockResolvedValue({ status: "authenticated" });
  await page.viewport(1180, 760);
  await using app = await openApp(`/${ENVIRONMENT_ID}/one`);
  setTheme("calmer"); setAppearanceMode("dark");
  await wait(1500);
  const out = {}; const errs = []; const ce = console.error; console.error = (...a) => { if (/flushSync/.test(String(a[0]))) errs.push([Object.keys(out).at(-1), new Error().stack.split("\n").filter((l) => !/node_modules/.test(l)).slice(2, 7)]); ce(...a); }; out.errs = errs;
  const go = (to) => () => app.router.navigate({ to });
  out.settingsOpen = await record("[data-app-modal]", go("/settings/general"));
  await page.screenshot({ path: "gallery/m-settings.png" });
  const section = (p) => async () => document.querySelector(`[data-settings-section="${p}"]`).click();
  out.section = await record("[data-workspace-page] > :last-child", section("/settings/appearance"));
  out.navGlide = await record('[data-settings-section="/settings/keybindings"]', section("/settings/keybindings"), "::before");
  await section("/settings/appearance")(); await wait(90);
  await page.screenshot({ path: "gallery/m-settings-mid.png" });
  await wait(800);
  await page.screenshot({ path: "gallery/m-settings-appearance.png" });
  out.settingsClose = await record("[data-app-modal]", () => userEvent.keyboard("{Escape}"));
  out.pulls = await record('[data-slot="sidebar-inset"] > *', go("/pull-requests"));
  await page.screenshot({ path: "gallery/m-pulls.png" });
  out.issues = await record('[data-slot="sidebar-inset"] > *', go("/issues"));
  out.workflows = await record('[data-slot="sidebar-inset"] > *', go("/workflows"));
  await page.screenshot({ path: "gallery/m-workflows.png" });
  out.back = await record('[data-slot="sidebar-inset"] > *', go(`/${ENVIRONMENT_ID}/two`));
  out.fresh = await record(".cal-hero", go("/"));
  await page.screenshot({ path: "gallery/m-new.png" });
  out.thread = await record("[data-assistant-citation-viewport]", go(`/${ENVIRONMENT_ID}/one`));
  out.usage = await record("[data-app-modal]", go("/usage"));
  await page.screenshot({ path: "gallery/m-usage.png" });
  const seg = () => [...document.querySelectorAll('[data-app-modal] [data-slot="toggle-group"][data-variant="segmented"]')].at(-1)?.querySelectorAll('[data-variant="segmented"]');
  out.segments = seg()?.length ?? 0;
  if (out.segments) {
    const target = [...seg()].find((e) => !e.hasAttribute("data-pressed"));
    target.id = "seg";
    out.segment = await record("#seg", async () => target.click(), "::before");
    await page.screenshot({ path: "gallery/m-usage-2.png" });
  }
  await userEvent.keyboard("{Escape}"); await wait(500);
  out.palette = await record('[data-slot="command-dialog-popup"]', () => userEvent.keyboard("{Meta>}k{/Meta}"));
  await page.screenshot({ path: "gallery/m-palette.png" });
  await userEvent.keyboard("{Escape}"); await wait(400);
  // Every painted frame of a page's life, judged after rAF work: none may be opaque before it enters.
  const flashes = [];
  for (const to of ["/pull-requests", `/${ENVIRONMENT_ID}/one`, "/issues", `/${ENVIRONMENT_ID}/two`, "/workflows"]) {
    const seen = new WeakSet([document.querySelector('[data-slot="sidebar-inset"]')]);
    let on = true;
    const channel = new MessageChannel();
    channel.port1.onmessage = () => {
      const el = document.querySelector('[data-slot="sidebar-inset"]');
      if (el && !seen.has(el)) { seen.add(el); flashes.push([to, +getComputedStyle(el.firstElementChild).opacity]); }
    };
    const loop = () => { channel.port2.postMessage(0); if (on) requestAnimationFrame(loop); };
    loop();
    await app.router.navigate({ to });
    await wait(600);
    on = false;
  }
  out.flashes = flashes;
  await go(`/${ENVIRONMENT_ID}/one`)(); await wait(600);
  const card = document.querySelector('[data-slot="sidebar-inset"]');
  document.querySelector('button[aria-label="Settings"], a[aria-label="Settings"]')?.click();
  await wait(700);
  out.clickOpened = !!document.querySelector("[data-app-modal]");
  out.closeToThread = await record("[data-app-modal]", () => userEvent.keyboard("{Escape}"));
  out.sameCard = card === document.querySelector('[data-slot="sidebar-inset"]');
  // Rapid section changes: one highlight, one glide at a time.
  await go("/settings/general")(); await wait(500);
  for (const p of ["appearance", "chat", "keybindings", "voice", "general"]) { await section(`/settings/${p}`)(); await wait(60); }
  out.glides = document.getAnimations().filter((a) => a.id === "cal-pick").length;
  await wait(700);
  out.leftover = document.getAnimations().filter((a) => a.id === "cal-pick" || /^cal-/.test(a.animationName ?? "")).length;
  await commands.writeFile("src/calmer/gallery/cal-MOTION.json", JSON.stringify(out, null, 1));
  expect(flashes.length).toBeGreaterThan(4);
  for (const [to, opacity] of flashes) expect(opacity, to).toBeLessThan(0.5);
}, 90000);
