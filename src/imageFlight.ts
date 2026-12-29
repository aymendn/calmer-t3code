/* The image viewer's motion, after OpenCode Desktop: a thumbnail grows into the viewer and shrinks
 * back to where it came from. Transforms, clips and opacity only; nothing here lays out the page. */

const SCRIM = '[data-slot="dialog-backdrop"]';

function motion(element: Element, name = "--cal-fold") {
  const view = element.ownerDocument.defaultView;
  if (!view || view.matchMedia("(prefers-reduced-motion: reduce)").matches) return null;
  const style = view.getComputedStyle(element.ownerDocument.documentElement);
  // The build may shorten 200ms to .2s.
  const value = style.getPropertyValue(name).trim();
  const duration = Number.parseFloat(value) * (value.endsWith("ms") ? 1 : 1000);
  const easing = style.getPropertyValue("--cal-spring").trim();
  return duration && easing ? { duration, easing } : null;
}

/** Laid out and not scrolled out of its list: flying to a clipped thumbnail lands on nothing. */
function onScreen(image: HTMLElement) {
  const box = image.getBoundingClientRect();
  if (!box.width || !box.height || !image.checkVisibility({ visibilityProperty: true })) return false;
  const x = box.left + box.width / 2;
  const y = box.top + box.height / 2;
  const { innerWidth, innerHeight } = image.ownerDocument.defaultView!;
  if (x < 0 || y < 0 || x > innerWidth || y > innerHeight) return false;
  for (let node = image.parentElement; node && node !== image.ownerDocument.body; node = node.parentElement) {
    if (getComputedStyle(node).overflow === "visible") continue;
    const clip = node.getBoundingClientRect();
    if (x < clip.left || x > clip.right || y < clip.top || y > clip.bottom) return false;
  }
  return true;
}

/** The page's own picture of what the viewer shows. `opener` settles which, when it is there twice. */
function thumbnailOf(viewport: HTMLElement, opener: Element | null, isFirst: boolean) {
  const src = viewport.querySelector("img")?.currentSrc;
  const candidates = Array.from(viewport.ownerDocument.images).filter(
    (image) => !image.closest('[data-slot="media-dialog-popup"]') && onScreen(image),
  );
  const same = candidates.filter((image) => src && image.currentSrc === src);
  const near = (image: Element) => Boolean(opener?.contains(image));
  return same.find(near) ?? same[0] ?? (isFirst ? candidates.find(near) : undefined) ?? null;
}

/** The viewer's box drawn exactly over the thumbnail, cropped as the thumbnail crops. */
function overThumbnail(box: DOMRect, thumbnail: HTMLImageElement): Keyframe {
  const at = thumbnail.getBoundingClientRect();
  const style = getComputedStyle(thumbnail);
  const fit = style.objectFit === "contain" || style.objectFit === "scale-down" ? Math.min : Math.max;
  const scale = fit(at.width / box.width, at.height / box.height);
  const [px, py] = style.objectPosition
    .split(" ")
    .map((part) => (part.endsWith("%") ? Number.parseFloat(part) / 100 : 0.5));
  const left = (at.width - box.width * scale) * (px ?? 0.5);
  const top = (at.height - box.height * scale) * (py ?? 0.5);
  const crop = (hidden: number) => `${Math.max(0, hidden) / scale}px`;
  const right = left + box.width * scale - at.width;
  const bottom = top + box.height * scale - at.height;
  // The rounding often belongs to the button around the picture.
  const radius = Math.max(
    Number.parseFloat(style.borderTopLeftRadius) || 0,
    Number.parseFloat(getComputedStyle(thumbnail.parentElement!).borderTopLeftRadius) || 0,
  );
  return {
    transformOrigin: "0 0",
    transform: `translate(${at.left + left - box.left}px, ${at.top + top - box.top}px) scale(${scale})`,
    clipPath: `inset(${crop(-top)} ${crop(right)} ${crop(bottom)} ${crop(-left)} round ${radius / scale}px)`,
  };
}

/** In place; the clip ends well outside the box so it never cuts the shadow. */
const RESTING: Keyframe = {
  transformOrigin: "0 0",
  transform: "none",
  clipPath: "inset(-80px -80px -80px -80px round 8px)",
};

const hide = (thumbnail: Element, duration: number) =>
  thumbnail.animate([{ opacity: 0 }, { opacity: 0 }], { duration });

/** Call once the picture has its size. `from` is how the reader got here. */
export function showImage(viewport: HTMLElement, opener: Element | null, from: "open" | -1 | 1) {
  viewport.dataset.calShown = "";
  const timing = motion(viewport);
  if (!timing) return;
  if (from !== "open") {
    viewport.animate([{ opacity: 0, transform: `translateX(${from * 16}px)` }, {}], timing);
    return;
  }
  const thumbnail = thumbnailOf(viewport, opener, true);
  if (!thumbnail) {
    viewport.animate([{ opacity: 0, transform: "scale(0.96)" }, {}], timing);
    return;
  }
  viewport.animate([overThumbnail(viewport.getBoundingClientRect(), thumbnail), RESTING], timing);
  hide(thumbnail, timing.duration);
}

/**
 * The viewer unmounts at once, so focus and Back behave as before; what flies home is its own
 * picture, taken from the removed dialog. Call before closing, then run the result after.
 */
export function leaveImage(popup: HTMLElement | null, opener: Element | null, isFirst: boolean) {
  const timing = popup && motion(popup);
  if (!timing) return () => {};
  const page = popup.ownerDocument;
  const viewport = popup.querySelector<HTMLElement>("[data-cal-shown]");
  const box = viewport?.getBoundingClientRect();
  const thumbnail = viewport && thumbnailOf(viewport, opener, isFirst);
  // Zoomed in, the viewer shows a part of the picture that the thumbnail does not match.
  const zoomed = viewport
    ? viewport.scrollWidth > viewport.clientWidth + 1 || viewport.scrollHeight > viewport.clientHeight + 1
    : false;
  const home = box && thumbnail && !zoomed ? overThumbnail(box, thumbnail) : null;
  const behind = Array.from(page.querySelectorAll(SCRIM)).at(-1);
  const color = behind && getComputedStyle(behind).backgroundColor;
  const opacity = behind && getComputedStyle(behind).opacity;

  return () => {
    if (popup.isConnected) return;
    const ghost = page.createElement("div");
    ghost.dataset.calGhost = "";
    ghost.ariaHidden = "true";
    ghost.inert = true;
    ghost.style.cssText = "position:fixed;inset:0;z-index:60;pointer-events:none;overflow:hidden";
    const scrim = page.createElement("div");
    scrim.style.cssText = "position:absolute;inset:0";
    if (color) scrim.style.backgroundColor = color;
    ghost.append(scrim);
    if (viewport && box) {
      Object.assign(viewport.style, {
        position: "absolute",
        left: `${box.left}px`,
        top: `${box.top}px`,
        width: `${box.width}px`,
        height: `${box.height}px`,
        maxWidth: "none",
        maxHeight: "none",
        margin: "0",
        overflow: "hidden",
      });
      ghost.append(viewport);
    }
    page.body.append(ghost);
    const done = scrim.animate([{ opacity: opacity ?? 1 }, { opacity: 0 }], { ...timing, fill: "forwards" });
    if (viewport) {
      viewport.animate(home ? [RESTING, home] : [{}, { opacity: 0, transform: "scale(0.96)" }], {
        ...timing,
        fill: "forwards",
      });
      if (home && thumbnail) hide(thumbnail, timing.duration);
    }
    done.onfinish = done.oncancel = () => ghost.remove();
  };
}
