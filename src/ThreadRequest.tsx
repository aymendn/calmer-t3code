/*
 * What a thread waits on the user for, docked above the composer instead of lost in the timeline.
 * Adapted from refurnish (https://github.com/maria-rcks/refurnish), MIT: licenses/refurnish.txt.
 */
import { useAtomValue } from "@effect/atom-react";
import {
  feedbackRequestDisplay,
  type FeedbackRequestItem,
} from "@t3tools/client-runtime/feedback-request";
import {
  handoffRequestDisplay,
  type HandoffRequestItem,
} from "@t3tools/client-runtime/handoff-request";
import { linkRequestDisplay, type LinkRequestItem } from "@t3tools/client-runtime/link-request";
import {
  secretRequestDisplay,
  type SecretRequestItem,
} from "@t3tools/client-runtime/secret-request";
import type { ThreadStructureTurnItem } from "@t3tools/client-runtime/state/shell";
import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import type {
  OrchestrationV2ProjectedTurnItem,
  OrchestrationV2TurnItem,
} from "@t3tools/contracts/orchestrationV2";
import { createContext } from "react";
import { FeedbackRequestCard } from "../components/chat/FeedbackRequestCard";
import { HandoffRequestCard } from "../components/chat/HandoffRequestCard";
import { LinkRequestCard } from "../components/chat/LinkRequestCard";
import { SecretRequestCard } from "../components/chat/SecretRequestCard";
import { peerLinkEnvironment } from "../state/peerLinks";
import { serverEnvironment } from "../state/server";
import { canMoveThreadsAtom } from "../state/threadHandoff";

export type ThreadRequest =
  | { readonly kind: "secret"; readonly label: string; readonly item: SecretRequestItem }
  | { readonly kind: "feedback"; readonly label: string; readonly item: FeedbackRequestItem }
  | { readonly kind: "handoff"; readonly label: string; readonly item: HandoffRequestItem }
  | { readonly kind: "link"; readonly label: string; readonly item: LinkRequestItem };

/** The id of the timeline item now shown above the composer, which the timeline leaves out. */
export const DockedRequest = createContext<string | null>(null);

/** The request a row holds when this thread can answer it now, by the cards' own rules. */
function requestOf({
  item,
  visibility,
}: {
  readonly visibility: OrchestrationV2ProjectedTurnItem["visibility"];
  readonly item: OrchestrationV2TurnItem | ThreadStructureTurnItem;
}): ThreadRequest | null {
  switch (item.type) {
    case "secret_request":
      return secretRequestDisplay(item, visibility).kind === "pending"
        ? { kind: "secret", label: "Secret needed", item }
        : null;
    case "feedback_request":
      return feedbackRequestDisplay(item, visibility).kind === "pending"
        ? { kind: "feedback", label: "Feedback report", item }
        : null;
    case "handoff_request":
      return handoffRequestDisplay(item, visibility).kind === "pending"
        ? { kind: "handoff", label: "Move this thread?", item }
        : null;
    case "link_request":
      return linkRequestDisplay(item, visibility, String).kind === "pending"
        ? { kind: "link", label: "Link a machine?", item }
        : null;
    default:
      return null;
  }
}

/** The first pending request this viewer may answer; one they may not stays in the timeline. */
export function useThreadRequest(
  environmentId: EnvironmentId,
  rows: ReadonlyArray<Parameters<typeof requestOf>[0]>,
): ThreadRequest | null {
  const allowed = {
    secret: useAtomValue(serverEnvironment.answerSecretRequest.permissionAtom(environmentId)),
    feedback: useAtomValue(serverEnvironment.answerFeedbackRequest.permissionAtom(environmentId)),
    handoff: useAtomValue(canMoveThreadsAtom(environmentId)),
    link: useAtomValue(peerLinkEnvironment.answerRequest.permissionAtom(environmentId)),
  };
  for (const row of rows) {
    const request = requestOf(row);
    if (request && allowed[request.kind]) return request;
  }
  return null;
}

export function ThreadRequestCard({
  request,
  environmentId,
}: {
  readonly request: ThreadRequest;
  readonly environmentId: EnvironmentId;
}) {
  const shared = { environmentId, visibility: "local" } as const;
  switch (request.kind) {
    case "secret":
      return <SecretRequestCard {...shared} item={request.item} />;
    case "feedback":
      return <FeedbackRequestCard {...shared} item={request.item} />;
    case "handoff":
      return <HandoffRequestCard {...shared} item={request.item} />;
    case "link":
      return <LinkRequestCard {...shared} item={request.item} />;
  }
}
