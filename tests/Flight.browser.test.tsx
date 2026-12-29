// @ts-nocheck
import { useState } from "react";
import { expect, it, vi } from "vite-plus/test";
import { commands, page, userEvent } from "vite-plus/test/browser";
import "~/index.css";
import "~/calmer/calmer.css";
import * as primaryAuth from "~/environments/primary/auth";
import { setAppearanceMode, setTheme } from "~/hooks/useTheme";
import { render } from "../../test/render";
import { ExpandedImageDialog } from "../components/chat/ExpandedImageDialog";
import { CommandOverlayPopup } from "../components/ui/command";
import { ENVIRONMENT_ID, installFakeEnvironment, threadWithHistory } from "../../test/fakeEnvironmentCalmer";
import { showContextMenuFallback } from "../contextMenuFallback";
import { openApp } from "../../test/openApp";
vi.mock("~/environments/primary/auth", { spy: true });
vi.mock("../../../../packages/client-runtime/src/connection/driver.ts", async (importOriginal) => {
  const [actual, { fakeDriver }, Layer] = await Promise.all([importOriginal(), import("../../test/fakeEnvironmentCalmer"), import("effect/Layer")]);
  return { ...actual, layer: Layer.succeed(actual.ConnectionDriver, fakeDriver) };
});
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
function picture(hue, w = 1200, h = 750) {
  const c = document.createElement("canvas"); c.width = w; c.height = h;
  const x = c.getContext("2d"); const g = x.createLinearGradient(0, 0, w, h);
  g.addColorStop(0, `hsl(${hue} 70% 60%)`); g.addColorStop(1, `hsl(${hue + 80} 70% 35%)`);
  x.fillStyle = g; x.fillRect(0, 0, w, h); x.fillStyle = "#fff"; x.font = "160px sans-serif"; x.fillText("Calmer", 330, 420);
  return c.toDataURL();
}
async function sample(find, act, ms = 550) {
  const frames = []; let on = true; const t0 = performance.now(); let prev = t0, worst = 0;
  const tick = () => { const n = performance.now(); worst = Math.max(worst, n - prev); prev = n;
    const e = find(); if (e) { const r = e.getBoundingClientRect(); const s = getComputedStyle(e); frames.push([Math.round(n - t0), Math.round(r.left), Math.round(r.top), Math.round(r.width), +(+s.opacity).toFixed(2), s.scale, s.translate]); }
    if (on) requestAnimationFrame(tick); };
  requestAnimationFrame(tick); await act(); await wait(ms); on = false;
  return { worst: Math.round(worst), n: frames.length, distinct: new Set(frames.map((f) => f.slice(1).join())).size, first: frames[0], last: frames.at(-1), frames: frames.filter((_, i) => i % 3 === 0).slice(0, 9) };
}
const out = {};
it("flies images", async () => {
  await page.viewport(1180, 760); setTheme("calmer"); setAppearanceMode("dark");
  const images = [picture(210), picture(330)].map((src, i) => ({ src, name: `shot-${i}.png`, mimeType: "image/png" }));
  function Host() {
    const [index, setIndex] = useState(null);
    return <div style={{ padding: 40, display: "flex", gap: 12 }}>
      {images.map((im, i) => <button key={i} id={`t${i}`} onClick={() => setIndex(i)} className="overflow-hidden rounded-xl" style={{ width: 120, height: 120, marginTop: 420 }}><img src={im.src} className="size-full object-cover" /></button>)}
      {index !== null && <ExpandedImageDialog preview={{ images, index }} onClose={() => setIndex(null)} />}
    </div>;
  }
  await using _s = await render(<Host />, { router: false });
  await wait(300);
  const box = (s) => { const r = document.querySelector(s).getBoundingClientRect(); return [r.left, r.top, r.width].map(Math.round); };
  out.thumb0 = box("#t0"); out.thumb1 = box("#t1");
  const view = () => document.querySelector("[data-cal-flight] [data-cal-shown]");
  out.open = await sample(view, async () => document.querySelector("#t0").click());
  await page.screenshot({ path: "gallery/f-open.png" });
  out.next = await sample(view, async () => document.querySelector('[aria-label="Next media"]').click());
  out.close = await sample(() => document.querySelector("[data-cal-ghost] [role=region]"), async () => { document.querySelector('[aria-label="Close image preview"]').click(); out.focusBack = document.activeElement?.id; });
  out.left = [document.querySelectorAll("[data-cal-ghost],[data-cal-flight]").length, document.getAnimations().length, getComputedStyle(document.querySelector("#t1 img")).opacity];
  // Frozen midway, to look at.
  document.querySelector("#t0").focus(); document.querySelector("#t0").click();
  await vi.waitFor(() => expect(view()).toBeTruthy());
  const freeze = (t) => document.getAnimations().forEach((a) => { a.pause(); a.currentTime = t; });
  for (const t of [1, 50, 110]) { freeze(t); await page.screenshot({ path: `gallery/f-in-${t}.png` }); }
  document.getAnimations().forEach((a) => a.finish()); await wait(50);
  document.querySelector('[aria-label="Close image preview"]').click();
  for (const t of [50, 265]) { freeze(t); await page.screenshot({ path: `gallery/f-out-${t}.png` }); }
  document.getAnimations().forEach((a) => a.finish()); await wait(80);
  out.leftAfter = document.querySelectorAll("[data-cal-ghost]").length;
  await commands.writeFile("src/calmer/gallery/cal-FLIGHT.json", JSON.stringify(out));
});
it("animates popups", async () => {
  const p = {};
  {
    await using _s = await render(<CommandOverlayPopup>hello</CommandOverlayPopup>, { router: false });
    p.overlay = getComputedStyle(document.querySelector('[data-slot="command-overlay-popup"]')).opacity;
  }
  localStorage.clear();
  await using _fake = installFakeEnvironment([{ ...threadWithHistory("one", 3), title: "One" }], { acceptCommands: true });
  await using _auth = vi.spyOn(primaryAuth, "resolveInitialServerAuthGateState").mockResolvedValue({ status: "authenticated" });
  await page.viewport(1500, 800);
  await using app = await openApp(`/${ENVIRONMENT_ID}/one`);
  setTheme("calmer"); setAppearanceMode("dark"); await wait(1500);
  const q = (s) => () => document.querySelector(s);
  document.querySelector('[contenteditable="true"]').focus();
  p.slash = await sample(q('[data-composer-drawer-layer="true"]'), () => userEvent.keyboard("/"));
  await page.screenshot({ path: "gallery/f-slash.png" });
  await userEvent.keyboard("{Backspace}"); await wait(200);
  p.context = await sample(q('[data-context-menu="true"]'), async () => { showContextMenuFallback([{ id: "a", label: "Rename" }, { id: "b", label: "Archive" }, { id: "c", label: "Copy link" }], { x: 100, y: 780 }); });
  await page.screenshot({ path: "gallery/f-context.png" });
  await userEvent.keyboard("{Escape}");
  const det = [...document.querySelectorAll("button")].find((b) => /details/i.test(b.getAttribute("aria-label") ?? ""));
  p.det = det?.getAttribute("aria-label");
  p.details = await sample(q('[data-thread-details-panel="inline"]'), async () => det?.click());
  await page.screenshot({ path: "gallery/f-details.png" });
  const text = document.querySelector("[data-assistant-citation-source] p, [data-assistant-citation-source]");
  p.toolbar = await sample(q("[data-assistant-selection-menu]"), async () => { await userEvent.tripleClick(text); });
  await commands.writeFile("src/calmer/gallery/cal-POPUPS.json", JSON.stringify(p));
}, 60000);
