// @ts-nocheck
import { expect, it } from "vite-plus/test";
import { commands, page } from "vite-plus/test/browser";
import { createRef } from "react";
import "~/index.css";
import "~/calmer/calmer.css";
import "~/calmer/calmerMotion";
import { render } from "../../test/render";
import { setAppearanceMode, setTheme } from "~/hooks/useTheme";
import { MessagesTimeline } from "~/components/chat/MessagesTimeline";
const AT = "2026-03-17T19:12:28.000Z";
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const msg = (id, role, text, runId = null) => ({ id: `entry-${id}`, kind: "message", createdAt: AT, message: { id, role, text, runId, createdAt: AT, updatedAt: AT, streaming: false } });
const work = (id, runId, n) => ({ id, kind: "work", createdAt: AT, entry: { id, createdAt: AT, runId, label: `Ran command ${id}`, tone: "tool", itemType: "command_execution", command: `echo ${id}`, detail: Array.from({ length: n }, (_, i) => `out ${id} ${i}`).join("\n") } });
const turn = (r, tail) => [msg(`u${r}`, "user", `Question ${r}`, r), msg(`i${r}`, "assistant", `Interim ${r}`, r), work(`${r}a`, r, 5), work(`${r}b`, r, 5), work(`${r}c`, r, 5), msg(`m${r}`, "assistant", `Middle ${r}`, r), work(`${r}d`, r, 5), work(`${r}e`, r, 5), msg(`f${r}`, "assistant", `Final ${r}\n\n` + "Reply text here.\n\n".repeat(tail), r)];
const props = () => ({ isWorking: false, listRef: createRef(), latestRun: null, turnDiffSummaries: [], runs: [], routeThreadKey: `environment-local:t-${Math.random()}`, onOpenThread() {}, onForkFromRun: async () => {}, supportsConversationRollback: false, onRevertToTurnCount() {}, isRevertingCheckpoint: false, onImageExpand() {}, activeThreadEnvironmentId: "environment-local", timestampFormat: "locale", resolvedTheme: "dark", anchorMessageId: null, onAnchorReady() {}, onAnchorSizeChanged() {}, contentInsetEndAdjustment: 0, emptyPlaceholderInset: 0, liveFollowEnabled: true, onIsAtEndChange() {} });
const out = {};
async function run(name, trigger, watch) {
  const frames = []; let on = true; const t0 = performance.now();
  const ch = new MessageChannel();
  const list = () => [...document.querySelectorAll(".messages-timeline-row-frame, .cal-fold-layer > *, [data-tool-group-scroll] .min-h-7 > *")];
  ch.port1.onmessage = () => {
    const row = { t: Math.round(performance.now() - t0) };
    for (const w of watch) row[w] = list().filter((e) => e.textContent.trim().startsWith(w)).map((e) => { const r = e.getBoundingClientRect(); const s = getComputedStyle(e); return `${e.closest(".cal-fold-layer") ? "G" : ""}${Math.round(r.top)}+${Math.round(r.height)}/${(+s.opacity).toFixed(2)}${s.clipPath === "none" ? "" : s.clipPath.replace(/-100px|inset/g, "")}`; }).filter((s) => !/-\d{4,}/.test(s));
    frames.push(row);
  };
  const loop = () => { ch.port2.postMessage(0); if (on) requestAnimationFrame(loop); };
  const el = trigger(); if (!el) { out[name] = "NO TRIGGER"; return; }
  loop(); await wait(40); el.click(); await wait(500); on = false; await wait(30);
  out[name] = frames.filter((f, i) => i === 0 || JSON.stringify({ ...f, t: 0 }) !== JSON.stringify({ ...frames[i - 1], t: 0 }));
  out[name + "Left"] = [document.querySelectorAll(".cal-fold-layer").length, document.getAnimations().filter((a) => a.id === "cal-chat-fold").length];
  // Undo, then once more in slow motion for a picture midway, then back.
}
async function shot(name, trigger) {
  document.documentElement.style.setProperty("--cal-fold", "6000ms");
  trigger().click(); await wait(700);
  out["dump-" + name] = [...document.querySelectorAll(".messages-timeline-row-frame, .cal-fold-layer > *")].map((e) => { const c = e.parentElement; const r = e.getBoundingClientRect(); const s = getComputedStyle(e); return [e.textContent.slice(0, 14), Math.round(r.top), Math.round(r.height), s.opacity, s.clipPath, s.transform, getComputedStyle(c).overflow, getComputedStyle(c).contain, getComputedStyle(c).opacity, Math.round(c.getBoundingClientRect().top)].join(" | "); });
  const sc = document.querySelector(".messages-timeline-scroll"); let n = document.querySelector(".messages-timeline-row-frame"); out["chain-" + name] = [];
  while (n && n !== sc.parentElement) { const r = n.getBoundingClientRect(); const s = getComputedStyle(n); out["chain-" + name].push([n.className, Math.round(r.top), Math.round(r.height), s.overflow, s.contain, s.clipPath].join(" | ")); n = n.parentElement; }
  await page.screenshot({ path: `gallery/fold-${name}.png` });
  document.documentElement.style.removeProperty("--cal-fold");
}
it("never shows a closing copy again", async () => {
  setTheme("calmer"); setAppearanceMode("dark");
  await page.viewport(900, 700);
  const container = document.createElement("div");
  container.style.cssText = "height:680px;width:880px;display:flex;flex-direction:column;";
  await using s = await render(<MessagesTimeline {...props()} timelineEntries={[...turn("r1", 1), ...turn("r2", 1)]} />, { container });
  await wait(800);
  const b = () => [...document.querySelectorAll(".messages-timeline-scroll [aria-expanded]")].find((e) => /^Worked/.test(e.textContent));
  const real = window.setTimeout;
  const seen = [];
  for (let n = 0; n < 6; n++) {
    b().click(); await wait(500);
    // Every timer 50ms late, as on a busy page.
    window.setTimeout = (f, ms, ...a) => real(f, (ms ?? 0) + 50, ...a);
    b().click();
    const t0 = performance.now(); const row = [];
    while (performance.now() - t0 < 450) {
      await new Promise((r) => requestAnimationFrame(r));
      const g = [...document.querySelectorAll(".cal-fold-layer > *")];
      if (g.length) row.push(Math.max(...g.map((e) => +getComputedStyle(e).opacity)));
    }
    window.setTimeout = real;
    seen.push(row);
  }
  console.log("TAILS " + JSON.stringify(seen.map((r) => r.slice(-6).map((x) => +x.toFixed(2)))));
  for (const row of seen) { expect(row.length).toBeGreaterThan(5); for (let i = 1; i < row.length; i++) expect(row[i]).toBeLessThanOrEqual(row[i - 1] + 0.05); }
}, 60000);
it("folds", async () => {
  setTheme("calmer"); setAppearanceMode("dark");
  await page.viewport(900, 700);
  const container = document.createElement("div");
  container.style.cssText = "height:680px;width:880px;display:flex;flex-direction:column;";
  await using s = await render(<MessagesTimeline {...props()} timelineEntries={[...turn("r1", 1), ...turn("r2", 1)]} />, { container });
  await wait(800);
  const btn = (re, i = 0) => () => [...document.querySelectorAll(".messages-timeline-scroll [aria-expanded]")].filter((b) => !b.closest(".cal-fold-layer") && re.test(b.textContent))[i];
  out.buttons = [...document.querySelectorAll("[aria-expanded]")].map((b) => b.textContent);
  const W = ["Worked", "Interim r1", "Ran 3", "echo r1a", "Middle r1", "Final r1", "Question r2"];
  await run("turnOpen", btn(/^Worked/), W);
  out.buttons2 = [...document.querySelectorAll("[aria-expanded]")].map((b) => b.textContent);
  await page.screenshot({ path: "gallery/fold-open.png" });
  await run("groupOpen", btn(/^Ran 3/), W);
  const E = ["echo r1a", "echo r1b", "echo r1c", "Middle r1", "Final r1"];
  out.buttons3 = [...document.querySelectorAll("[aria-expanded]")].map((b) => b.textContent.slice(0, 40));
  const e1 = () => document.querySelectorAll("[data-tool-group-scroll] [aria-expanded]")[0];
  await run("entryOpen", e1, E);
  await page.screenshot({ path: "gallery/fold-entry.png" });
  await run("entryClose", e1, E);
  await shot("entry-open-mid", e1); await wait(100);
  e1().click(); await wait(600);
  e1().click(); await wait(600);
  await shot("entry-close-mid", e1);
  await wait(6000);
  await run("groupClose", btn(/^Ran 3/), W);
  await shot("group-open-mid", btn(/^Ran 3/)); await wait(6000);
  await shot("group-close-mid", btn(/^Ran 3/)); await wait(6000);
  await run("turnClose", btn(/^Worked/), W);
  document.querySelector(".messages-timeline-scroll").scrollTop = 1e6; await wait(500);
  await run("endOpen", btn(/^Worked/, 1), ["Question r2", "Worked", "Ran 3", "Final r2"]);
  await run("endClose", btn(/^Worked/, 1), ["Question r2", "Worked", "Ran 3", "Final r2"]);
  // Interrupted: closed again 90ms into opening.
  await run("interrupt", () => ({ click() { const b = btn(/^Worked/); b().click(); setTimeout(() => b().click(), 90); } }), ["Question r1", "Ran 3", "Final r1", "Worked"]);
  // A turn taller than the screen, closed from its top and opened again.
  const long = Array.from({ length: 30 }, (_, i) => [msg(`L${i}`, "assistant", `Step ${i}\n\nMore words.`, "r9"), work(`w${i}a`, "r9", 3), work(`w${i}b`, "r9", 3)]).flat();
  await s.rerender(<MessagesTimeline {...props()} timelineEntries={[...turn("r1", 1), msg("u9", "user", "Question r9", "r9"), ...long, msg("f9", "assistant", "Final r9", "r9"), ...turn("r2", 30)]} />); await wait(900);
  document.querySelector(".messages-timeline-scroll").scrollTop = 0; await wait(500);
  const Q = ["Question r9", "Final r9", "Step 0", "Ran 2", "Question r2"];
  await run("longOpen", btn(/^Worked/, 1), Q);
  await run("longClose", btn(/^Worked/, 1), Q);
  await commands.writeFile("src/calmer/gallery/cal-FOLD.json", JSON.stringify(out));
  expect(1).toBe(1);
}, 90000);
