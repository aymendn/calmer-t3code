import type { ProjectIconColor, ProjectIconOverride } from "@t3tools/contracts/project";
import { useMessages } from "gt-react";
import { createElement, type KeyboardEvent, useRef, useState } from "react";

import { ProjectIconGlyph } from "~/components/ProjectFavicon";
import { Popover, PopoverPopup, PopoverTrigger } from "~/components/ui/popover";
import { lucideIconByName } from "~/lib/lucideIconByName";
import { deriveProjectIdentity } from "~/projectIdentity";
import {
  filterProjectIconNames,
  firstEmoji,
  PROJECT_EMOJIS,
  PROJECT_ICON_COLORS,
  projectIconColorClassName,
} from "~/projectIconOptions";

const COLORS: readonly ProjectIconColor[] = [
  "gray",
  "red",
  "orange",
  "yellow",
  "green",
  "blue",
  "violet",
  "pink",
];

/** Picking an icon applies it and closes; there is nothing to confirm. */
export function IconPopover({
  icon,
  name,
  onPick,
}: {
  readonly icon: ProjectIconOverride;
  readonly name: string;
  readonly onPick: (icon: ProjectIconOverride) => void;
}) {
  const [open, setOpen] = useState(false);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger type="button" className="cal-editor-icon" aria-label="Choose icon" title="Choose icon">
        <ProjectIconGlyph icon={icon} className="size-5.5" />
      </PopoverTrigger>
      <PopoverPopup align="start" sideOffset={6} padding="none">
        <Choices icon={icon} name={name} onPick={onPick} close={() => setOpen(false)} />
      </PopoverPopup>
    </Popover>
  );
}

function Choices({
  icon,
  name,
  onPick,
  close,
}: {
  readonly icon: ProjectIconOverride;
  readonly name: string;
  readonly onPick: (icon: ProjectIconOverride) => void;
  readonly close: () => void;
}) {
  const m = useMessages();
  const grid = useRef<HTMLDivElement>(null);
  const [tab, setTab] = useState<"emoji" | "icons">(icon.kind === "emoji" ? "emoji" : "icons");
  const [query, setQuery] = useState("");
  const [color, setColor] = useState<ProjectIconColor>(icon.kind === "emoji" ? "blue" : icon.color);

  const search = query.trim().toLowerCase();
  const pasted = firstEmoji(query);
  const emojis = pasted
    ? [{ emoji: pasted, label: pasted }]
    : search
      ? PROJECT_EMOJIS.filter((option) => m(option.label).toLowerCase().includes(search))
      : tab === "emoji"
        ? PROJECT_EMOJIS
        : [];
  const icons = pasted || (!search && tab === "emoji") ? [] : filterProjectIconNames(query);
  const letters = deriveProjectIdentity(name).monogram;
  const showLetters = tab === "icons" && !search && name.trim() !== "";

  function pick(next: ProjectIconOverride) {
    onPick(next);
    close();
  }

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const buttons = [...(grid.current?.querySelectorAll("button") ?? [])];
    const at = buttons.indexOf(document.activeElement as HTMLButtonElement);
    if (at < 0) {
      if (!(event.target instanceof HTMLInputElement) || event.nativeEvent.isComposing) return;
      if (event.key === "ArrowDown") buttons[0]?.focus();
      else if (event.key === "Enter") {
        if (search) buttons[0]?.click();
      } else return;
      event.preventDefault();
      return;
    }
    const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[event.key];
    if (step === undefined) return;
    event.preventDefault();
    if (at + step < 0) event.currentTarget.querySelector("input")?.focus();
    else buttons[at + step]?.focus();
  }

  return (
    <div className="cal-icons" onKeyDown={onKeyDown}>
      <input
        autoFocus
        type="text"
        role="searchbox"
        aria-label="Search icons and emoji"
        placeholder="Search or paste an emoji"
        autoComplete="off"
        value={query}
        onChange={(event) => setQuery(event.currentTarget.value)}
      />
      <div ref={grid} className="cal-icons-grid">
        {showLetters ? (
          <button
            type="button"
            aria-label="Use letters"
            title="Letters"
            aria-pressed={icon.kind === "monogram"}
            onClick={() => pick({ kind: "monogram", text: letters, color })}
          >
            <ProjectIconGlyph icon={{ kind: "monogram", text: letters, color }} className="size-5" />
          </button>
        ) : null}
        {emojis.map(({ emoji, label }) => (
          <button
            key={emoji}
            type="button"
            aria-label={m(label)}
            title={m(label)}
            aria-pressed={icon.kind === "emoji" && icon.emoji === emoji}
            onClick={() => pick({ kind: "emoji", emoji })}
          >
            {emoji}
          </button>
        ))}
        {icons.map((option) => {
          const glyph = lucideIconByName(option);
          const label = option.replaceAll("-", " ");
          return glyph ? (
            <button
              key={option}
              type="button"
              aria-label={label}
              title={label}
              aria-pressed={icon.kind === "lucide" && icon.name === option}
              className={
                icon.kind === "lucide" && icon.name === option
                  ? projectIconColorClassName(color)
                  : "text-muted-foreground hover:text-foreground"
              }
              onClick={() => pick({ kind: "lucide", name: option, color })}
            >
              {createElement(glyph, { className: "size-4.5" })}
            </button>
          ) : null;
        })}
        {emojis.length + icons.length === 0 ? <p>Nothing found</p> : null}
      </div>
      <div className="cal-icons-foot">
        <div role="group" aria-label="Show">
          {(["icons", "emoji"] as const).map((value) => (
            <button
              key={value}
              type="button"
              className="cal-icons-tab"
              aria-pressed={!search && tab === value}
              onClick={() => {
                setTab(value);
                setQuery("");
                if (grid.current) grid.current.scrollTop = 0;
              }}
            >
              {value === "icons" ? "Icons" : "Emoji"}
            </button>
          ))}
        </div>
        {icons.length > 0 ? (
          <div role="group" aria-label="Color">
            {PROJECT_ICON_COLORS.filter(({ value }) => COLORS.includes(value) || value === color).map(
              (option) => (
                <button
                  key={option.value}
                  type="button"
                  className="cal-icons-color"
                  aria-label={m(option.label)}
                  aria-pressed={color === option.value}
                  onClick={() => {
                    setColor(option.value);
                    if (icon.kind !== "emoji") onPick({ ...icon, color: option.value });
                  }}
                >
                  <span className={option.swatchClassName} />
                </button>
              ),
            )}
          </div>
        ) : null}
      </div>
    </div>
  );
}
