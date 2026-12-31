import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { ChevronUp } from "lucide-react";
import { Popover, PopoverPopup, PopoverTrigger } from "../components/ui/popover";
import { ComposerBannerStack, type ComposerBannerStackItem } from "../components/chat/ComposerBannerStack";

/** Leaves a fading copy of a request's card in the dock when the card goes, so the dock does not close empty. */
function fadeAway(card: HTMLDivElement) {
  return () => {
    const frame = card.closest(".cal-dock-frame");
    if (!frame || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const copy = card.cloneNode(true) as HTMLDivElement;
    copy.classList.add("cal-request-gone");
    copy.style.width = `${card.offsetWidth}px`;
    copy.style.animation = "none";
    copy.inert = true;
    copy.ariaHidden = "true";
    frame.append(copy);
    const fade = copy.animate(
      { opacity: [1, 0], filter: ["blur(0)", "blur(4px)"] },
      { duration: 170, easing: "ease-out", fill: "forwards" },
    );
    fade.onfinish = fade.oncancel = () => copy.remove();
  };
}

/**
 * Better T3-inspired morphing StatusDock above the composer.
 * One persistent frame smoothly animates width, height, border-radius, and opacity
 * using OpenCode's Rune spring curves as the thread moves between states.
 */
export function Status({
  label,
  request,
  started,
  notices,
}: {
  label: string | null;
  /** What the thread waits on the user for. It opens the dock into a card with the answers in it. */
  request: { readonly key: string; readonly label: string; readonly card: ReactNode } | null;
  started: string | null;
  notices: readonly ComposerBannerStackItem[];
}) {
  const [now, tick] = useState(Date.now);
  const [open, setOpen] = useState(false);
  const [folded, setFolded] = useState<string | null>(null);
  const frameRef = useRef<HTMLDivElement | null>(null);
  const innerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!started || notices.length) return;
    const timer = setInterval(() => tick(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [started, notices.length]);

  const notice = notices[0];
  const visible = Boolean(notice || label || request);
  const requestOpen = request !== null && folded !== request.key;

  // Measure natural inner content size and apply it to the morphing outer frame.
  useLayoutEffect(() => {
    const frame = frameRef.current;
    const inner = innerRef.current;
    if (!frame || !inner || !visible) return;
    const sync = () => {
      // Layout size: client rects shrink with the frame's own entrance scale.
      if (inner.offsetWidth > 0) frame.style.width = `${inner.offsetWidth + 1}px`;
      if (inner.offsetHeight > 0) frame.style.height = `${inner.offsetHeight}px`;
    };
    sync();
    const observer = new ResizeObserver(sync);
    observer.observe(inner);
    return () => observer.disconnect();
  }, [visible, label, notice, notices.length, open, request?.key, requestOpen]);

  if (!visible) return null;

  const elapsed = started ? Math.max(0, Math.floor((now - Date.parse(started)) / 1000)) : 0;
  const elapsedText =
    elapsed > 0
      ? elapsed < 60
        ? `${elapsed}s`
        : `${Math.floor(elapsed / 60)}m ${elapsed % 60}s`
      : null;

  const attention = Boolean(
    notice ||
      request ||
      label === "Approval needed" ||
      label === "Waiting for input",
  );
  const spinning = Boolean(!notice && !attention && started);

  const noticeLabel = notice
    ? notice.id.startsWith("branch-mismatch:")
      ? "Branch changed"
      : "Usage limits"
    : null;

  return (
    <div className="cal-dock">
      <div
        ref={frameRef}
        className="cal-dock-frame"
        data-attention={attention ? "" : undefined}
        data-open={open ? "" : undefined}
        data-request={requestOpen ? "" : undefined}
      >
        <div ref={innerRef} className="cal-dock-inner">
          {request ? (
            <div className="cal-request" key={request.key}>
              {requestOpen ? <div className="cal-request-card" ref={fadeAway}>{request.card}</div> : null}
              <button
                type="button"
                className="cal-pill"
                data-attention=""
                aria-expanded={requestOpen}
                onClick={() => setFolded(requestOpen ? request.key : null)}
              >
                <span className="cal-pill-dot" data-attention="" aria-hidden />
                <span className="cal-pill-label">{request.label}</span>
                <ChevronUp size={13} strokeWidth={1.6} className="cal-pill-chevron" aria-hidden />
              </button>
            </div>
          ) : notice ? (
            <Popover open={open} onOpenChange={setOpen}>
              <PopoverTrigger className="cal-pill" data-attention="">
                <span className="cal-pill-dot" data-attention="" aria-hidden />
                <span className="cal-pill-label" key={noticeLabel}>
                  {noticeLabel}
                </span>
                {notices.length > 1 && (
                  <span className="cal-pill-count">+{notices.length - 1}</span>
                )}
                <ChevronUp size={13} strokeWidth={1.6} className="cal-pill-chevron" aria-hidden />
              </PopoverTrigger>
              <PopoverPopup width="lg" side="top" padding="compact">
                <ComposerBannerStack items={notices} detached />
              </PopoverPopup>
            </Popover>
          ) : (
            <div className="cal-pill" role="status" aria-live="polite">
              {spinning ? (
                <span className="cal-pill-spinner" aria-hidden />
              ) : (
                <span
                  className="cal-pill-dot"
                  data-attention={attention ? "" : undefined}
                  aria-hidden
                />
              )}
              <span className="cal-pill-label" key={label}>
                {label}
              </span>
              {elapsedText && <time aria-hidden>{elapsedText}</time>}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
