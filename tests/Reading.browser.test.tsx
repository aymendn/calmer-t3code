// @ts-nocheck
import { expect, it, vi } from "vite-plus/test";
import { page } from "vite-plus/test/browser";
import { createRef } from "react";
import "~/index.css";
import "~/calmer/calmer.css";
import "~/calmer/calmerMotion";
import { render } from "../../test/render";
import { setAppearanceMode, setTheme } from "~/hooks/useTheme";
import { MessagesTimeline } from "~/components/chat/MessagesTimeline";
import { TypographySection } from "~/components/settings/TypographySettings";
vi.mock(import("../components/settings/useScopedSettings"), async (original) => {
  const { DEFAULT_UNIFIED_SETTINGS } = await import("@t3tools/contracts/settings");
  return { ...(await original()), useScopedSettings: () => DEFAULT_UNIFIED_SETTINGS, useUpdateScopedSettings: () => () => {} };
});
vi.mock(import("../components/settings/SettingsFontPreviews"), () => ({ CodeFontPreview: () => <div />, PromptFontPreview: () => <div />, TerminalFontPreview: () => <div /> }));
const AT = "2026-03-17T19:12:28.000Z";
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const msg = (id, role, text) => ({ id: `entry-${id}`, kind: "message", createdAt: AT, message: { id, role, text, runId: "r", createdAt: AT, updatedAt: AT, streaming: false } });
const MD = `The project row sat on top of its own buttons, so clicks on the plus reached the row instead. I raised the buttons above it, and \`new thread\` works from there again.

## What changed

The rule lives in \`calmer.css\` and applies to **every action** in the sidebar, including the ones that only appear when you hover a row.

- Buttons sit above the row
- The selected row keeps its highlight
  - Nested items stay close
- Nothing else moved

### Details

1. Open the project
2. Click the plus

| Size | Pixels |
| --- | --- |
| Default | 15 |
| Large | 16 |

\`\`\`ts
const size = "default";
\`\`\`

> A quote keeps the same rhythm as the text around it.

That is all.`;
const props = () => ({ isWorking: false, listRef: createRef(), latestRun: null, turnDiffSummaries: [], runs: [], routeThreadKey: `environment-local:t-1`, onOpenThread() {}, onForkFromRun: async () => {}, supportsConversationRollback: false, onRevertToTurnCount() {}, isRevertingCheckpoint: false, onImageExpand() {}, activeThreadEnvironmentId: "environment-local", timestampFormat: "locale", resolvedTheme: "dark", anchorMessageId: null, onAnchorReady() {}, onAnchorSizeChanged() {}, contentInsetEndAdjustment: 0, emptyPlaceholderInset: 0, liveFollowEnabled: true, onIsAtEndChange() {} });
it("reads", async () => {
  setTheme("calmer"); setAppearanceMode("dark");
  await page.viewport(900, 1000);
  const container = document.createElement("div");
  container.style.cssText = "height:980px;width:880px;display:flex;flex-direction:column;";
  await using s = await render(<MessagesTimeline {...props()} timelineEntries={[msg("u", "user", "Why is the plus icon disabled?"), msg("a", "assistant", MD)]} />, { container });
  await wait(1000);
  const px = (q) => getComputedStyle(document.querySelector(".messages-timeline-scroll " + q)).fontSize;
  const all = () => ["div.chat-markdown", ".user-message-markdown", "h2,.chat-markdown h3", "table", "pre code", "p code"].map(px);
  const out = { def: all() };
  await page.screenshot({ path: "gallery/reading-default.png" });
  document.documentElement.style.setProperty("--cal-reading", "0.875rem");
  await wait(300); out.small = all();
  await page.screenshot({ path: "gallery/reading-small.png" });
  document.documentElement.style.setProperty("--cal-reading", "0.9375rem");
  document.documentElement.style.fontSize = "18px"; out.root18 = all();
  document.documentElement.style.fontSize = "";
  console.log("SIZES " + JSON.stringify(out));
  expect(out.def[0]).toBe("15px"); expect(out.root18[0]).toBe("16.875px");
});
it("picks", async () => {
  await page.viewport(900, 800);
  await using s = await render(<TypographySection />);
  await page.getByLabelText("Message text size", { exact: true }).click();
  await page.getByRole("option", { name: "Large", exact: true }).click();
  await wait(300);
  expect(document.documentElement.style.getPropertyValue("--cal-reading")).toBe("1rem");
  await page.screenshot({ path: "gallery/reading-setting.png" });
  await page.getByLabelText("Reset message text size to default").click();
  expect(document.documentElement.style.getPropertyValue("--cal-reading")).toBe("0.9375rem");
});
