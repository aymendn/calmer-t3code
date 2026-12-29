// @ts-nocheck
import * as DateTime from "effect/DateTime";
import { expect, it, vi } from "vite-plus/test";
import { page } from "vite-plus/test/browser";
import "~/index.css";
import "~/calmer/calmer.css";
import "~/calmer/calmerMotion";
import { updateClientSettings } from "~/hooks/useSettings";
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
const ago = (s) => DateTime.makeUnsafe(Date.now() - s * 1000);
const aged = (minutes) => {
  const t = threadWithHistory(`t${minutes}`, 2);
  const at = ago(minutes * 60);
  return { ...t, title: `${minutes} minutes`, runs: t.runs.map((r) => ({ ...r, requestedAt: at, startedAt: at, completedAt: at })), shell: { latestUserMessageAt: at, updatedAt: at } };
};
const paint = (...layers) => {
  const c = Object.assign(document.createElement("canvas"), { width: 1, height: 1 }).getContext("2d");
  for (const [color, alpha] of layers) { c.globalAlpha = alpha; c.fillStyle = color; c.fillRect(0, 0, 1, 1); }
  return [...c.getImageData(0, 0, 1, 1).data].slice(0, 3);
};
const luminance = (rgb) => {
  const [r, g, b] = rgb.map((v) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
// How strongly the time stands out from the sidebar, with the row's dimming counted.
const contrast = (el) => {
  let alpha = 1;
  for (let e = el; e; e = e.parentElement) alpha *= Number(getComputedStyle(e).opacity);
  const sidebar = getComputedStyle(document.documentElement).getPropertyValue("--sidebar").trim();
  const [a, b] = [luminance(paint([sidebar, 1])), luminance(paint([sidebar, 1], [getComputedStyle(el).color, alpha]))];
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
};

it("fades a thread's time from bright blue to gray over an hour", async () => {
  localStorage.clear();
  await using _fake = installFakeEnvironment([0, 5, 15, 30, 47, 300].map(aged), { acceptCommands: true });
  await using _auth = vi.spyOn(primaryAuth, "resolveInitialServerAuthGateState").mockResolvedValue({ status: "authenticated" });
  await page.viewport(900, 600);
  await using app = await openApp(`/${ENVIRONMENT_ID}/t300`);
  await updateClientSettings({ boringSidebarEnabled: true });
  setTheme("calmer");
  for (const mode of ["light", "dark"]) {
    setAppearanceMode(mode);
    await wait(1500);
    await page.screenshot({ path: `gallery/time-${mode}.png` });
    const minutes = (el) => parseInt(el.closest("[data-sidebar-row]").textContent);
    const times = [...document.querySelectorAll(".cal-time")].sort((a, b) => minutes(a) - minutes(b));
    const contrasts = times.map(contrast);
    console.log(mode, contrasts.map((v) => v.toFixed(2)).join(" "));
    expect(contrasts).toHaveLength(6);
    for (let i = 1; i < 6; i++) expect(contrasts[i]).toBeLessThan(contrasts[i - 1]);
    expect(contrasts[0]).toBeGreaterThan(4.5);
    expect(getComputedStyle(times[5]).color).toBe(getComputedStyle(times[5].parentElement).color);
  }
}, 60000);
