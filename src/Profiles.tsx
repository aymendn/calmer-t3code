import { useNavigate } from "@tanstack/react-router";
import { ChartNoAxesColumn, ChevronDown, Clock, LayoutGrid, Pencil, Plus } from "lucide-react";
import { lazy, Suspense, useLayoutEffect, useRef, useState } from "react";

import { showContextMenuFallback } from "~/contextMenuFallback";
import { ProjectIconGlyph } from "~/components/ProjectFavicon";
import { Menu, MenuItem, MenuPopup, MenuSeparator, MenuTrigger } from "~/components/ui/menu";
import { Popover, PopoverPopup, PopoverTrigger } from "~/components/ui/popover";
import { SharedTooltipTrigger } from "~/components/ui/shared-tooltip";
import { useSidebarMobile } from "~/components/ui/sidebar";
import { observeResize } from "~/lib/observeResize";
import type { SidebarProjectSnapshot } from "~/sidebarProjectGrouping";
import { ALL, activeProfile, createPager, type PagerView, type Profile, saveProfiles, useProfiles } from "./profilePages";

const ProfileEditor = lazy(() => import("./ProfileEditor"));

/** The sidebar has one pager; its title and its strip both turn it. */
let turnTo: (id: string) => void = () => {};

function useSidebarProfiles(projects: readonly SidebarProjectSnapshot[], selection: readonly string[]) {
  const profiles = useProfiles((state) => state.profiles);
  const activeId = useProfiles((state) => state.activeId);
  const pages = [ALL, ...profiles];
  const active = activeProfile(pages, activeId, selection, new Set(projects.map((p) => p.projectKey)));
  return { pages, active };
}

const STARTERS = [
  ["briefcase", "blue"],
  ["rocket", "violet"],
  ["palette", "pink"],
  ["book-open", "amber"],
  ["flask-conical", "emerald"],
] as const;

function create(keys: readonly string[]) {
  const [name, color] = STARTERS[useProfiles.getState().profiles.length % STARTERS.length]!;
  useProfiles.setState({
    editing: { id: crypto.randomUUID(), name: "", icon: { kind: "lucide", name, color }, keys },
  });
}

function move(id: string, by: 1 | -1) {
  const next = [...useProfiles.getState().profiles];
  const at = next.findIndex((p) => p.id === id);
  const [moved] = next.splice(at, 1);
  if (moved) next.splice(at + by, 0, moved);
  saveProfiles(next);
}

function ProfileIcon({ profile }: { readonly profile: Profile }) {
  return profile.icon ? (
    <ProjectIconGlyph icon={profile.icon} className="size-4" />
  ) : (
    <LayoutGrid className="size-4" aria-hidden />
  );
}

/** The open profile's name, over its list. */
export function ProfileHeader({
  projects,
  selection,
  threads,
}: {
  readonly projects: readonly SidebarProjectSnapshot[];
  readonly selection: readonly string[];
  readonly threads: readonly { createdAt: string }[];
}) {
  const [activity, setActivity] = useState(false);
  const navigate = useNavigate();
  const { isMobile, setOpenMobile } = useSidebarMobile();
  const { active } = useSidebarProfiles(projects, selection);
  const label =
    active?.name ??
    projects
      .filter((p) => selection.includes(p.projectKey))
      .map((p) => p.displayName)
      .join(", ");
  return (
    <div className="cal-profiles">
      <div className="cal-title-track">
        <div data-cal-profile-title="">
          <Menu>
            <MenuTrigger className="cal-switch" aria-label={`Profile, ${label}`}>
              {active?.icon ? <ProfileIcon profile={active} /> : null}
              <span dir="auto">{label}</span>
              <ChevronDown size={13} strokeWidth={1.6} />
            </MenuTrigger>
            <MenuPopup align="start">
              {active && active !== ALL ? (
                <>
                  <MenuItem onClick={() => useProfiles.setState({ editing: active })}>
                    <Pencil />
                    Edit profile
                  </MenuItem>
                  <MenuSeparator />
                </>
              ) : null}
              <MenuItem onClick={() => create(active ? [] : selection)}>
                <Plus />
                {active ? "New profile" : "Save as profile"}
              </MenuItem>
              <MenuSeparator />
              <MenuItem
                onClick={() => {
                  if (isMobile) setOpenMobile(false);
                  void navigate({ to: "/settings/scheduled-tasks" });
                }}
              >
                <Clock />
                Automations
              </MenuItem>
            </MenuPopup>
          </Menu>
        </div>
      </div>
      <Popover open={activity} onOpenChange={setActivity}>
        <PopoverTrigger className="cal-chart" data-cal-quiet="" aria-label="Thread activity" title="Thread activity">
          <ChartNoAxesColumn size={16} strokeWidth={1.6} />
        </PopoverTrigger>
        <PopoverPopup align="start" width="md" padding="none">
          {activity && <Activity threads={threads} />}
        </PopoverPopup>
      </Popover>
    </div>
  );
}

/** Every profile as an icon under the list, like Arc's Spaces. Too many shrink to dots. */
export function ProfileStrip({
  projects,
  selection,
  apply,
  enabled,
}: Pick<PagerView, "selection" | "apply" | "enabled"> & {
  readonly projects: readonly SidebarProjectSnapshot[];
}) {
  const { pages, active } = useSidebarProfiles(projects, selection);
  const editing = useProfiles((state) => state.editing);
  const stripRef = useRef<HTMLDivElement>(null);
  const pagerRef = useRef<ReturnType<typeof createPager> | null>(null);
  const viewRef = useRef<PagerView>({ pages, active, selection, apply, enabled });
  const [fits, setFits] = useState(Number.POSITIVE_INFINITY);

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- the pager reads the committed view when a click turns it, and the highlight follows the laid-out icon
  useLayoutEffect(() => {
    viewRef.current = { pages, active, selection, apply, enabled };
    pagerRef.current?.rest();
  });

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- follows the strip's size for as long as the sidebar is mounted
  useLayoutEffect(() => {
    const strip = stripRef.current;
    const root = strip?.closest<HTMLElement>("[data-app-sidebar]") ?? strip?.parentElement;
    if (!strip || !root) return;
    const pager = createPager(root, () => viewRef.current);
    pagerRef.current = pager;
    turnTo = pager.turnTo;
    pager.rest();
    const stopResize = observeResize(strip, () => {
      const rem = Number.parseFloat(getComputedStyle(document.documentElement).fontSize);
      setFits(Math.floor(strip.clientWidth / (rem * 2.25)));
      pager.rest();
    });
    return () => {
      stopResize();
      pager.dispose();
      pagerRef.current = null;
      turnTo = () => {};
    };
  }, []);

  return (
    <div className="cal-strip-row" data-empty={pages.length === 1 || undefined}>
      <div ref={stripRef} className="cal-strip" role="group" aria-label="Profiles" data-dots={pages.length > fits || undefined}>
        <i className="cal-strip-pill" aria-hidden />
        {pages.map((page, i) => (
          <SharedTooltipTrigger
            key={page.id}
            side="top"
            label={page.name}
            render={
              <button
                type="button"
                aria-label={page.name}
                aria-current={active?.id === page.id ? "true" : undefined}
                onClick={() => turnTo(page.id)}
                onDoubleClick={() => {
                  if (page !== ALL) useProfiles.setState({ editing: page });
                }}
                onContextMenu={(event) => {
                  event.preventDefault();
                  void showContextMenuFallback(
                    [
                      ...(page === ALL
                        ? []
                        : [
                            { id: "edit" as const, label: "Edit profile" },
                            { id: "left" as const, label: "Move left", disabled: i === 1 },
                            { id: "right" as const, label: "Move right", disabled: i === pages.length - 1 },
                          ]),
                      { id: "new" as const, label: "New profile" },
                    ],
                    { x: event.clientX, y: event.clientY },
                  ).then((picked) => {
                    if (picked === "edit") useProfiles.setState({ editing: page });
                    else if (picked === "new") create([]);
                    else if (picked) move(page.id, picked === "left" ? -1 : 1);
                  });
                }}
              />
            }
          >
            <ProfileIcon profile={page} />
          </SharedTooltipTrigger>
        ))}
      </div>
      <SharedTooltipTrigger
        side="top"
        label="New profile"
        render={
          <button
            type="button"
            className="cal-strip-add"
            aria-label="New profile"
            onClick={() => create(active ? [] : selection)}
          />
        }
      >
        <Plus size={15} strokeWidth={1.6} />
      </SharedTooltipTrigger>
      {editing ? (
        <Suspense fallback={null}>
          <ProfileEditor key={editing.id} profile={editing} projects={projects} turnTo={(id) => turnTo(id)} />
        </Suspense>
      ) : null}
    </div>
  );
}

function Activity({ threads }: { readonly threads: readonly { createdAt: string }[] }) {
  const [day, setDay] = useState<number | null>(null);
  const today = new Date();
  const dates = Array.from(
    { length: 140 },
    (_, i) => new Date(today.getFullYear(), today.getMonth(), today.getDate() - 139 + i),
  );
  const counts = new Map<string, number>();
  for (const t of threads) {
    const date = new Date(t.createdAt).toDateString();
    counts.set(date, (counts.get(date) ?? 0) + 1);
  }
  const values = dates.map((d) => counts.get(d.toDateString()) ?? 0);
  const max = Math.max(1, ...values);
  const week = values.slice(-7);
  const total = week.reduce((a, b) => a + b, 0);

  return (
    <div className="cal-activity">
      <strong>New threads</strong>
      <small>Across projects · last 7 days</small>
      <div className="cal-bars" aria-label={`${total} new threads this week`}>
        {week.map((v, i) => (
          <div key={i}>
            <span>{v}</span>
            <i style={{ height: 2 + (v / Math.max(1, ...week)) * 42 }} />
            {dates[i + 133]?.toLocaleDateString(undefined, { weekday: "short" })}
          </div>
        ))}
      </div>
      <div className="cal-grid" onPointerLeave={() => setDay(null)}>
        {values.map((v, i) => (
          <i
            key={i}
            onPointerEnter={() => setDay(i)}
            data-empty={v === 0 ? "" : undefined}
            style={{
              opacity: v ? 0.4 + 0.6 * Math.sqrt(v / max) : 1,
              animationDelay: `${Math.floor(i / 7) * 14}ms`,
            }}
          />
        ))}
      </div>
      <small>
        {day === null
          ? `Last 20 weeks · ${values.reduce((a, b) => a + b, 0)} threads`
          : `${dates[day]?.toLocaleDateString()} · ${values[day]} new`}
      </small>
    </div>
  );
}
