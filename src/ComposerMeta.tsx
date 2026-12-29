import type { ContextWindowSnapshot } from "@t3tools/client-runtime/state/context-window";
import {
  branchChangesStatusRevision,
  revisionedQuery,
} from "@t3tools/client-runtime/state/revisionedQuery";
import type { ScopedThreadRef } from "@t3tools/contracts/environment";
import { useGT, useMessages } from "gt-react";
import { useState } from "react";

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

/** How full the conversation's context is, beside the model it belongs to. */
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
  if (!usage?.maxTokens || usage.usedPercentage === null) return null;
  const used = Math.round(Math.max(0, Math.min(100, usage.usedPercentage)));
  const low = used >= 90 ? "error" : used >= 80 ? "warning" : undefined;
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        openOnHover
        delay={150}
        closeDelay={150}
        render={
          <ComposerControl
            size="xs"
            className="cal-context"
            data-low={low}
            aria-label={gt`Context: ${{ used }}% used`}
          />
        }
      >
        <svg aria-hidden viewBox="0 0 16 16">
          <circle cx={8} cy={8} r={RADIUS} />
          <circle cx={8} cy={8} r={RADIUS} strokeDasharray={`${(used / 100) * TURN} ${TURN}`} />
        </svg>
      </PopoverTrigger>
      <PopoverPopup side="top" align="end" padding="none" width="sm" initialFocus={false}>
        <div className="cal-usage">
          <section>
            <div className="cal-usage-meter" data-low={low}>
              <span>{gt({ context: "context window row label" })`Context`}</span>
              <small>
                {`${formatContextWindowTokens(usage.usedTokens, locale)} / ${formatContextWindowTokens(usage.maxTokens, locale)}`}
              </small>
              <b>{`${used}%`}</b>
              <i aria-hidden>
                <i style={{ width: `${used}%` }} />
              </i>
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
