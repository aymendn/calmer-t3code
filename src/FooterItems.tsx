import { MoreHorizontalIcon } from "lucide-react";
import { type ReactNode, useCallback, useState } from "react";

import { observeResize } from "~/lib/observeResize";
import { Popover, PopoverPopup, PopoverTrigger } from "~/components/ui/popover";
import { Menu, MenuItem, MenuPopup, MenuTrigger } from "~/components/ui/menu";
import { SharedTooltipTrigger } from "~/components/ui/shared-tooltip";
import { SidebarMenuButton, SidebarMenuItem } from "~/components/ui/sidebar";

export interface FooterItem {
  readonly key: string;
  readonly label: string;
  readonly icon: ReactNode;
  readonly onClick: () => void;
  /** Richer than the label, for the icon's tooltip. */
  readonly tooltip?: ReactNode;
  /** Short text beside the label once the item is in the menu. */
  readonly detail?: string;
  /** Has a dot of its own, which the menu button takes over while the item is inside. */
  readonly notice?: boolean;
  /** Opens on hover or click in place of the item's own action. */
  readonly panel?: (close: () => void) => ReactNode;
  /** Higher leaves the row first. */
  readonly yields: number;
}

/**
 * The sidebar footer's icons. When they don't all fit, the usage rings become one icon first; only
 * then does anything move into a menu.
 */
export function FooterItems({
  items: links,
  usage,
  combined,
}: {
  readonly items: readonly FooterItem[];
  readonly usage: readonly FooterItem[];
  /** One icon that stands for all of `usage`. */
  readonly combined: FooterItem | null;
}) {
  const [fits, setFits] = useState(Number.POSITIVE_INFINITY);
  const measure = useCallback((row: HTMLLIElement | null) => {
    if (!row) return;
    return observeResize(row, () => {
      // Icons are 2rem with a 0.25rem gap, and rem follows the interface font size.
      const rem = Number.parseFloat(getComputedStyle(document.documentElement).fontSize);
      setFits(Math.floor((row.clientWidth + rem / 4) / (rem * 2.25)));
    });
  }, []);
  const items = [...links, ...(combined && links.length + usage.length > fits ? [combined] : usage)];
  const leaving =
    items.length <= fits
      ? []
      : items.toSorted((a, b) => b.yields - a.yields).slice(0, items.length - Math.max(0, fits - 1));
  const inside = items.filter((item) => leaving.includes(item));
  return (
    <li ref={measure} className="min-w-0 flex-1 list-none">
      <ul className="flex items-center gap-1">
        {items
          .filter((item) => !leaving.includes(item))
          .map((item) => (
            <SidebarMenuItem key={item.key} className="shrink-0">
              {item.panel ? <PanelItem item={item} panel={item.panel} /> : <SharedTooltipTrigger
                side="top"
                render={
                  <SidebarMenuButton aria-label={item.label} onClick={item.onClick} size="icon">
                    {item.icon}
                  </SidebarMenuButton>
                }
                label={item.tooltip ?? item.label}
              />}
            </SidebarMenuItem>
          ))}
        {inside.length > 0 ? (
          <SidebarMenuItem className="shrink-0">
            <Menu>
              <MenuTrigger render={<SidebarMenuButton aria-label="More" size="icon" />}>
                <MoreHorizontalIcon />
                {inside.some((item) => item.notice) ? (
                  <span aria-hidden className="absolute top-1 right-1 size-2 rounded-full bg-primary ring-2 ring-sidebar" />
                ) : null}
              </MenuTrigger>
              <MenuPopup side="top" align="start">
                {inside.map((item) => (
                  <MenuItem key={item.key} onClick={item.onClick}>
                    <span className="cal-footer-icon">{item.icon}</span>
                    <span>{item.label}</span>
                    {item.detail ? (
                      <span className="ms-auto ps-6 text-muted-foreground tabular-nums">{item.detail}</span>
                    ) : null}
                  </MenuItem>
                ))}
              </MenuPopup>
            </Menu>
          </SidebarMenuItem>
        ) : null}
      </ul>
    </li>
  );
}

function PanelItem({ item, panel }: { readonly item: FooterItem; readonly panel: NonNullable<FooterItem["panel"]> }) {
  const [open, setOpen] = useState(false);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        openOnHover
        delay={150}
        closeDelay={150}
        render={
          <SidebarMenuButton aria-label={item.detail ? `${item.label}, ${item.detail}` : item.label} size="icon">
            {item.icon}
          </SidebarMenuButton>
        }
      />
      <PopoverPopup side="top" align="start" padding="none" width="sm" aria-label={item.label} initialFocus={false}>
        {panel(() => setOpen(false))}
      </PopoverPopup>
    </Popover>
  );
}
