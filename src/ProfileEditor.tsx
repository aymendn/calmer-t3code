import type { ProjectIconOverride } from "@t3tools/contracts/project";
import { useState } from "react";

import { ProjectFavicon } from "~/components/ProjectFavicon";
import { Button } from "~/components/ui/button";
import { CheckboxMark } from "~/components/ui/checkbox";
import {
  Dialog,
  DialogFooter,
  DialogHeader,
  DialogPanel,
  DialogPopup,
  DialogTitle,
} from "~/components/ui/dialog";
import { Input } from "~/components/ui/input";
import { deriveProjectIdentity } from "~/projectIdentity";
import type { SidebarProjectSnapshot } from "~/sidebarProjectGrouping";
import { IconPopover } from "./IconPopover";
import { ALL, type Profile, saveProfiles, useProfiles } from "./profilePages";

function letterIcon(name: string): ProjectIconOverride {
  const { monogram, color } = deriveProjectIdentity(name);
  return { kind: "monogram", text: monogram, color };
}

/** Loaded on first use: the icon picker brings every icon with it. */
export default function ProfileEditor({
  profile,
  projects,
  turnTo,
}: {
  readonly profile: Profile;
  readonly projects: readonly SidebarProjectSnapshot[];
  readonly turnTo: (id: string) => void;
}) {
  const [open, setOpen] = useState(true);
  const [name, setName] = useState(profile.name);
  const [keys, setKeys] = useState(profile.keys);
  const [icon, setIcon] = useState<ProjectIconOverride>(
    () => profile.icon ?? letterIcon(profile.name),
  );
  const [removing, setRemoving] = useState(false);
  const [error, setError] = useState("");
  const saved = useProfiles((state) => state.profiles.some((p) => p.id === profile.id));
  const ready = name.trim() !== "";

  function save() {
    if (!ready) return;
    const next: Profile = { id: profile.id, name: name.trim(), icon, keys };
    const { profiles, activeId } = useProfiles.getState();
    const showing = saved && activeId === profile.id;
    if (!saveProfiles(saved ? profiles.map((p) => (p.id === next.id ? next : p)) : [...profiles, next])) {
      setError("Couldn't save on this device.");
      return;
    }
    setOpen(false);
    if (!saved || showing) requestAnimationFrame(() => turnTo(next.id));
  }

  function remove() {
    if (!removing) return setRemoving(true);
    const { profiles, activeId } = useProfiles.getState();
    if (activeId === profile.id) turnTo(ALL.id);
    if (saveProfiles(profiles.filter((p) => p.id !== profile.id))) setOpen(false);
    else setError("Couldn't save on this device.");
  }

  return (
    <Dialog
      open={open}
      onOpenChange={setOpen}
      onOpenChangeComplete={(isOpen) => {
        if (!isOpen) useProfiles.setState({ editing: null });
      }}
    >
      <DialogPopup className="w-full sm:w-[26rem]">
        <form
          className="contents"
          onSubmit={(event) => {
            event.preventDefault();
            save();
          }}
        >
          <DialogHeader>
            <DialogTitle>{saved ? "Edit profile" : "New profile"}</DialogTitle>
          </DialogHeader>
          <DialogPanel>
            <div className="cal-editor-name">
              <IconPopover icon={icon} name={name} onPick={setIcon} />
              <Input
                autoFocus
                aria-label="Profile name"
                placeholder="Name, like Work or Side projects"
                maxLength={40}
                value={name}
                onChange={(event) => {
                  const next = event.currentTarget.value;
                  if (icon.kind === "monogram" && next.trim())
                    setIcon({ ...icon, text: deriveProjectIdentity(next).monogram });
                  setName(next);
                }}
              />
            </div>
              <div role="group" aria-label="Projects">
                <div className="cal-editor-label">
                  <span>Projects</span>
                  <span>{keys.length ? `${keys.length} selected` : "All projects"}</span>
                </div>
                <div className="cal-editor-projects">
                  {projects.map((project) => {
                    const on = keys.includes(project.projectKey);
                    return (
                      <button
                        key={project.projectKey}
                        type="button"
                        role="checkbox"
                        aria-checked={on}
                        onClick={() =>
                          setKeys((now) =>
                            now.includes(project.projectKey)
                              ? now.filter((key) => key !== project.projectKey)
                              : [...now, project.projectKey],
                          )
                        }
                      >
                        <ProjectFavicon project={project} className="size-4 shrink-0" />
                        <span dir="auto">{project.displayName}</span>
                        <CheckboxMark checked={on} />
                      </button>
                    );
                  })}
                </div>
              </div>
            {error ? <p role="alert" className="text-destructive-foreground text-xs">{error}</p> : null}
          </DialogPanel>
          <DialogFooter>
            {saved ? (
              <Button type="button" variant="ghost" className="sm:me-auto" onClick={remove}>
                {removing ? "Delete this profile?" : "Delete"}
              </Button>
            ) : null}
                <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                  Cancel
                </Button>
                <Button type="submit" disabled={!ready}>
                  {saved ? "Save" : "Create"}
                </Button>
          </DialogFooter>
        </form>
      </DialogPopup>
    </Dialog>
  );
}
