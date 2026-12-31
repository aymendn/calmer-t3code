/*
 * The motion CSS can't express: the sidebar's gliding selection, its hover peek, and entrances
 * that must play once per event rather than on every mount of a virtualized row.
 */

import { installChatFold } from "./chatFold";
import { installReadingSize } from "./readingSize";

const PEEK_EDGE = 6;
const PEEK_TOP = 56;
const PEEK_DELAY = 80;
const PEEK_CORRIDOR = 15;
const PEEK_LINGER = 250;
const PEEK_OUT = 174;
const PICKABLE = '[data-settings-section], [data-slot="toggle-group"][data-variant="segmented"] [data-variant="segmented"]';
const PICK_GROUP = '[data-slot="toggle-group"], nav';

const reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const token = (name: string) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();

/* T3 ships with panel motion off and writes every default to storage, so a browser that ever saved
 * a setting is stuck at 0 whatever the new default says. Runs before the app reads its settings,
 * and only once, so choosing 0 in Appearance afterwards sticks. */
function repairStoredMotion() {
  try {
    if (localStorage.getItem("calmer:motion-default")) return;
    localStorage.setItem("calmer:motion-default", "1");
    const key = "t3code:client-settings:v1";
    const settings = JSON.parse(localStorage.getItem(key) ?? "null");
    if (settings?.panelAnimationDurationMs !== 0) return;
    localStorage.setItem(key, JSON.stringify({ ...settings, panelAnimationDurationMs: 400 }));
  } catch {
    // Storage can be blocked or hold something unreadable; T3 falls back to its defaults then.
  }
}

function replay(element: Element | null | undefined, className: string) {
  if (!(element instanceof HTMLElement) || reduced()) return;
  if (element.classList.contains(className)) {
    element.classList.remove(className);
    void element.offsetWidth;
  }
  element.classList.add(className);
  window.setTimeout(() => element.classList.remove(className), 1000);
}

export function installCalmerMotion(): () => void {
  const abort = new AbortController();
  const { signal } = abort;
  const observers: (MutationObserver | ResizeObserver)[] = [];

  installChatFold(signal);

  /* Selection */
  let pill: HTMLElement | null = null;
  let selected: HTMLElement | null = null;
  let box: { x: number; y: number; w: number; h: number } | null = null;
  let frame = 0;
  let sidebar: HTMLElement | null = null;
  const selection = new MutationObserver(() => {
    frame ||= requestAnimationFrame(syncSelection);
  });
  observers.push(selection);
  // What a thread waits for opens under its row over several frames, moving the rows below, and nothing in the page changes then.
  const growth = new ResizeObserver(syncSelection);
  observers.push(growth);

  function syncSelection() {
    frame = 0;
    const row = sidebar?.querySelector<HTMLElement>(
      '[data-slot="scroll-area-viewport"]:not([data-cal-ghost]) [data-slot="sidebar-content"] [data-sidebar-row][aria-current]:not([aria-current="false"])',
    );
    const host = row?.closest<HTMLElement>('[data-slot="sidebar-content"]');
    if (selected !== row) selected?.removeAttribute("data-cal-selected");
    selected = row ?? null;
    if (!row || !host) {
      pill?.remove();
      pill = box = null;
      return;
    }
    for (const line of host.querySelectorAll(".cal-ask")) growth.observe(line);
    // Layout offsets, unlike client rects, ignore the list's own running transforms.
    let x = 0;
    let y = 0;
    host.style.position = "relative";
    for (let el: HTMLElement | null = row; el && el !== host; el = el.offsetParent as HTMLElement | null) {
      x += el.offsetLeft;
      y += el.offsetTop;
    }
    const next = { x, y, w: row.offsetWidth, h: row.offsetHeight };
    if (!next.w || !next.h) return;
    row.setAttribute("data-cal-selected", "");
    if (pill?.parentElement !== host) {
      pill?.remove();
      pill = document.createElement("div");
      pill.className = "cal-sidebar-selection";
      pill.setAttribute("aria-hidden", "true");
      // Last, because T3 spaces the list by its first child. It sits behind every row by z-index.
      host.append(pill);
      box = null;
    }
    if (box && box.x === x && box.y === y && box.w === next.w && box.h === next.h) return;
    const from = getComputedStyle(pill).transform;
    // Another row is further away than this. Less is the list moving under it, which it keeps up with.
    const glide =
      box !== null && (Math.abs(box.y - y) > 8 || box.x !== x) && !reduced() && !sidebar?.hasAttribute("data-cal-paging");
    pill.style.width = `${next.w}px`;
    pill.style.height = `${next.h}px`;
    pill.style.transform = `translate(${x}px, ${y}px)`;
    for (const running of pill.getAnimations()) running.cancel();
    if (glide) {
      pill.animate([{ transform: from }, { transform: pill.style.transform }], {
        duration: Number.parseFloat(token("--cal-glide")),
        easing: token("--cal-spring"),
      });
    }
    box = next;
  }

  // A drag writes the width straight to the sidebar and publishes --sidebar-width only on release,
  // so what sits on its edge has to follow the element itself.
  const widths = new ResizeObserver(() => {
    const control = document.querySelector<HTMLElement>("[data-sidebar-control]");
    const container = sidebar?.querySelector<HTMLElement>('[data-slot="sidebar-container"]') ?? sidebar;
    if (control && container && wrapper()?.dataset.sidebarDragState) {
      control.style.setProperty("--sidebar-width", `${container.offsetWidth}px`);
    }
    syncSelection();
  });
  observers.push(widths);

  /* A message just sent. Nothing else in the chat gets an entrance: replies and tool calls appear
   * in place, and a message that loads, or mounts again on the way back up, was there already. */
  let timeline: Element | null = null;
  let shownThread: string | null = null;
  let quietUntil = 0;
  let sentAt = -Infinity;
  const arrivals = new MutationObserver((records) => {
    if (performance.now() - sentAt > 1500 || performance.now() < quietUntil) return;
    for (const { addedNodes } of records) {
      for (const node of addedNodes) {
        if (!(node instanceof Element)) continue;
        const row = node.closest("[data-timeline-row-id]") ?? node.querySelector("[data-timeline-row-id]");
        if (!row || row.getAttribute("data-message-role") !== "user") continue;
        if (row !== node && !node.contains(row)) continue;
        const sent = timeline?.querySelectorAll('[data-message-role="user"]');
        if (!sent || sent[sent.length - 1] !== row) continue;
        // One entrance per send: the saved copy can replace this one a moment later.
        sentAt = -Infinity;
        replay(row, "cal-arrive");
        return;
      }
    }
  });
  const sending = (event: Event) => {
    if (!(event.target instanceof Element)) return;
    const composer = event.target.closest('[data-slot="composer-host"]');
    if (!composer) return;
    if (event instanceof KeyboardEvent ? event.key === "Enter" && !event.shiftKey : event.target.closest("button")) {
      sentAt = performance.now();
    }
  };
  document.addEventListener("keydown", sending, { capture: true, passive: true, signal });
  document.addEventListener("click", sending, { capture: true, passive: true, signal });
  observers.push(arrivals);
  const hold = (ms: number) => {
    quietUntil = Math.max(quietUntil, performance.now() + ms);
  };
  // A row mounting because the reader scrolled to it is history, not an arrival.
  document.addEventListener("wheel", () => hold(400), { capture: true, passive: true, signal });
  document.addEventListener("touchmove", () => hold(400), { capture: true, passive: true, signal });

  /* Anything else that moves a selection: settings sections, segmented controls, panel tabs. The
   * highlight is the item's own ::before (calmer.css), so it only needs sliding in from the last
   * item's; nothing is added to the page or measured between clicks. */
  const picks = new MutationObserver((records) => {
    let from: HTMLElement | null = null;
    let to: HTMLElement | null = null;
    for (const { target } of records) {
      if (!(target instanceof HTMLElement) || !target.isConnected) continue;
      if (target.hasAttribute("data-active-tab")) {
        const content = target.closest("[data-right-panel-tabbar]")?.parentElement;
        replay(content?.querySelector("[data-right-panel-surface-content]"), "cal-view-enter");
      } else if (target.matches(PICKABLE)) {
        if (target.hasAttribute("data-pressed") || target.getAttribute("aria-current") === "page") to = target;
        else from = target;
      }
    }
    if (from && to && from.closest(PICK_GROUP) === to.closest(PICK_GROUP) && !reduced()) glide(from, to);
  });
  picks.observe(document.body, {
    subtree: true,
    attributes: true,
    attributeFilter: ["data-pressed", "aria-current", "data-active-tab"],
  });
  observers.push(picks);

  function glide(from: HTMLElement, to: HTMLElement) {
    const start = from.getBoundingClientRect();
    const end = to.getBoundingClientRect();
    if (!start.width || !end.width || !end.height) return;
    // Mid-flight, it continues from wherever the last glide had got to.
    const moving = new DOMMatrixReadOnly(getComputedStyle(from, "::before").transform);
    for (const running of from.getAnimations({ subtree: true })) if (running.id === "cal-pick") running.cancel();
    const x = start.left + moving.e - end.left;
    const y = start.top + moving.f - end.top;
    const sx = (start.width * moving.a) / end.width;
    const sy = (start.height * moving.d) / end.height;
    to.animate([{ transform: `translate(${x}px, ${y}px) scale(${sx}, ${sy})` }, { transform: "none" }], {
      id: "cal-pick",
      pseudoElement: "::before",
      duration: Number.parseFloat(token("--cal-glide")),
      easing: token("--cal-spring"),
    });
  }

  /* Finding the sidebar and timeline as routes mount them */
  let send: HTMLButtonElement | null = null;
  let sendDisabled = true;
  const readiness = new MutationObserver(syncSend);
  observers.push(readiness);
  function syncSend() {
    if (!send) return;
    if (sendDisabled && !send.disabled && !reduced()) send.setAttribute("data-cal-ready", "");
    else if (send.disabled) send.removeAttribute("data-cal-ready");
    sendDisabled = send.disabled;
  }

  let page: Element | null = null;
  let lookup = 0;
  let slowLookup = 0;
  function attach() {
    lookup = 0;
    const nextSidebar = document.querySelector<HTMLElement>("[data-app-sidebar]");
    if (nextSidebar !== sidebar) {
      sidebar = nextSidebar;
      selection.disconnect();
      widths.disconnect();
      if (sidebar) {
        widths.observe(sidebar.querySelector('[data-slot="sidebar-inner"]') ?? sidebar);
        selection.observe(sidebar, { subtree: true, childList: true, attributes: true, attributeFilter: ["aria-current"] });
        syncSelection();
      }
    }
    // Each full page mounts its own card, and thread-to-thread keeps it.
    const nextPage = document.querySelector('[data-slot="sidebar-inset"]');
    const pageChanged = nextPage !== null && nextPage !== page;
    if (nextPage === null) page = null;
    if (pageChanged) {
      if (page) replay(nextPage, "cal-page-enter");
      page = nextPage;
    }
    const nextTimeline = document.querySelector("[data-assistant-citation-viewport]");
    const nextThread = nextTimeline?.getAttribute("data-thread-find-key") ?? shownThread;
    if (nextThread !== shownThread) {
      if (shownThread !== null && !pageChanged) {
        hold(800);
        replay(nextTimeline, "cal-thread-enter");
        replay(document.querySelector("[data-chat-header]"), "cal-header-swap");
      }
      shownThread = nextThread;
    }
    if (nextTimeline !== timeline) {
      timeline = nextTimeline;
      hold(800);
      arrivals.disconnect();
      if (timeline) arrivals.observe(timeline, { subtree: true, childList: true });
    }
    const nextSend = document.querySelector<HTMLButtonElement>('[data-slot="composer-host"] button.bg-message-action');
    if (nextSend !== send) {
      send = nextSend;
      sendDisabled = send?.disabled ?? true;
      readiness.disconnect();
      if (send) readiness.observe(send, { attributes: true, attributeFilter: ["disabled"] });
    }
  }
  // Runs for every batch of DOM changes while an answer streams, so it only compares references
  // and queries the page once something it holds has gone.
  const mounts = new MutationObserver(() => {
    if (page && !page.isConnected) {
      // Now, not next frame: the new page would otherwise be able to paint before it enters.
      attach();
    } else if (!timeline?.isConnected || timeline.getAttribute("data-thread-find-key") !== shownThread) {
      lookup ||= requestAnimationFrame(attach);
    } else if (!sidebar?.isConnected || !send?.isConnected) {
      slowLookup ||= window.setTimeout(() => {
        slowLookup = 0;
        attach();
      }, 250);
    }
  });
  mounts.observe(document.body, { subtree: true, childList: true });
  observers.push(mounts);
  attach();
  window.addEventListener("resize", () => (frame ||= requestAnimationFrame(syncSelection)), { passive: true, signal });

  /* Hover peek */
  let peek: "idle" | "dwelling" | "open" | "leaving" = "idle";
  let timer = 0;
  const wrapper = () => document.querySelector<HTMLElement>('[data-slot="sidebar-wrapper"]');
  const later = (run: () => void, ms: number) => {
    window.clearTimeout(timer);
    timer = window.setTimeout(run, ms);
  };
  function openPeek() {
    const root = wrapper();
    if (root?.dataset.sidebarState !== "collapsed") return resetPeek();
    peek = "open";
    root.dataset.calPeek = "open";
    // T3 makes the collapsed sidebar inert; a peeking one has to take clicks.
    root.querySelector('[data-slot="sidebar"]')?.removeAttribute("inert");
  }
  function closePeek() {
    if (document.querySelector('[data-slot="popover-popup"][data-open], [data-slot="menu-popup"][data-open]')) {
      return later(closePeek, PEEK_LINGER);
    }
    const root = wrapper();
    if (root) root.dataset.calPeek = "closing";
    peek = "idle";
    later(resetPeek, PEEK_OUT);
  }
  function resetPeek() {
    window.clearTimeout(timer);
    peek = "idle";
    const root = wrapper();
    if (!root?.dataset.calPeek) return;
    delete root.dataset.calPeek;
    if (root.dataset.sidebarState === "collapsed") {
      root.querySelector('[data-slot="sidebar"]')?.setAttribute("inert", "");
    }
  }
  document.addEventListener(
    "pointermove",
    (event) => {
      if (event.pointerType !== "mouse") return;
      const atEdge = event.clientX < PEEK_EDGE && event.clientY > PEEK_TOP && event.buttons === 0;
      if (peek === "idle") {
        if (!atEdge || wrapper()?.dataset.sidebarState !== "collapsed") return;
        peek = "dwelling";
        later(openPeek, PEEK_DELAY);
      } else if (peek === "dwelling") {
        if (atEdge) return;
        peek = "idle";
        window.clearTimeout(timer);
      } else {
        const width = document.querySelector<HTMLElement>('[data-slot="sidebar-container"]')?.offsetWidth ?? 0;
        const inside = event.clientX <= width + PEEK_CORRIDOR;
        if (inside && peek === "leaving") {
          peek = "open";
          window.clearTimeout(timer);
        } else if (!inside && peek === "open") {
          peek = "leaving";
          later(closePeek, PEEK_LINGER);
        }
      }
    },
    { passive: true, signal },
  );
  document.documentElement.addEventListener(
    "pointerleave",
    () => {
      if (peek === "dwelling") resetPeek();
      if (peek === "open") {
        peek = "leaving";
        later(closePeek, PEEK_LINGER);
      }
    },
    { signal },
  );
  const states = new MutationObserver(() => {
    const root = wrapper();
    if (root?.dataset.calPeek && root.dataset.sidebarState !== "collapsed") resetPeek();
    if (!root?.dataset.sidebarDragState) {
      document.querySelector<HTMLElement>("[data-sidebar-control]")?.style.removeProperty("--sidebar-width");
    }
  });
  states.observe(document.body, { subtree: true, attributes: true, attributeFilter: ["data-sidebar-state", "data-sidebar-drag-state"] });
  observers.push(states);

  return () => {
    abort.abort();
    cancelAnimationFrame(frame);
    cancelAnimationFrame(lookup);
    window.clearTimeout(slowLookup);
    resetPeek();
    for (const observer of observers) observer.disconnect();
    selected?.removeAttribute("data-cal-selected");
    pill?.remove();
  };
}

repairStoredMotion();
const disposeReading = installReadingSize();
const dispose = installCalmerMotion();
if (import.meta.hot)
  import.meta.hot.dispose(() => {
    disposeReading();
    dispose();
  });
