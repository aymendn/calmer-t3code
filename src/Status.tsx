import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { ChevronUp } from "lucide-react";
import { Popover, PopoverPopup, PopoverTrigger } from "../components/ui/popover";
import { ComposerBannerStack, type ComposerBannerStackItem } from "../components/chat/ComposerBannerStack";

/**
 * Better T3-inspired morphing StatusDock above the composer.
 * One persistent frame smoothly animates width, height, border-radius, and opacity
 * using OpenCode's Rune spring curves as the thread moves between states.
 */
export function Status({
  label,
  started,
  notices,
}: {
  label: string | null;
  started: string | null;
  notices: readonly ComposerBannerStackItem[];
}) {
  const [now, tick] = useState(Date.now);
  const [open, setOpen] = useState(false);
  const frameRef = useRef<HTMLDivElement | null>(null);
  const innerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!started || notices.length) return;
    const timer = setInterval(() => tick(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [started, notices.length]);

  const notice = notices[0];
  const visible = Boolean(notice || label);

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
  }, [visible, label, notice, notices.length, open]);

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
      >
        <div ref={innerRef} className="cal-dock-inner">
          {notice ? (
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
