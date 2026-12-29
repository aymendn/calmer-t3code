/*
 * Opening and closing things in the chat. T3 adds, removes and resizes rows of a virtualized list
 * in one step, so nothing there can transition. Instead, this notes where every row was at the
 * click, lets the list settle, and plays the difference: what opens is uncovered by the rows
 * sliding off it, and what closes is covered again by a copy of itself being wiped away.
 * Only transforms, clips and opacity move, so the list's own measurements never notice.
 */

type Box = { top: number; bottom: number; left: number; width: number; height: number };
type Shot = Map<HTMLElement, Box>;
type Pose = { y?: number; clipTop?: number; clipBottom?: number; opacity?: number };

const FRAME = ".messages-timeline-row-frame";
const GROUP = "[data-tool-group-scroll]";
/** The list corrects its row estimates over the first few frames. */
const SETTLE_FRAMES = 10;

export function installChatFold(signal: AbortSignal) {
  let stop = () => {};

  const start = (target: EventTarget | null) => {
    if (!(target instanceof Element) || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const trigger = target.closest<HTMLElement>("[aria-expanded]");
    const scroller = trigger?.closest<HTMLElement>(".messages-timeline-scroll");
    const viewport = scroller?.closest<HTMLElement>("[data-assistant-citation-viewport]");
    const frame = trigger?.closest<HTMLElement>(FRAME);
    // Menus open over the page, and sections inside a reply already animate their own height.
    if (!trigger || !scroller || !viewport || !frame) return;
    if (trigger.hasAttribute("aria-haspopup") || trigger.closest(".chat-markdown, [data-slot='collapsible']")) return;
    const play = prepare(trigger, scroller, viewport, frame);
    stop();
    stop = play();
  };
  document.addEventListener("click", (event) => start(event.target), { capture: true, signal });
  document.addEventListener(
    "keydown",
    (event) => {
      // A real button turns these keys into a click of its own.
      if (event.repeat || (event.key !== "Enter" && event.key !== " ")) return;
      if (event.target instanceof Element && event.target.matches('[role="button"][aria-expanded]:not(button)')) {
        start(event.target);
      }
    },
    { capture: true, signal },
  );
  signal.addEventListener("abort", () => stop());
}

function prepare(trigger: HTMLElement, scroller: HTMLElement, viewport: HTMLElement, frame: HTMLElement) {
  const group = trigger.closest<HTMLElement>(GROUP);
  const frames = () => [...scroller.querySelectorAll<HTMLElement>(FRAME)];
  const entries = () => (group ? [...group.querySelectorAll<HTMLElement>(".min-h-7 > *")] : []);
  const entry = entries().find((element) => element.contains(trigger));
  const area = viewport.getBoundingClientRect();
  const groupArea = group?.getBoundingClientRect();
  const oldFrames = shoot(frames(), area);
  const oldEntries = shoot(entries(), area);
  const scrolls = new Map(
    [...scroller.querySelectorAll<HTMLElement>(GROUP)].map((element) => [element, element.scrollTop]),
  );
  const copy = trigger.getAttribute("aria-expanded") === "true" ? clone(entry ?? frame, scrolls) : null;
  const opening = copy === null;
  const chevron = trigger.querySelector("svg:last-of-type");

  return () => {
    const root = getComputedStyle(document.documentElement);
    const duration = Number.parseFloat(root.getPropertyValue("--cal-fold")) || 267;
    const curve = (root.getPropertyValue("--cal-spring").match(/linear\((.*)\)/)?.[1] ?? "0,1").split(",").map(Number);
    let running: Animation[] = [];
    let layers: HTMLElement[] = [];
    let slots: Element[] = [];
    let request = 0;
    let timer = 0;
    let startedAt = 0;
    let turned = false;

    const animate = (element: HTMLElement, pose: (p: number) => Pose) => {
      const frames = curve.map((p) => {
        const { y = 0, clipTop, clipBottom, opacity } = pose(p);
        return {
          transform: `translateY(${y}px)`,
          ...(clipTop === undefined && clipBottom === undefined
            ? {}
            : { clipPath: `inset(${clipTop ?? -100}px -100px ${Math.max(0, clipBottom ?? 0)}px -100px)` }),
          ...(opacity === undefined ? {} : { opacity }),
        };
      });
      // Held at its end until clear() drops everything at once; a copy let go sooner reappears whole.
      const animation = element.animate(frames, { id: "cal-chat-fold", duration, fill: "both" });
      animation.currentTime = performance.now() - startedAt;
      running.push(animation);
      // The list confines each row's paint to its slot, which would cut off a row on its way there.
      const slot = element.closest('[style*="contain"]');
      if (slot && scroller.contains(slot)) {
        slot.setAttribute("data-cal-folding", "");
        slots.push(slot);
      }
    };
    const clear = () => {
      for (const animation of running) animation.cancel();
      for (const layer of layers) layer.remove();
      for (const slot of slots) slot.removeAttribute("data-cal-folding");
      slots = [];
      running = [];
      layers = [];
    };
    const layerFor = (bounds: Box | DOMRect) => {
      const origin = viewport.getBoundingClientRect();
      const layer = document.createElement("div");
      layer.className = "cal-fold-layer";
      layer.setAttribute("aria-hidden", "true");
      layer.inert = true;
      layer.style.cssText = `top:${bounds.top - origin.top}px;left:${bounds.left - origin.left}px;width:${bounds.width}px;height:${bounds.height}px`;
      viewport.append(layer);
      layers.push(layer);
      return (element: HTMLElement, box: Box, top: number, pose: (p: number) => Pose) => {
        element.style.cssText += `;position:absolute;margin:0;top:${top - bounds.top}px;left:${box.left - bounds.left}px;width:${box.width}px;height:${box.height}px`;
        layer.append(element);
        for (const [selector, scrollTop] of scrollsOf(element)) selector.scrollTop = scrollTop;
        animate(element, pose);
      };
    };

    /* One list: the rows around `anchor`, the row that holds what was clicked. `carry` is how far
     * the row around this list is itself being moved. Returns how far this list's rows are. */
    const level = (old: Shot, now: Shot, anchor: HTMLElement, carry: number, bounds: Box | DOMRect, nested: boolean) => {
      const was = old.get(anchor);
      const is = now.get(anchor);
      if (!was || !is) return 0;
      const shift = was.top - is.top - carry;
      const below = [...now].filter(([el, box]) => el !== anchor && box.top >= is.bottom - 1).sort((a, b) => a[1].top - b[1].top);
      const kept = below.findIndex(([el]) => old.has(el));
      const grew = is.height - was.height;
      const gone = [...old].filter(([el, box]) => !now.has(el) && box.top >= was.bottom - 1 && box.top < area.bottom);
      const added = kept > 0 || (kept < 0 && below.length > 0);
      // Rows came or went beneath the anchor, or else the anchor itself holds what changed. A header
      // that gains rows can also trade a few pixels of its own padding, which isn't the fold.
      const within = Math.abs(grew) > 1 && !added && !gone.length;
      let change = grew;
      if (!within) {
        const next = below[kept];
        if (next) change = next[1].top - is.top - (old.get(next[0])!.top - was.top);
        else change = opening ? (added ? Infinity : 0) : gone.length ? -Infinity : 0;
      }
      if (Math.abs(change) < 1) {
        if (Math.abs(shift) >= 1) for (const [el] of now) animate(el, (p) => ({ y: shift * (1 - p) }));
        return shift;
      }
      const opens = change > 0;
      const base = opens ? was.height : is.height;
      // Rows that end up, or began, beyond the edge only need to travel as far as the edge.
      const travel = Math.min(Math.abs(change), Math.max(0, bounds.bottom - (opens ? was : is).top - base));
      const edge = (p: number) => base + travel * (opens ? p : 1 - p);
      const slide = (p: number) => (opens ? (Number.isFinite(change) ? -change : 0) + travel * p : travel * (1 - p));
      const place = layerFor(nested && groupArea ? groupArea : area);

      for (const [el, box] of now) {
        const index = below.findIndex(([other]) => other === el);
        if (el === anchor) {
          animate(el, (p) => ({
            y: shift * (1 - p),
            ...(opens && within ? { clipBottom: is.height - edge(p) } : {}),
          }));
        } else if (index < 0) {
          if (Math.abs(shift) >= 1) animate(el, (p) => ({ y: shift * (1 - p) }));
        } else if (opens && !within && (kept < 0 || index < kept)) {
          const bottom = box.bottom - is.top;
          animate(el, (p) => ({ y: shift * (1 - p), clipBottom: Math.min(box.height, bottom - edge(p)), opacity: p }));
        } else if (nested && !opens) {
          // The list has already shrunk around these, so copies outside it make the trip.
          place(clone(el, scrolls), box, box.top, (p) => ({ y: (shift + carry) * (1 - p) + slide(p) }));
          animate(el, () => ({ opacity: 0 }));
        } else {
          animate(el, (p) => ({ y: shift * (1 - p) + slide(p) }));
        }
      }
      const drift = (p: number) => (shift + carry) * (1 - p);
      if (!opens && within && copy && anchor === (entry ?? frame)) {
        place(copy, was, is.top, (p) => ({
          y: drift(p),
          clipTop: is.height,
          clipBottom: was.height - edge(p),
          opacity: 1 - p,
        }));
      }
      for (const [el, box] of gone) {
        const offset = box.top - was.top;
        place(clone(el, scrolls), box, is.top + offset, (p) =>
          opens
            ? { y: drift(p) + travel * p }
            : { y: drift(p), clipBottom: Math.min(box.height, offset + box.height - edge(p)), opacity: 1 - p },
        );
      }
      return shift;
    };

    const apply = () => {
      clear();
      if (!frame.isConnected) return;
      const nowFrames = shoot(frames(), area);
      const nowEntries = shoot(entries(), area);
      if (!startedAt) {
        const moved = (old: Shot, now: Shot) =>
          old.size !== now.size ||
          [...now].some(([el, box]) => {
            const was = old.get(el);
            return !was || Math.abs(was.top - box.top) >= 1 || Math.abs(was.height - box.height) >= 1;
          });
        if (!moved(oldFrames, nowFrames) && !moved(oldEntries, nowEntries)) return;
        startedAt = performance.now();
        timer = window.setTimeout(clear, duration);
      }
      const carry = level(oldFrames, nowFrames, frame, 0, area, false);
      if (entry?.isConnected) level(oldEntries, nowEntries, entry, carry, area, true);
      const icon = trigger.querySelector<SVGElement>("svg:last-of-type");
      // T3 swaps one chevron for another here; elsewhere it turns the same one.
      if (!turned && icon && icon !== chevron && /chevron-(down|right)/.test(icon.getAttribute("class") ?? "")) {
        turned = true;
        icon.animate([{ rotate: opening ? "-90deg" : "90deg" }, { rotate: "0deg" }], {
          duration,
          easing: root.getPropertyValue("--cal-spring"),
        });
      }
    };
    let left = SETTLE_FRAMES;
    /* The list corrects its rows from resize observers, after animation frames and just before the
     * paint. A new observer reports once, after the older ones, so what it measures gets painted. */
    let observer: ResizeObserver | undefined;
    const settle = () => {
      observer?.disconnect();
      if (left-- <= 0 || (startedAt && performance.now() - startedAt >= duration)) return;
      observer = new ResizeObserver(() => {
        observer?.disconnect();
        apply();
      });
      observer.observe(frame);
      request = requestAnimationFrame(settle);
    };
    request = requestAnimationFrame(settle);
    return () => {
      cancelAnimationFrame(request);
      observer?.disconnect();
      window.clearTimeout(timer);
      clear();
    };
  };
}

/** Where rows are, leaving out the ones the list parks far away for reuse. */
function shoot(elements: HTMLElement[], area: DOMRect): Shot {
  const shot: Shot = new Map();
  for (const element of elements) {
    const { top, bottom, left, width, height } = element.getBoundingClientRect();
    if (height && bottom > area.top - area.height * 3 && top < area.bottom + area.height * 3) {
      shot.set(element, { top, bottom, left, width, height });
    }
  }
  return shot;
}

const copiedScrolls = new WeakMap<HTMLElement, [HTMLElement, number][]>();
const scrollsOf = (element: HTMLElement) => copiedScrolls.get(element) ?? [];

/** A lifeless copy: nothing in it can be found, focused or read as a row. */
function clone(element: HTMLElement, scrolls: Map<HTMLElement, number>) {
  const copy = element.cloneNode(true) as HTMLElement;
  const originals = element.querySelectorAll<HTMLElement>(GROUP);
  copiedScrolls.set(
    copy,
    [...copy.querySelectorAll<HTMLElement>(GROUP)].map((el, i) => [el, scrolls.get(originals[i]!) ?? 0]),
  );
  for (const el of [copy, ...copy.querySelectorAll("*")]) {
    for (const name of ["id", "data-timeline-row-id", "data-message-role", "data-tool-group-scroll"]) el.removeAttribute(name);
  }
  return copy;
}
