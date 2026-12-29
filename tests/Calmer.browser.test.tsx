import type * as Context from "effect/Context";
import { expect, it, vi } from "vite-plus/test";
import { commands, page, userEvent } from "vite-plus/test/browser";

import "~/index.css";
import "~/calmer/calmer.css";
import "~/calmer/calmerMotion";

import * as primaryAuth from "~/environments/primary/auth";
import { setAppearanceMode, setTheme } from "~/hooks/useTheme";
import {
  ENVIRONMENT_ID,
  installFakeEnvironment,
  threadWithHistory,
  type FakeDriver,
} from "../../test/fakeEnvironment";
import { openApp } from "../../test/openApp";

vi.mock("~/environments/primary/auth", { spy: true });

vi.mock("../../../../packages/client-runtime/src/connection/driver.ts", async (importOriginal) => {
  const [actual, { fakeDriver }, Layer] = await Promise.all([
    importOriginal<{ readonly ConnectionDriver: Context.Key<unknown, FakeDriver> }>(),
    import("../../test/fakeEnvironment"),
    import("effect/Layer"),
  ]);
  return { ...actual, layer: Layer.succeed(actual.ConnectionDriver, fakeDriver) };
});

const first = threadWithHistory("search-first", 2);
const second = threadWithHistory("search-second", 2);

const $ = (selector: string) => document.querySelector<HTMLElement>(selector)!;
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function sample(read: () => number[], ms = 520) {
  const rows: number[][] = [];
  const start = performance.now();
  while (performance.now() - start < ms) {
    await new Promise(requestAnimationFrame);
    rows.push([Math.round(performance.now() - start), ...read().map((n) => Math.round(n * 10) / 10)]);
  }
  return rows;
}
const freeze = (ms: number) => {
  const all = document.getAnimations();
  for (const a of all) {
    a.pause();
    a.currentTime = ms;
  }
  return () => all.forEach((a) => a.play());
};
const shot = (name: string) => page.screenshot({ path: `gallery/cal-${name}.png` });

it("moves the shell the way OpenCode does", async () => {
  localStorage.clear();
  await using _fake = installFakeEnvironment([first, second]);
  await using _auth = vi
    .spyOn(primaryAuth, "resolveInitialServerAuthGateState")
    .mockResolvedValue({ status: "authenticated" });
  await page.viewport(1320, 840);
  await using screen = await openApp(`/${ENVIRONMENT_ID}/${second.id}`);
  await expect.element(page.getByText("search-second: question 0")).toBeVisible();
  setTheme("calmer");
  setAppearanceMode("dark");
  await wait(900);
  expect($('[data-slot="sidebar-wrapper"]').dataset.panelAnimations).toBe("true");
  await shot("dark");

  const pill = $(".cal-sidebar-selection");
  let entered = false;
  document.addEventListener("animationstart", (e) => { entered ||= e.animationName === "cal-view-enter"; });
  await page.getByText("Thread search-first").first().click();
  const glide = await sample(() => {
    return [pill.getBoundingClientRect().top];
  });
  expect(entered).toBe(true);
  await commands.writeFile("src/calmer/gallery/cal-PILL.json", JSON.stringify(glide.filter((_, i) => i % 3 === 0)));
  expect(new Set(glide.map((r) => r[1])).size).toBeGreaterThan(5);

  await wait(900);
  const users = document.querySelectorAll<HTMLElement>('[data-message-role="user"]');
  const lastUser = users[users.length - 1]!;
  const arriving = lastUser.cloneNode(true) as HTMLElement;
  arriving.dataset.timelineRowId = "arriving";
  lastUser.parentElement!.append(arriving);
  await wait(30);
  expect(arriving.getAnimations({ subtree: true }).map((a) => (a as CSSAnimation).animationName)).not.toContain("cal-arrive");
  arriving.remove();

  const edges = () => [
    $('[data-slot="sidebar-container"]').getBoundingClientRect().right,
    $("[data-chat-column]").getBoundingClientRect().left,
    $("[data-sidebar-control]").getBoundingClientRect().left,
    $("[data-chat-column]").getBoundingClientRect().right,
  ];
  $('[data-slot="sidebar-trigger"]').click();
  const side = await sample(edges);
  await commands.writeFile("src/calmer/gallery/cal-SIDE.json", JSON.stringify(side.filter((_, i) => i % 3 === 0)));
  await shot("collapsed");

  const move = (x: number) =>
    document.dispatchEvent(new PointerEvent("pointermove", { clientX: x, clientY: 200, pointerType: "mouse", bubbles: true }));
  move(2);
  await wait(500);
  expect($('[data-slot="sidebar"]').hasAttribute("inert")).toBe(false);
  await shot("peek");
  move(700);
  await wait(700);
  expect($('[data-slot="sidebar"]').hasAttribute("inert")).toBe(true);
  $('[data-slot="sidebar-trigger"]').click();
  await wait(600);

  // A live drag: the toggle and the selection stay on the sidebar's edge at every step.
  const rail = $('[data-slot="sidebar-rail"]');
  const at = rail.getBoundingClientRect().left + 8;
  const fire = (type: string, x: number) =>
    rail.dispatchEvent(new PointerEvent(type, { pointerId: 1, pointerType: "mouse", isPrimary: true, button: 0, buttons: type === "pointerup" ? 0 : 1, clientX: x, clientY: 400, bubbles: true }));
  rail.setPointerCapture = () => {};
  rail.releasePointerCapture = () => {};
  rail.hasPointerCapture = () => true;
  const drag: number[][] = [];
  const read = () => {
    const edge = $('[data-slot="sidebar-container"]').getBoundingClientRect().right;
    const p = $(".cal-sidebar-selection").getBoundingClientRect();
    return [edge, edge - $("[data-sidebar-control]").getBoundingClientRect().right, edge - p.right];
  };
  drag.push(read());
  fire("pointerdown", at);
  for (const dx of [20, 60, 110, 70, 30]) {
    fire("pointermove", at + dx);
    await wait(40);
    drag.push(read());
  }
  await shot("drag");
  fire("pointerup", at + 30);
  await wait(500);
  drag.push(read());
  await commands.writeFile("src/calmer/gallery/cal-DRAG.json", JSON.stringify(drag));
  expect(new Set(drag.map((r) => Math.round(r[0]!))).size).toBeGreaterThan(3);
  for (const r of drag) {
    expect(Math.abs(r[1]! - drag[0]![1]!)).toBeLessThan(1);
    expect(Math.abs(r[2]! - drag[0]![2]!)).toBeLessThan(1);
  }
  expect(getComputedStyle($('[data-slot="sidebar-inner"]')).backgroundImage).toBe("none");
  expect(getComputedStyle($('[data-slot="sidebar-inner"]')).backgroundColor).toBe(getComputedStyle($('[data-slot="sidebar-wrapper"]')).backgroundColor);
  expect(getComputedStyle($(".cal-nav-row")).fontFamily).toMatch(/^"?Inter/);
  expect(getComputedStyle($(".chat-markdown")).fontFamily).toMatch(/^-apple-system/);
  expect(getComputedStyle($('[data-slot="composer-host"] [contenteditable]')).fontFamily).toMatch(/^-apple-system/);

  $("[data-right-panel-toggle]").click();
  await wait(30);
  const resume = freeze(110);
  await shot("panel-mid");
  resume();
  await wait(700);
  await shot("panel");
  const panel = () => [
    $("[data-chat-column]").getBoundingClientRect().right,
    $('[data-preview-panel-mode="inline"]')?.getBoundingClientRect().left ?? 0,
  ];
  $("[data-right-panel-toggle]").click();
  const close = await sample(panel);
  await commands.writeFile("src/calmer/gallery/cal-PANEL.json", JSON.stringify(close.filter((_, i) => i % 3 === 0)));

  $(".cal-switch").click();
  const pop = await sample(() => {
    const el = $(`[data-slot="menu-popup"]`);
    return el ? [Number(getComputedStyle(el).scale) * 100, Number(getComputedStyle(el).opacity) * 100] : [0, 0];
  }, 400);
  await commands.writeFile("src/calmer/gallery/cal-POP.json", JSON.stringify(pop));
  await shot("profiles");
  await userEvent.keyboard("{Escape}");
  setAppearanceMode("light");
  await wait(500);
  await shot("light");
  setAppearanceMode("dark");
  await page.viewport(1000, 700);
  await screen.router.navigate({ to: "/settings/appearance" });
  await wait(900);
  await shot("settings");

  const key = "t3code:client-settings:v1";
  localStorage.setItem(key, JSON.stringify({ panelAnimationDurationMs: 0, other: 1 }));
  localStorage.removeItem("calmer:motion-default");
  // @ts-expect-error a second copy of the module, as on the next page load
  await import("./calmerMotion?again");
  expect(JSON.parse(localStorage.getItem(key)!)).toEqual({ panelAnimationDurationMs: 400, other: 1 });
}, 60000);
