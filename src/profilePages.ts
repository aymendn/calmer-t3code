import type { ProjectIconOverride } from "@t3tools/contracts/project";
import { flushSync } from "react-dom";
import { create } from "zustand";

import { deriveProjectIdentity } from "~/projectIdentity";

/* Profiles work like Arc's Spaces: each is a page of the sidebar with its own icon and projects.
 * The first page is always every project. */

export interface Profile {
  readonly id: string;
  readonly name: string;
  readonly icon: ProjectIconOverride | null;
  /** Project keys; none means every project. */
  readonly keys: readonly string[];
}

export const ALL: Profile = { id: "all", name: "All projects", icon: null, keys: [] };
const STORAGE = "calmer.profiles.v1";
const ACTIVE = "calmer.profile.active";

export function nameIcon(name: string): ProjectIconOverride {
  const { monogram, color } = deriveProjectIdentity(name);
  return { kind: "monogram", text: monogram, color };
}

function readProfiles(): Profile[] {
  try {
    const seen = new Set([ALL.id]);
    return (JSON.parse(localStorage.getItem(STORAGE) ?? "[]") as Partial<Profile>[]).flatMap((p) => {
      if (typeof p?.name !== "string" || !Array.isArray(p.keys)) return [];
      // Profiles saved before they had icons carry only a name and projects.
      const id = typeof p.id === "string" ? p.id : `name:${p.name}`;
      if (seen.has(id)) return [];
      seen.add(id);
      const icon = p.icon && typeof p.icon.kind === "string" ? p.icon : nameIcon(p.name);
      return [{ id, name: p.name, icon, keys: p.keys.filter((k) => typeof k === "string") }];
    });
  } catch {
    return [];
  }
}

function readActive() {
  try {
    return sessionStorage.getItem(ACTIVE) ?? localStorage.getItem(ACTIVE) ?? ALL.id;
  } catch {
    return ALL.id;
  }
}

interface ProfilesState {
  readonly profiles: readonly Profile[];
  readonly activeId: string;
  /** The profile in the editor; a new one has an id no saved profile has. */
  readonly editing: Profile | null;
}

export const useProfiles = create<ProfilesState>(() => ({
  profiles: readProfiles(),
  activeId: readActive(),
  editing: null,
}));

if (typeof window !== "undefined") {
  window.addEventListener("storage", (event) => {
    if (event.key === STORAGE) useProfiles.setState({ profiles: readProfiles() });
  });
}

/** False when this device refuses to store them. */
export function saveProfiles(profiles: readonly Profile[]): boolean {
  try {
    localStorage.setItem(STORAGE, JSON.stringify(profiles));
  } catch {
    return false;
  }
  useProfiles.setState({ profiles });
  return true;
}

function activate(id: string) {
  useProfiles.setState({ activeId: id });
  try {
    sessionStorage.setItem(ACTIVE, id);
    localStorage.setItem(ACTIVE, id);
  } catch {}
}

/** The page on screen, or null while the project filter shows something no profile does. */
export function activeProfile(
  pages: readonly Profile[],
  activeId: string,
  selection: readonly string[],
  projectKeys: ReadonlySet<string>,
): Profile | null {
  const shows = (page: Profile) => {
    // A profile keeps the projects that are gone for now; the filter reports only those it has.
    const keys = page.keys.filter((key) => projectKeys.has(key));
    return [keys, page.keys].some(
      (set) => set.length === selection.length && set.every((key) => selection.includes(key)),
    );
  };
  return pages.find((page) => page.id === activeId && shows(page)) ?? pages.find(shows) ?? null;
}

/**
 * Opening a thread the profile hides turns to a profile that has it, or to every project, rather
 * than slipping a stranger's project into the profile. Null leaves a hand-picked filter to T3.
 */
export function scopeForReveal(selection: readonly string[], projectKey: string): readonly string[] | null {
  const { profiles } = useProfiles.getState();
  const known = new Set(profiles.flatMap((p) => p.keys));
  for (const key of selection) known.add(key);
  if (!activeProfile(profiles, "", selection, known)) return null;
  return profiles.find((p) => p.keys.includes(projectKey))?.keys ?? [];
}

/* ---- Turning pages ---- */

export interface PagerView {
  readonly pages: readonly Profile[];
  readonly active: Profile | null;
  readonly selection: readonly string[];
  /** Off while the list is searching or a row is being dragged. */
  readonly enabled: boolean;
  readonly apply: (keys: readonly string[]) => void;
}

interface Turn {
  readonly ghosts: readonly HTMLElement[];
  readonly animations: readonly Animation[];
}

const reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
/** OpenCode's SIDE spring, 0.30, critically damped. */
const OMEGA = (2 * Math.PI) / 0.3;
const SETTLE_MS = 440;
const FRAMES = 32;
const SPRING = Array.from({ length: FRAMES + 1 }, (_, i) => {
  if (i === FRAMES) return 1;
  const t = (i / FRAMES) * (SETTLE_MS / 1000);
  return 1 - (1 + OMEGA * t) * Math.exp(-OMEGA * t);
});

const viewportOf = (root: HTMLElement) =>
  root
    .querySelector('[data-slot="sidebar-content"]')
    ?.closest<HTMLElement>('[data-slot="scroll-area-viewport"]') ?? null;
const titleOf = (root: HTMLElement) => root.querySelector<HTMLElement>("[data-cal-profile-title]");

function ghostOf(live: HTMLElement) {
  const ghost = live.cloneNode(true) as HTMLElement;
  for (const node of [ghost, ...ghost.querySelectorAll("*")]) {
    // SVG ids stay: gradients and masks refer to them.
    if (!(node instanceof SVGElement)) node.removeAttribute("id");
    node.removeAttribute("data-thread-item");
    node.removeAttribute("data-testid");
  }
  ghost.setAttribute("aria-hidden", "true");
  ghost.setAttribute("data-cal-ghost", "");
  ghost.removeAttribute("data-cal-profile-title");
  ghost.inert = true;
  Object.assign(ghost.style, {
    position: "absolute",
    left: `${live.offsetLeft}px`,
    top: `${live.offsetTop}px`,
    width: `${live.offsetWidth}px`,
    height: `${live.offsetHeight}px`,
    pointerEvents: "none",
  });
  return ghost;
}

/**
 * Moves the sidebar between profiles. The list can only show one filter at a time, so a turn shows
 * the next profile for real at once, off to the side, and slides a copy of the old page out with it.
 */
export function createPager(root: HTMLElement, view: () => PagerView) {
  let turn: Turn | null = null;

  const show = (id: string, keys: readonly string[]) =>
    flushSync(() => {
      activate(id);
      view().apply(keys);
    });

  function slide(to: Profile, direction: 1 | -1) {
    const pages = [viewportOf(root), titleOf(root)].filter((el) => el !== null);
    const pill = root.querySelector<HTMLElement>(".cal-strip-pill");
    const pillFrom = activeIconLeft();
    const scrollTop = pages[0]?.scrollTop ?? 0;
    const ghosts = pages.map(ghostOf);
    root.setAttribute("data-cal-paging", "");
    show(to.id, to.keys);
    const pillTo = activeIconLeft();
    const run = (el: HTMLElement, from: number, to: number) =>
      el.animate(
        SPRING.map((progress) => ({ transform: `translateX(${from + (to - from) * progress}px)` })),
        { duration: SETTLE_MS, fill: "forwards" },
      );
    const animations: Animation[] = [];
    pages.forEach((live, i) => {
      const ghost = ghosts[i]!;
      if (!live.isConnected || !live.parentElement) return;
      live.parentElement.append(ghost);
      if (i === 0) ghost.scrollTop = scrollTop;
      const width = live.parentElement.clientWidth * direction;
      animations.push(run(live, width, 0), run(ghost, 0, -width));
    });
    if (pill && pillFrom !== null && pillTo !== null) animations.push(run(pill, pillFrom, pillTo));
    turn = { ghosts, animations };
    if (animations[0]) animations[0].onfinish = end;
    else end();
  }

  function clear() {
    for (const animation of turn?.animations ?? []) {
      animation.onfinish = null;
      animation.cancel();
    }
    for (const ghost of turn?.ghosts ?? []) ghost.remove();
    turn = null;
  }

  function end() {
    clear();
    rest();
    // Next frame: the selection highlight re-syncs first, and must not glide in from the old page.
    requestAnimationFrame(() => {
      if (!turn) root.removeAttribute("data-cal-paging");
    });
  }

  function activeIconLeft() {
    return root.querySelector<HTMLElement>('.cal-strip [aria-current="true"]')?.offsetLeft ?? null;
  }
  /** Puts the highlight under the active icon; a turn in progress moves it itself. */
  function rest() {
    if (turn) return;
    const pill = root.querySelector<HTMLElement>(".cal-strip-pill");
    const left = activeIconLeft();
    if (!pill) return;
    pill.style.opacity = left === null ? "0" : "1";
    if (left !== null) pill.style.transform = `translateX(${left}px)`;
  }

  function turnTo(id: string) {
    if (turn) end();
    const { pages, active, enabled } = view();
    const to = pages.find((page) => page.id === id);
    if (!to || active?.id === id) return;
    const from = pages.findIndex((page) => page.id === (active?.id ?? useProfiles.getState().activeId));
    if (!enabled || reduced() || pages[from] === to) {
      show(to.id, to.keys);
      return rest();
    }
    slide(to, pages.indexOf(to) >= from ? 1 : -1);
  }

  return {
    turnTo,
    rest,
    dispose() {
      clear();
      root.removeAttribute("data-cal-paging");
    },
  };
}
