import { ChartNoAxesColumn, Check, ChevronDown, Layers, Pencil, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { Popover, PopoverPopup, PopoverTrigger } from "../components/ui/popover";

type Profile = { name: string; keys: string[] };
type Props = {
  projects: readonly { projectKey: string; displayName: string }[];
  selection: readonly string[];
  apply: (keys: readonly string[]) => void;
  threads: readonly { createdAt: string }[];
};
const storage = "calmer.profiles.v1";

function readProfiles(): Profile[] {
  try {
    const data = JSON.parse(localStorage.getItem(storage) ?? "[]");
    return data.filter(
      (p: Profile) =>
        typeof p?.name === "string" &&
        Array.isArray(p.keys) &&
        p.keys.every((k) => typeof k === "string"),
    );
  } catch {
    return [];
  }
}

export function Profiles({ projects, selection, apply, threads }: Props) {
  const [profiles, setProfiles] = useState(readProfiles);
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<Profile | null>(null);
  const [editing, setEditing] = useState(-1);
  const [removing, setRemoving] = useState(false);
  const [error, setError] = useState("");
  const [activity, setActivity] = useState(false);
  const active = profiles.findIndex(
    (p) => p.keys.length === selection.length && p.keys.every((k) => selection.includes(k)),
  );
  const label = profiles[active]?.name ?? (selection.length ? "Custom filter" : "All projects");

  function edit(index: number) {
    setEditing(index);
    setRemoving(false);
    setDraft(profiles[index] ?? { name: "", keys: [...selection] });
  }
  function choose(keys: readonly string[]) {
    apply(keys);
    setOpen(false);
  }
  function save(next: Profile[], keys: readonly string[]) {
    try {
      localStorage.setItem(storage, JSON.stringify(next));
    } catch {
      setError("Could not save on this device.");
      return;
    }
    setProfiles(next);
    choose(keys);
  }

  return (
    <div className="cal-profiles">
      <Popover
        open={open}
        onOpenChange={(value) => {
          if (value) {
            setDraft(null);
            setError("");
          }
          setOpen(value);
        }}
      >
        <PopoverTrigger className="cal-switch" aria-label={`Switch profile, ${label}`}>
          {selection.length > 0 ? (
            <span className="cal-switch-dot" aria-hidden />
          ) : (
            <Layers size={15} strokeWidth={1.6} />
          )}
          <span key={label}>{label}</span>
          <ChevronDown size={13} strokeWidth={1.6} />
        </PopoverTrigger>
        <PopoverPopup width="sm" padding="none" align="start">
          <div className="cal-menu">
            {draft ? (
              <form
                onSubmit={(event) => {
                  event.preventDefault();
                  const name = draft.name.trim();
                  if (!name || !draft.keys.length) return;
                  const next = { name, keys: draft.keys };
                  if (
                    profiles.some(
                      (p, i) =>
                        i !== editing &&
                        (p.name.toLowerCase() === name.toLowerCase() ||
                          (p.keys.length === next.keys.length &&
                            p.keys.every((k) => next.keys.includes(k)))),
                    )
                  ) {
                    setError("That name or project set already exists.");
                    return;
                  }
                  save(
                    editing < 0
                      ? [...profiles, next]
                      : profiles.map((p, i) => (i === editing ? next : p)),
                    next.keys,
                  );
                }}
              >
                <input
                  aria-label="Profile name"
                  autoFocus
                  maxLength={40}
                  placeholder="Profile name"
                  value={draft.name}
                  onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                />
                <div className="cal-projects">
                  {projects.map(({ projectKey: key, displayName }) => (
                    <label key={key}>
                      <input
                        type="checkbox"
                        checked={draft.keys.includes(key)}
                        onChange={(e) =>
                          setDraft({
                            ...draft,
                            keys: e.target.checked
                              ? [...draft.keys, key]
                              : draft.keys.filter((k) => k !== key),
                          })
                        }
                      />
                      <span>{displayName}</span>
                    </label>
                  ))}
                  {!projects.length && <small>Add a project to create a profile.</small>}
                </div>
                <div className="cal-line">
                  {editing >= 0 && (
                    <button
                      type="button"
                      aria-label="Delete profile"
                      onClick={() =>
                        removing
                          ? save(
                              profiles.filter((_, i) => i !== editing),
                              active === editing ? [] : selection,
                            )
                          : setRemoving(true)
                      }
                    >
                      {removing ? "Delete?" : <Trash2 size={14} strokeWidth={1.6} />}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setDraft(null);
                      setError("");
                    }}
                  >
                    Cancel
                  </button>
                  <button className="cal-save" disabled={!draft.name.trim() || !draft.keys.length}>
                    Save
                  </button>
                </div>
              </form>
            ) : (
              <>
                <button onClick={() => choose([])}>
                  All projects{!selection.length && <Check size={14} strokeWidth={1.7} />}
                </button>
                {profiles.map((p, i) => (
                  <div className="cal-line" key={p.name}>
                    <button
                      disabled={!p.keys.some((k) => projects.some((g) => g.projectKey === k))}
                      onClick={() => choose(p.keys)}
                    >
                      <span>{p.name}</span>
                      {active === i && <Check size={14} strokeWidth={1.7} />}
                    </button>
                    <button aria-label={`Edit ${p.name}`} onClick={() => edit(i)}>
                      <Pencil size={13} strokeWidth={1.6} />
                    </button>
                  </div>
                ))}
                <button className="cal-add" onClick={() => edit(-1)}>
                  <Plus size={14} strokeWidth={1.6} />
                  New profile
                </button>
              </>
            )}
            {error && <small role="alert">{error}</small>}
          </div>
        </PopoverPopup>
      </Popover>
      <Popover open={activity} onOpenChange={setActivity}>
        <PopoverTrigger className="cal-chart" aria-label="Thread activity" title="Thread activity">
          <ChartNoAxesColumn size={16} strokeWidth={1.6} />
        </PopoverTrigger>
        <PopoverPopup align="start" width="md" padding="none">
          {activity && <Activity threads={threads} />}
        </PopoverPopup>
      </Popover>
    </div>
  );
}

function Activity({ threads }: Pick<Props, "threads">) {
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
