/*
 * Calmer live motion runtime — ports the physical feel of t3code-rune + OpenCode Desktop:
 *   1. Sliding sidebar selection highlight pill (t3code-rune `motion::selection`, ROWS spring).
 *   2. Hover-peek floating sidebar when collapsed (OpenCode video + t3code-rune `sidebar/frame.rs`).
 *   3. Subtle thread-switch `rise()` + header breadcrumb `swap()` on navigation.
 *   4. `READY` spring pop on the composer send button when enabled (t3code-rune `composer/view.rs`).
 *   5. Staggered row entrance (`12ms` step, capped at 4 rows = `48ms`, per t3code-rune).
 *
 * Strictly GPU-composited (transform + opacity), zero idle frame loops, respects reduced motion,
 * and cleans itself up cleanly on Vite HMR.
 */

const REDUCED = () =>
  typeof window !== "undefined" &&
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const EDGE_PX = 8;
const PEEK_LINGER_MS = 250;
const STAGGER_MS = 12;
const STAGGER_CAP = 4;

export function installCalmerMotion(): () => void {
  if (typeof document === "undefined") return () => {};

  const cleanups: Array<() => void> = [];
  const doc = document;

  /* -------------------------------------------------------------------------
   * 1. Sliding sidebar selection pill (t3code-rune `motion::selection`)
   * ------------------------------------------------------------------------- */
  let pill: HTMLDivElement | null = null;
  let pillHost: HTMLElement | null = null;
  let activeRowEl: HTMLElement | null = null;
  let lastRect: { top: number; left: number; width: number; height: number } | null = null;
  let scrollRaf = 0;

  const ensurePill = (scrollParent: HTMLElement) => {
    if (pill && pillHost === scrollParent && pill.isConnected) return pill;
    pill?.remove();
    pillHost = scrollParent;
    const computedPos = getComputedStyle(scrollParent).position;
    if (computedPos === "static") scrollParent.style.position = "relative";
    const el = doc.createElement("div");
    el.className = "cal-sidebar-selection";
    el.setAttribute("aria-hidden", "true");
    el.dataset.visible = "false";
    scrollParent.prepend(el);
    pill = el;
    return el;
  };

  const findActiveRow = (): HTMLElement | null =>
    doc.querySelector<HTMLElement>(
      '[data-slot="sidebar-content"] [data-sidebar-row][aria-current]:not([aria-current="false"])',
    );

  const syncPill = (animate: boolean) => {
    const row = findActiveRow();
    const scrollParent = row?.closest<HTMLElement>('[data-slot="sidebar-content"]') ?? null;

    if (!row || !scrollParent) {
      if (pill) pill.dataset.visible = "false";
      if (activeRowEl) {
        delete activeRowEl.dataset.calPillManaged;
        activeRowEl = null;
      }
      lastRect = null;
      return;
    }

    const hostRect = scrollParent.getBoundingClientRect();
    const rowRect = row.getBoundingClientRect();
    const top = rowRect.top - hostRect.top + scrollParent.scrollTop;
    const left = rowRect.left - hostRect.left + scrollParent.scrollLeft;
    const width = rowRect.width;
    const height = rowRect.height;
    if (width <= 0 || height <= 0) return;

    const el = ensurePill(scrollParent);
    const changedRow = activeRowEl !== row;
    if (activeRowEl && activeRowEl !== row) {
      delete activeRowEl.dataset.calPillManaged;
    }
    row.dataset.calPillManaged = "true";
    activeRowEl = row;

    const shouldGlide = animate && changedRow && lastRect !== null && !REDUCED();
    el.dataset.animate = shouldGlide ? "true" : "false";
    el.style.width = `${width}px`;
    el.style.height = `${height}px`;
    el.style.transform = `translate3d(${left}px, ${top}px, 0)`;
    el.dataset.visible = "true";
    lastRect = { top, left, width, height };
  };

  const schedulePillSync = (animate: boolean) => {
    if (scrollRaf) cancelAnimationFrame(scrollRaf);
    scrollRaf = requestAnimationFrame(() => {
      scrollRaf = 0;
      syncPill(animate);
    });
  };

  const sidebarObserver = new MutationObserver(() => schedulePillSync(true));
  sidebarObserver.observe(doc.body, {
    subtree: true,
    childList: true,
    attributes: true,
    attributeFilter: ["aria-current", "data-sidebar-state"],
  });

  const onScroll = (e: Event) => {
    if (e.target instanceof HTMLElement && e.target.matches('[data-slot="sidebar-content"]')) {
      syncPill(false);
    }
  };
  doc.addEventListener("scroll", onScroll, { capture: true, passive: true });
  const onResize = () => schedulePillSync(false);
  window.addEventListener("resize", onResize, { passive: true });
  schedulePillSync(false);

  cleanups.push(() => {
    if (scrollRaf) cancelAnimationFrame(scrollRaf);
    sidebarObserver.disconnect();
    doc.removeEventListener("scroll", onScroll, { capture: true });
    window.removeEventListener("resize", onResize);
    if (activeRowEl) delete activeRowEl.dataset.calPillManaged;
    pill?.remove();
  });

  /* -------------------------------------------------------------------------
   * 2. Hover-peek floating sidebar when collapsed (OpenCode + t3code-rune)
   * ------------------------------------------------------------------------- */
  let peekTimer: number | null = null;
  let pointerInsideSidebar = false;

  const getWrapper = () => doc.querySelector<HTMLElement>('[data-slot="sidebar-wrapper"]');
  const isCollapsed = (w: HTMLElement | null) => w?.dataset.sidebarState === "collapsed";
  const hasOpenOverlay = () =>
    Boolean(doc.querySelector('[data-slot="popover-popup"][data-open], [data-slot="menu-popup"][data-open]'));

  const clearPeekTimer = () => {
    if (peekTimer !== null) {
      window.clearTimeout(peekTimer);
      peekTimer = null;
    }
  };

  const setPeek = (open: boolean) => {
    const wrapper = getWrapper();
    if (!wrapper) return;
    if (open && isCollapsed(wrapper)) {
      wrapper.dataset.calPeek = "open";
    } else if (!open && wrapper.dataset.calPeek) {
      delete wrapper.dataset.calPeek;
    }
  };

  const schedulePeekClose = () => {
    clearPeekTimer();
    peekTimer = window.setTimeout(() => {
      peekTimer = null;
      if (pointerInsideSidebar || hasOpenOverlay()) return;
      setPeek(false);
    }, PEEK_LINGER_MS);
  };

  const onPointerMove = (e: PointerEvent) => {
    if (e.pointerType !== "mouse") return;
    const wrapper = getWrapper();
    if (!wrapper || !isCollapsed(wrapper)) {
      pointerInsideSidebar = false;
      setPeek(false);
      return;
    }
    const container = doc.querySelector<HTMLElement>('[data-slot="sidebar-container"]');
    const sidebarRight = container ? Math.max(container.getBoundingClientRect().right, 260) : 260;

    if (e.clientX <= EDGE_PX && e.clientY > 44) {
      clearPeekTimer();
      setPeek(true);
      pointerInsideSidebar = true;
      return;
    }
    if (wrapper.dataset.calPeek === "open") {
      if (e.clientX <= sidebarRight + 14) {
        clearPeekTimer();
        pointerInsideSidebar = true;
      } else {
        pointerInsideSidebar = false;
        schedulePeekClose();
      }
    }
  };

  const onPointerLeaveWindow = () => {
    pointerInsideSidebar = false;
    schedulePeekClose();
  };

  const onSidebarToggleClick = (e: Event) => {
    const target = e.target;
    if (target instanceof Element && target.closest('[data-slot="sidebar-trigger"]')) {
      clearPeekTimer();
      setPeek(false);
    }
  };

  doc.addEventListener("pointermove", onPointerMove, { passive: true });
  doc.addEventListener("pointerleave", onPointerLeaveWindow);
  doc.addEventListener("click", onSidebarToggleClick, { capture: true });

  cleanups.push(() => {
    clearPeekTimer();
    doc.removeEventListener("pointermove", onPointerMove);
    doc.removeEventListener("pointerleave", onPointerLeaveWindow);
    doc.removeEventListener("click", onSidebarToggleClick, { capture: true });
    setPeek(false);
  });

  /* -------------------------------------------------------------------------
   * 3. Smooth thread-switch `rise()` & header `swap()`
   * ------------------------------------------------------------------------- */
  let lastRoute = window.location.pathname + window.location.search;
  const triggerThreadEnter = () => {
    if (REDUCED()) return;
    const inset = doc.querySelector<HTMLElement>('[data-slot="sidebar-inset"]');
    const header = doc.querySelector<HTMLElement>('[data-chat-header]');
    const target =
      inset?.querySelector<HTMLElement>('[data-testid="messages-timeline"]') ??
      inset?.querySelector<HTMLElement>('[data-slot="scroll-area-viewport"]') ??
      null;
    if (target) {
      target.classList.remove("cal-thread-enter");
      // Trigger reflow so the CSS animation replays crisply on thread switch.
      void target.offsetWidth;
      target.classList.add("cal-thread-enter");
    }
    if (header) {
      header.classList.remove("cal-header-swap");
      void header.offsetWidth;
      header.classList.add("cal-header-swap");
    }
  };

  const checkRoute = () => {
    const current = window.location.pathname + window.location.search;
    if (current !== lastRoute) {
      lastRoute = current;
      requestAnimationFrame(() => triggerThreadEnter());
      schedulePillSync(true);
    }
  };

  const routeObserver = new MutationObserver(checkRoute);
  routeObserver.observe(doc.head, { subtree: true, childList: true });
  window.addEventListener("popstate", checkRoute);
  doc.addEventListener("click", () => queueMicrotask(checkRoute), { capture: true });

  cleanups.push(() => {
    routeObserver.disconnect();
    window.removeEventListener("popstate", checkRoute);
  });

  /* -------------------------------------------------------------------------
   * 4. `READY` spring pop on send button (t3code-rune `composer/view.rs`)
   * ------------------------------------------------------------------------- */
  let wasSendDisabled = true;
  const syncSendReady = () => {
    const btn = doc.querySelector<HTMLButtonElement>(
      '[data-slot="composer-host"] button[type="submit"], [data-slot="composer-host"] button.bg-message-action',
    );
    if (!btn) return;
    const isDisabled = btn.disabled;
    if (wasSendDisabled && !isDisabled && !REDUCED()) {
      btn.removeAttribute("data-cal-ready");
      void btn.offsetWidth;
      btn.setAttribute("data-cal-ready", "");
    } else if (isDisabled) {
      btn.removeAttribute("data-cal-ready");
    }
    wasSendDisabled = isDisabled;
  };

  const sendObserver = new MutationObserver(syncSendReady);
  sendObserver.observe(doc.body, {
    subtree: true,
    attributes: true,
    attributeFilter: ["disabled"],
  });
  cleanups.push(() => sendObserver.disconnect());

  /* -------------------------------------------------------------------------
   * 5. Subtle staggered entrance on newly mounted timeline rows (<= 48ms)
   * ------------------------------------------------------------------------- */
  let batchIndex = 0;
  let batchTimer: number | null = null;
  const rowObserver = new MutationObserver((records) => {
    if (REDUCED()) return;
    for (const rec of records) {
      for (const node of rec.addedNodes) {
        if (!(node instanceof HTMLElement)) continue;
        const row = node.matches("[data-timeline-row-id]")
          ? node
          : node.querySelector<HTMLElement>("[data-timeline-row-id]");
        if (row && !row.dataset.calStaggered) {
          row.dataset.calStaggered = "true";
          const delay = Math.min(batchIndex, STAGGER_CAP) * STAGGER_MS;
          row.style.animationDelay = `${delay}ms`;
          batchIndex++;
        }
      }
    }
    if (batchTimer !== null) window.clearTimeout(batchTimer);
    batchTimer = window.setTimeout(() => {
      batchIndex = 0;
      batchTimer = null;
    }, 120);
  });
  rowObserver.observe(doc.body, { subtree: true, childList: true });
  cleanups.push(() => {
    if (batchTimer !== null) window.clearTimeout(batchTimer);
    rowObserver.disconnect();
  });

  return () => {
    for (const fn of cleanups) fn();
  };
}

// Auto-mount in browser runtime and clean up cleanly across Vite HMR reloads.
const dispose = installCalmerMotion();
if (import.meta.hot) {
  import.meta.hot.dispose(dispose);
}
