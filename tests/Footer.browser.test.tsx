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
import { saveProfiles } from "./profilePages";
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

it("keeps the footer calm", async () => {
  const soon = (h) => new Date(Date.now() + h * 3600e3).toISOString();
  const limits = (a, b) => ({ checkedAt: new Date().toISOString(), windows: [
    { id: "five_hour", kind: "session", label: "Session", usedPercent: a, resetsAt: soon(2), windowDurationMins: 300 },
    { id: "seven_day", kind: "weekly", label: "Weekly", usedPercent: b, resetsAt: soon(60), windowDurationMins: 10080 },
  ] });
  const providers = [
    { ...CODEX_PROVIDER, usageLimits: limits(12, 40) },
    { ...CLAUDE_PROVIDER, usageLimits: limits(38, 85) },
    { ...CLAUDE_PROVIDER, instanceId: "antigravity", driver: "antigravity", usageLimits: limits(5, 22) },
  ];
  const threads = Array.from({ length: 6 }, (_, i) => ({ ...threadWithHistory(`t-${i}`, 2), title: `Fix the footer ${i}` }));
  await using _fake = installFakeEnvironment(threads, { acceptCommands: true, providers });
  await using _auth = vi.spyOn(primaryAuth, "resolveInitialServerAuthGateState").mockResolvedValue({ status: "authenticated" });
  await page.viewport(1000, 560);
  await using app = await openApp(`/${ENVIRONMENT_ID}/t-0`);
  setTheme("calmer");
  setAppearanceMode("dark");
  await updateClientSettings({ boringSidebarEnabled: true });
  await wait(1500);
  await userEvent.hover($(".cal-switch"));
  await wait(300);
  await page.screenshot({ path: "gallery/ft-near.png" });
  await userEvent.click($(".cal-switch"));
  await wait(400);
  await page.screenshot({ path: "gallery/ft-menu.png" });
  await userEvent.keyboard("{Escape}");
  await userEvent.hover($("[data-chat-header]"));
  await wait(400);
  const root = $('[data-slot="sidebar-container"]').parentElement.parentElement;
  const names = () => $$('[data-slot="sidebar-footer"] button').map((b) => {
    const r = b.getBoundingClientRect();
    return [b.getAttribute("aria-label"), Math.round(r.x), Math.round(r.y), Math.round(r.width)];
  });
  const out = {};
  const at = async (w, n) => {
    root.style.setProperty("--sidebar-width", `${w}px`);
    await wait(500);
    out[n] = names();
    await page.screenshot({ path: `gallery/ft-${n}.png` });
  };
  document.activeElement?.blur();
  out.dim = $$("[data-workspace-titlebar-controls] button, [data-sidebar-control] button").map((b) => [b.ariaLabel, b.ariaPressed, getComputedStyle(b.querySelector("svg")).opacity, b.querySelector("svg").parentElement.className]);
  await at(300, "300");
  await at(237, "237");
  await at(192, "192");
  saveProfiles([
    { id: "a", name: "Work", icon: { kind: "emoji", emoji: "🚀" }, keys: [] },
    { id: "b", name: "Home", icon: { kind: "emoji", emoji: "🏠" }, keys: [] },
  ]);
  await at(237, "profiles");
  out.strip = $$(".cal-strip button, .cal-strip-add").map((b) => Math.round(b.getBoundingClientRect().x));
  const one = $$('[data-slot="sidebar-footer"] button').find((b) => b.getAttribute("aria-label")?.startsWith("Usage,"));
  await userEvent.hover(one);
  await wait(900);
  out.hover = $(".cal-usage")?.innerText;
  await page.screenshot({ path: "gallery/ft-open.png" });
  setAppearanceMode("light");
  await wait(500);
  await page.screenshot({ path: "gallery/ft-light.png" });
  await userEvent.click($(".cal-usage > button"));
  await wait(900);
  await page.screenshot({ path: "gallery/ft-usage.png" });
  out.after = [location.pathname, !!$(".cal-usage")];
  await commands.writeFile("src/calmer/gallery/cal-FOOTER.json", JSON.stringify(out));
  expect(out.hover).toContain("Weekly");
});
