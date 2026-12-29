// @ts-nocheck
import { expect, it, vi } from "vite-plus/test";
import { commands, page, userEvent } from "vite-plus/test/browser";
import "~/index.css";
import "~/calmer/calmer.css";
import "~/calmer/calmerMotion";
import * as primaryAuth from "~/environments/primary/auth";
import { updateClientSettings } from "~/hooks/useSettings";
import { setAppearanceMode, setTheme } from "~/hooks/useTheme";
import { useUiStateStore } from "~/uiStateStore";
import { ENVIRONMENT_ID, installFakeEnvironment, threadWithHistory } from "../../test/fakeEnvironmentCalmer";
import { openApp } from "../../test/openApp";
import { saveProfiles, useProfiles } from "./profilePages";
vi.mock("~/environments/primary/auth", { spy: true });
vi.mock("../../../../packages/client-runtime/src/connection/driver.ts", async (importOriginal) => {
  const [actual, { fakeDriver }, Layer] = await Promise.all([importOriginal(), import("../../test/fakeEnvironmentCalmer"), import("effect/Layer")]);
  return { ...actual, layer: Layer.succeed(actual.ConnectionDriver, fakeDriver) };
});
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];

it("turns profiles", async () => {
  const names = ["alpha-api", "alpha-web", "beta-notes", "gamma-lab"];
  const calmerProjects = names.map((n) => ({ id: `project-${n}`, title: n, workspaceRoot: `/workspace/${n}` }));
  const threads = names.flatMap((n) =>
    Array.from({ length: n === "gamma-lab" ? 3 : 5 }, (_, i) => ({
      ...threadWithHistory(`${n}-${i}`, 2),
      title: `${n} task ${i}`,
      shell: { projectId: `project-${n}` },
    })),
  );
  await using _fake = installFakeEnvironment(threads, { acceptCommands: true, extraProjects: calmerProjects });
  await using _auth = vi.spyOn(primaryAuth, "resolveInitialServerAuthGateState").mockResolvedValue({ status: "authenticated" });
  await page.viewport(1000, 560);
  await using app = await openApp(`/${ENVIRONMENT_ID}/alpha-api-0`);
  setTheme("calmer");
  setAppearanceMode("dark");
  await wait(1200);
  await updateClientSettings({ boringSidebarEnabled: true });
  await wait(700);
  const out = {};
  const shot = (n) => page.screenshot({ path: `gallery/pf-${n}.png` });
  const scope = () => useUiStateStore.getState().sidebarProjectScopeKeys.length;
  const title = () => $("[data-cal-profile-title]").textContent;
  const dialogButton = (n) => $$("[role=dialog] button").find((e) => e.textContent.startsWith(n));
  await shot("start");

  const make = async (name, projects, look) => {
    $(".cal-strip-add").click();
    await vi.waitFor(() => expect($('[aria-label="Profile name"]')).toBeTruthy(), 8000);
    await wait(400);
    await page.getByLabelText("Profile name").fill(name);
    for (const p of projects) $$(".cal-editor-projects button").find((b) => b.textContent.includes(p)).click();
    await wait(200);
    if (look) {
      await shot("editor");
      $(".cal-editor-icon").click();
      await wait(900);
      await shot("picker");
      const pop = () => $(".cal-icons");
      const inPop = (t) => [...pop().querySelectorAll("button")].find((b) => b.textContent === t);
      pop().querySelector('[aria-label="Green"]')?.click();
      await wait(150);
      out.colorKeepsOpen = !!pop();
      await userEvent.type(page.getByLabelText("Search icons and emoji"), "rocket");
      await wait(200);
      await shot("search");
      inPop("Emoji").click();
      await wait(200);
      await shot("emoji");
      await userEvent.keyboard("{Escape}");
      await wait(400);
      out.escape = [!!pop(), !!$('[aria-label="Profile name"]')];
      $(".cal-editor-icon").click();
      await wait(400);
      await userEvent.type(page.getByLabelText("Search icons and emoji"), "mobile");
      await userEvent.keyboard("{Enter}");
      await wait(400);
      out.picked = [!!pop(), $(".cal-editor-icon").textContent, !!$('[aria-label="Profile name"]')];
      await shot("picked");
    }
    dialogButton("Create").click();
    await wait(1100);
  };
  await make("Work", ["alpha-api", "alpha-web"], true);
  out.created = [title(), scope(), $$("[data-project-folder]").map((e) => e.textContent)];
  await shot("work");
  await make("Notes", ["beta-notes"], false);
  out.second = [title(), scope()];

  // Swipes as trackpad wheel events: a push, then momentum.
  const root = $("[data-app-sidebar]");
  const live = () => $('[data-slot="scroll-area-viewport"]:not([data-cal-ghost]):has([data-slot="sidebar-content"])');
  const x = (e) => Math.round(new DOMMatrixReadOnly(getComputedStyle(e).transform).e);
  const wheel = (dx, dy = 0) =>
    live().firstElementChild.dispatchEvent(new WheelEvent("wheel", { bubbles: true, cancelable: true, deltaX: dx, deltaY: dy }));
  const swipe = async (deltas, gap = 12) => {
    for (const d of deltas) {
      wheel(d, 0.5);
      await wait(gap);
    }
  };
  const watch = async (act, ms = 700) => {
    const f = [];
    let on = true;
    let worst = 0;
    const t0 = performance.now();
    let prev = t0;
    const tick = () => {
      const n = performance.now();
      worst = Math.max(worst, n - prev);
      prev = n;
      const g = $('[data-cal-ghost][data-slot="scroll-area-viewport"]');
      f.push([Math.round(n - t0), x(live()), g ? x(g) : null, x($(".cal-strip-pill"))]);
      if (on) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
    await act();
    await wait(ms);
    on = false;
    return { worst: Math.round(worst), frames: f.filter((_, i) => i % 3 === 0).slice(0, 24).join(" | ") };
  };
  const flick = (s) => [4, 9, 14, 18, 20, 16, 14.5, 13, 11.7, 10.5, 9.5, 8.5, 7.7, 6.9, 6.2, 5.6, 5, 4].map((d) => d * s);
  const before = title();
  out.swipe = await watch(() => swipe(flick(-1)));
  out.swipeTo = [before, title(), root.hasAttribute("data-cal-paging")];
  out.click = await watch(async () => $$(".cal-strip button")[1].click());
  out.clickTo = [title(), scope(), $$("[data-cal-ghost]").length, root.hasAttribute("data-cal-paging")];

  const icon = (i) => $$(".cal-strip button")[i];
  for (const i of [0, 1, 2, 0]) {
    icon(i).click();
    await wait(60);
  }
  await wait(800);
  out.rapid = [title(), scope(), $$("[data-cal-ghost]").length, live().style.transform, x($(".cal-strip-pill"))];

  // A picture halfway through a turn.
  icon(1).click();
  document.getAnimations().forEach((a) => {
    a.pause();
    a.currentTime = 70;
  });
  await shot("mid");
  document.getAnimations().forEach((a) => a.play());
  await wait(800);

  icon(2).click();
  await wait(700);
  await app.router.navigate({ to: `/${ENVIRONMENT_ID}/alpha-web-1` });
  await wait(700);
  out.reveal = [title(), scope()];
  await app.router.navigate({ to: `/${ENVIRONMENT_ID}/gamma-lab-1` });
  await wait(700);
  out.revealNone = [title(), scope()];

  icon(1).dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true, clientX: 60, clientY: 400 }));
  await wait(300);
  out.context = $("[data-context-menu]")?.textContent;
  await userEvent.keyboard("{Escape}");
  window.dispatchEvent(new KeyboardEvent("keydown", { ctrlKey: true, code: "Digit2", key: "2", bubbles: true }));
  await wait(700);
  out.key = title();
  icon(1).click();
  await wait(700);
  $(".cal-switch").click();
  await wait(300);
  await shot("menu");
  await userEvent.keyboard("{Escape}");
  await wait(300);
  icon(1).dispatchEvent(new MouseEvent("dblclick", { bubbles: true }));
  await wait(700);
  await shot("edit");
  dialogButton("Delete").click();
  await wait(100);
  dialogButton("Delete").click();
  await wait(900);
  out.deleted = [title(), useProfiles.getState().profiles.map((p) => p.name), scope()];

  const emojis = ["🚀", "🎨", "📚", "🧪", "🏠", "🎮", "🌱", "🔥", "🎧", "🧠", "🛒"];
  saveProfiles(emojis.map((emoji, i) => ({ id: `m${i}`, name: `Many ${i}`, icon: { kind: "emoji", emoji }, keys: [] })));
  await wait(300);
  icon(5).click();
  await wait(700);
  await shot("many");
  out.many = [title(), $(".cal-strip").hasAttribute("data-dots")];
  await commands.writeFile("src/calmer/gallery/cal-PROFILES.json", JSON.stringify(out, null, 1));
}, 90000);
