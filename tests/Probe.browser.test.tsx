// @ts-nocheck
import { expect, it, vi } from "vite-plus/test";
import { commands, page, userEvent } from "vite-plus/test/browser";
import "~/index.css";
import "~/calmer/calmer.css";
import "~/calmer/calmerMotion";
import * as primaryAuth from "~/environments/primary/auth";
import { __setClientSettingsForTests } from "~/hooks/useSettings";
import { DEFAULT_CLIENT_SETTINGS } from "@t3tools/contracts/settings";
import { setAppearanceMode, setTheme } from "~/hooks/useTheme";
import { ENVIRONMENT_ID, installFakeEnvironment, threadWithHistory } from "../../test/fakeEnvironmentCalmer";
import { openApp } from "../../test/openApp";
vi.mock("~/environments/primary/auth", { spy: true });
vi.mock("~/env", () => ({ isElectron: true }));
vi.mock("../components/sidebar/SidebarUsageRings", () => ({
  useUsageItems: (onClick) => ({ combined: null, usage: ["Codex", "Claude", "Gemini"].map((l, i) => ({ key: l, label: `${l} usage`, detail: "62% left", yields: i, onClick, icon: <svg viewBox="0 0 24 24" className="size-4"><circle cx="12" cy="12" r="10" fill="none" stroke="currentColor" strokeWidth="2" /></svg> })) }),
}));
vi.mock("../../../../packages/client-runtime/src/connection/driver.ts", async (importOriginal) => {
  const [actual, { fakeDriver }, Layer] = await Promise.all([importOriginal(), import("../../test/fakeEnvironmentCalmer"), import("effect/Layer")]);
  return { ...actual, layer: Layer.succeed(actual.ConnectionDriver, fakeDriver) };
});
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const box = (e) => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.width, r.height].map(Math.round); };
const rows = () => [...document.querySelectorAll("[data-app-sidebar] [data-sidebar-row]")].map(box);
it("fits a desktop window", async () => {
  localStorage.clear();
  const t = (id, title) => ({ ...threadWithHistory(id, 3), title });
  await using _fake = installFakeEnvironment([t("one", "Revisit unresolved complaints"), t("two", "Custom frontend direction"), t("three", "Pixel T3 logo concept")], { acceptCommands: true });
  await using _auth = vi.spyOn(primaryAuth, "resolveInitialServerAuthGateState").mockResolvedValue({ status: "authenticated" });
  await page.viewport(1500, 900);
  await using app = await openApp(`/${ENVIRONMENT_ID}/one`);
  __setClientSettingsForTests({ ...DEFAULT_CLIENT_SETTINGS, onboardingCompletedAt: "2026-01-01T00:00:00.000Z", boringSidebarEnabled: true });
  setTheme("t3-chat"); setAppearanceMode("dark");
  for (const e of document.querySelectorAll('[data-slot="sidebar-wrapper"], [data-app-sidebar]')) e.style.setProperty("--workspace-controls-left", "90px");
  // Stand-ins for the native window buttons.
  document.body.insertAdjacentHTML("beforeend", [20, 40, 60].map((x) => `<i style="position:fixed;z-index:9999;left:${x - 7}px;top:19px;width:14px;height:14px;border-radius:9px;background:#f55"></i>`).join(""));
  await wait(900); await app.router.navigate({ to: "/issues" }); await wait(500); await app.router.navigate({ to: `/${ENVIRONMENT_ID}/one` }); await wait(1000);
  const out = { rows: rows(), switchBottom: box(document.querySelector(".cal-profiles")) };
  const footer = () => [...document.querySelectorAll('[data-slot="sidebar-footer"] button')].map((b) => [b.getAttribute("aria-label"), ...box(b)]);
  const header = () => ({ back: box(document.querySelector('[aria-label="Go back"]')), forward: box(document.querySelector('[aria-label="Go forward"]')), toggle: box(document.querySelector('[data-sidebar-control] button')), pill: document.querySelector("[data-environment-identification]") && box(document.querySelector("[data-environment-identification]")) });
  out.wide = { sidebar: box(document.querySelector('[data-slot="sidebar-container"]')), footer: footer(), header: header() };
  await page.screenshot({ path: "gallery/q-wide.png" });
  const rail = document.querySelector('[data-slot="sidebar-rail"]');
  const drag = async (to) => { const r = rail.getBoundingClientRect(); const x = r.left + r.width / 2; const ev = (type, cx) => (type === "pointerdown" ? rail : rail).dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, button: 0, buttons: 1, pointerId: 1, isPrimary: true, pointerType: "mouse", clientX: cx, clientY: 400 })); rail.setPointerCapture = () => {}; rail.hasPointerCapture = () => true; rail.releasePointerCapture = () => {}; ev("pointerdown", x); for (let i = 1; i <= 8; i++) { ev("pointermove", x + ((to - x) * i) / 8); await wait(30); } ev("pointerup", to); await wait(500); };
  await drag(193);
  out.narrow = { sidebar: box(document.querySelector('[data-slot="sidebar-container"]')), footer: footer(), header: header() };
  await page.screenshot({ path: "gallery/q-narrow.png" });
  const more = document.querySelector('[data-slot="sidebar-footer"] [aria-label="More"]');
  if (more) { await userEvent.click(more); await wait(400); out.menu = [...document.querySelectorAll('[data-slot="menu-item"]')].map((e) => e.textContent); await page.screenshot({ path: "gallery/q-menu.png" }); await userEvent.keyboard("{Escape}"); await wait(300); }
  await drag(270);
  const btn = () => document.querySelector("[data-thread-panel-toggle] button");
  out.details = [];
  for (const w of [1500, 1000]) { await page.viewport(w, 900); await wait(500); for (let i = 0; i < 2; i++) { await userEvent.click(btn()); await wait(600); out.details.push([w, btn().getAttribute("aria-pressed"), !!document.querySelector(".group\\/details-items")]); await page.screenshot({ path: `gallery/q-details-${w}-${i}.png` }); } }
  await page.viewport(1500, 900); await wait(300);
  const before = rows();
  await app.router.navigate({ to: "/pull-requests" }); await wait(800);
  out.pulls = rows();
  await page.screenshot({ path: "gallery/q-pulls.png" });
  await app.router.navigate({ to: `/${ENVIRONMENT_ID}/two` }); await wait(800);
  out.two = rows(); out.before = before;
  await commands.writeFile("src/calmer/gallery/cal-PROBE.json", JSON.stringify(out));
  expect(out.pulls).toEqual(before); expect(out.two).toEqual(before);
}, 60000);
