import type { ContextWindowSnapshot } from "@t3tools/client-runtime/state/context-window";
import {
  branchChangesStatusRevision,
  revisionedQuery,
} from "@t3tools/client-runtime/state/revisionedQuery";
import type { ScopedThreadRef } from "@t3tools/contracts/environment";
import { useGT, useMessages } from "gt-react";
import { type CSSProperties, useState } from "react";

import { formatContextWindowCompactionMessage } from "~/components/chat/compaction.logic";
import { ComposerControl } from "~/components/chat/ComposerControl";
import { useDiffTotalFormat } from "~/components/chat/DiffStatLabel";
import { resolveChangesTotals } from "~/components/GitActionsControl.logic";
import { Popover, PopoverPopup, PopoverTrigger } from "~/components/ui/popover";
import { SharedTooltipTrigger } from "~/components/ui/shared-tooltip";
import {
  selectThreadBranchBaseRef,
  useDiffPanelSessionStore,
  useDiffPanelStore,
} from "~/diffPanelStore";
import { useClientSettings } from "~/hooks/useSettings";
import { useFormattingLocale } from "~/i18n/I18nProvider";
import { formatContextWindowTokens } from "~/lib/contextWindow";
import { useFilesystemReadAccess } from "~/state/filesystem";
import { useEnvironmentQuery } from "~/state/query";
import { reviewEnvironment } from "~/state/review";
import { vcsEnvironment } from "~/state/vcs";

const RADIUS = 6.25;
const TURN = 2 * Math.PI * RADIUS;

const between = (value: number, from: number, to: number) =>
  Math.max(0, Math.min(1, (value - from) / (to - from)));

/**
 * Grey until 80k tokens, then through yellow and orange to red at 250k. Long conversations cost
 * more whatever the window; a small window heats up sooner, by the share used.
 */
function contextHeat(tokens: number, percent: number | null) {
  const heat = Math.max(between(tokens, 80_000, 250_000), between(percent ?? 0, 60, 95));
  if (heat === 0) return undefined;
  return {
    "--cal-warm": `${Math.round(between(heat, 0, 0.3) * 100)}%`,
    "--cal-hot": `${Math.round(between(heat, 0.3, 1) * 100)}%`,
  } as CSSProperties;
}

/** The tokens the conversation holds. A share of the window alone hides how many that is. */
export function ContextRing({
  usage,
  onCompact,
  compactDisabled,
}: {
  readonly usage: ContextWindowSnapshot | null;
  readonly onCompact: (() => void) | undefined;
  readonly compactDisabled: boolean;
}) {
  const [open, setOpen] = useState(false);
  const gt = useGT();
  const m = useMessages();
  const locale = useFormattingLocale();
  if (!usage) return null;
  const tokens = formatContextWindowTokens(usage.usedTokens, locale);
  const used =
    usage.maxTokens && usage.usedPercentage !== null
      ? Math.round(Math.max(0, Math.min(100, usage.usedPercentage)))
      : null;
  const heat = contextHeat(usage.usedTokens, used);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        openOnHover
        delay={150}
        closeDelay={150}
        render={
          <ComposerControl
            size="xs"
            className="cal-context @xl/composer-surface:ml-auto"
            data-composer-context-control
            data-low={heat && "heat"}
            style={heat}
            aria-label={gt`Context: ${{ usedTokens: tokens }} tokens used`}
          />
        }
      >
        {used === null ? null : (
          <svg aria-hidden viewBox="0 0 16 16">
            <circle cx={8} cy={8} r={RADIUS} />
            <circle cx={8} cy={8} r={RADIUS} strokeDasharray={`${(used / 100) * TURN} ${TURN}`} />
          </svg>
        )}
        <span>{tokens}</span>
      </PopoverTrigger>
      <PopoverPopup side="top" align="end" padding="none" width="sm" initialFocus={false}>
        <div className="cal-usage">
          <section>
            <div className="cal-usage-meter" data-low={heat && "heat"} style={heat}>
              <span>{gt({ context: "context window row label" })`Context`}</span>
              <small>
                {usage.maxTokens
                  ? `${tokens} / ${formatContextWindowTokens(usage.maxTokens, locale)}`
                  : tokens}
              </small>
              {used === null ? null : (
                <>
                  <b>{`${used}%`}</b>
                  <i aria-hidden>
                    <i style={{ width: `${used}%` }} />
                  </i>
                </>
              )}
            </div>
            <small>{formatContextWindowCompactionMessage(usage.autoCompactThreshold, m, locale)}</small>
          </section>
          {onCompact ? (
            <button
              type="button"
              disabled={compactDisabled}
              onClick={() => {
                setOpen(false);
                onCompact();
              }}
            >
              {gt`Compact context`}
            </button>
          ) : null}
        </div>
      </PopoverPopup>
    </Popover>
  );
}

/** What this checkout changed, after its branch. The same totals as thread details and Diff. */
export function ComposerChanges({
  threadRef,
  cwd,
  onOpen,
}: {
  readonly threadRef: ScopedThreadRef;
  readonly cwd: string;
  readonly onOpen: () => void;
}) {
  const gt = useGT();
  const format = useDiffTotalFormat();
  const { environmentId } = threadRef;
  const { data: status } = useEnvironmentQuery(
    vcsEnvironment.status({ environmentId, input: { cwd } }),
  );
  const { canReadFiles } = useFilesystemReadAccess(environmentId, useMessages());
  const baseRef = useDiffPanelStore((state) => selectThreadBranchBaseRef(state, threadRef));
  const ignoreWhitespaceSetting = useClientSettings((settings) => settings.diffIgnoreWhitespace);
  const ignoreWhitespace =
    useDiffPanelSessionStore((state) => state.ignoreWhitespace) ?? ignoreWhitespaceSetting;
  const revision = branchChangesStatusRevision(status) ?? null;
  const preview = useEnvironmentQuery(
    canReadFiles && status?.isRepo && revision !== null
      ? revisionedQuery(
          reviewEnvironment.diffPreview({
            environmentId,
            input: {
              cwd,
              ...(baseRef ? { baseRef } : {}),
              ignoreWhitespace,
              metadataOnly: true,
              sourceKind: "branch-range",
            },
          }),
          null,
          { detail: revision },
        )
      : null,
  );
  const totals = resolveChangesTotals(
    status,
    preview.data?.sources.find((source) => source.kind === "branch-range"),
  );
  if (!totals || (totals.insertions === 0 && totals.deletions === 0)) return null;
  const { insertions, deletions } = totals;
  return (
    <SharedTooltipTrigger
      side="top"
      label={
        totals.baseRef === null
          ? gt`Uncommitted changes`
          : gt`Changes vs ${{ ref: totals.baseRef }}`
      }
      render={
        <ComposerControl
          size="xs"
          className="cal-changes"
          data-composer-context-control
          aria-label={gt`${{ additions: insertions }} additions, ${{ deletions }} deletions`}
          onClick={onOpen}
        />
      }
    >
      {insertions > 0 ? (
        <span className="text-diff-addition-foreground">+{format(insertions)}</span>
      ) : null}
      {deletions > 0 ? (
        <span className="text-diff-deletion-foreground">-{format(deletions)}</span>
      ) : null}
    </SharedTooltipTrigger>
  );
}
