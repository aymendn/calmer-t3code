import { useGT } from "gt-react";
import { useRef, type KeyboardEvent, type PointerEvent } from "react";

const KEY = "calmer:details-width";
const PROPERTY = "--thread-details-panel-width";
const MIN = 250;
const MAX = 420;
/** What the chat keeps beside docked details: its 40rem minimum and gutters. */
const CHAT = 740;

function stored() {
  try {
    const width = Number(localStorage.getItem(KEY));
    return width >= MIN && width <= MAX ? width : null;
  } catch {
    return null;
  }
}

/* On the root, because the popover the details turn into without room is as wide. */
function apply(root: HTMLElement, width: number | null) {
  if (width === null) root.style.removeProperty(PROPERTY);
  else root.style.setProperty(PROPERTY, `${width}px`);
  try {
    if (width === null) localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, String(width));
  } catch {
    // Without storage the width lasts until the window closes.
  }
}

if (typeof document !== "undefined" && stored() !== null) apply(document.documentElement, stored());

/* Out of the component, where the compiler would drop a read whose value goes unused. */
function settle(dock: HTMLElement) {
  void dock.offsetWidth;
  dock.removeAttribute("data-resizing");
}

/** The line between the chat and its docked details, as a handle. */
export function DetailsResizer({ dock }: { readonly dock: HTMLElement }) {
  const gt = useGT();
  const drag = useRef<{ x: number; from: number; width: number } | null>(null);
  const root = dock.ownerDocument.documentElement;
  const clamp = (width: number) => {
    const card = dock.parentElement?.clientWidth ?? Number.POSITIVE_INFINITY;
    return Math.round(Math.max(MIN, Math.min(MAX, card - CHAT, width)));
  };
  const end = (event: PointerEvent<HTMLDivElement>) => {
    if (!drag.current) return;
    const { from, width } = drag.current;
    drag.current = null;
    delete event.currentTarget.dataset.dragging;
    if (width !== from) apply(root, width);
    dock.style.removeProperty(PROPERTY);
    // The width it ends at is already on screen, so nothing is left to animate.
    settle(dock);
  };
  const resize = (width: number | null) => {
    dock.setAttribute("data-resizing", "");
    apply(root, width);
    settle(dock);
  };
  return (
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label={gt`Resize details`}
      tabIndex={0}
      className="cal-dock-resizer"
      onPointerDown={(event) => {
        if (event.button !== 0) return;
        event.preventDefault();
        event.currentTarget.setPointerCapture(event.pointerId);
        event.currentTarget.dataset.dragging = "";
        dock.setAttribute("data-resizing", "");
        const from = dock.offsetWidth;
        drag.current = { x: event.clientX, from, width: from };
      }}
      onPointerMove={(event) => {
        if (!drag.current) return;
        const width = clamp(drag.current.from + drag.current.x - event.clientX);
        if (width === drag.current.width) return;
        drag.current.width = width;
        // Only the dock while it moves: the root would restyle the whole page each frame.
        dock.style.setProperty(PROPERTY, `${width}px`);
      }}
      onPointerUp={end}
      onPointerCancel={end}
      onDoubleClick={() => resize(null)}
      onKeyDown={(event: KeyboardEvent) => {
        const step = event.key === "ArrowLeft" ? 16 : event.key === "ArrowRight" ? -16 : 0;
        if (!step) return;
        event.preventDefault();
        resize(clamp(dock.offsetWidth + step));
      }}
    />
  );
}
