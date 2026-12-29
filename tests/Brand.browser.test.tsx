// @ts-nocheck
import { expect, it, vi } from "vite-plus/test";
import { page } from "vite-plus/test/browser";
import "~/index.css";
import "~/calmer/calmer.css";
import "~/calmer/calmerMotion";
import * as primaryAuth from "~/environments/primary/auth";
import { updateClientSettings } from "~/hooks/useSettings";
import { setAppearanceMode, setTheme } from "~/hooks/useTheme";
import { ENVIRONMENT_ID, installFakeEnvironment, threadWithHistory } from "../../test/fakeEnvironmentCalmer";
import { openApp } from "../../test/openApp";
vi.mock("~/environments/primary/auth", { spy: true });
// Lays the header out as on desktop, with the history buttons.
vi.mock(import("~/env"), async (original) => ({ ...(await original()), isElectron: true }));
vi.mock("../../../../packages/client-runtime/src/connection/driver.ts", async (importOriginal) => {
  const [actual, { fakeDriver }, Layer] = await Promise.all([importOriginal(), import("../../test/fakeEnvironmentCalmer"), import("effect/Layer")]);
  return { ...actual, layer: Layer.succeed(actual.ConnectionDriver, fakeDriver) };
});
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

it("shows the brand beside the window buttons", async () => {
  localStorage.clear();
  await using _fake = installFakeEnvironment([threadWithHistory("brand", 1)], { acceptCommands: true });
  await using _auth = vi.spyOn(primaryAuth, "resolveInitialServerAuthGateState").mockResolvedValue({ status: "authenticated" });
  await page.viewport(900, 420);
  await using app = await openApp(`/${ENVIRONMENT_ID}/brand`);
  setTheme("calmer");
  setAppearanceMode("dark");
  await updateClientSettings({ boringSidebarEnabled: true });
  await wait(1500);
  const root = document.querySelector('[data-slot="sidebar-container"]').parentElement.parentElement;
  // The room macOS takes for its three buttons.
  root.style.setProperty("--workspace-controls-left", "90px");
  const brand = document.querySelector('a[aria-label="Calmer home"]');
  const seen = {};
  for (const width of [200, 256, 320]) {
    root.style.setProperty("--sidebar-width", `${width}px`);
    await wait(500);
    const toggle = document.querySelector("[data-sidebar-control] button").getBoundingClientRect();
    const buttons = [...brand.parentElement.querySelectorAll("button")].map((b) => b.getBoundingClientRect());
    seen[width] = {
      icon: brand.querySelector("svg").getBoundingClientRect().width,
      name: brand.querySelector("span > span").getBoundingClientRect().width > 0,
      clear: buttons.length === 2 && buttons.every((b) => b.right <= toggle.left),
    };
    await page.screenshot({ path: `gallery/brand-${width}.png` });
  }
  expect(seen).toEqual({
    200: { icon: 0, name: false, clear: true },
    256: { icon: 20, name: false, clear: true },
    320: { icon: 20, name: true, clear: true },
  });
  expect(document.title).toMatch(/Calmer/);
});
