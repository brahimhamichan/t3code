import {
  ASSISTANT_CITATION_MAX_TEXT_LENGTH,
  type AssistantCitation,
  type MessageId,
  type ScopedThreadRef,
} from "@t3tools/contracts";
import { createAssistantTextSelector } from "@t3tools/shared/assistantCitations";
import type { HtmlRenderAnnotation } from "@t3tools/shared/htmlRender";
import { useGT } from "gt-react";
import { MessagesSquareIcon, QuoteIcon } from "lucide-react";
import { createContext, type RefObject, useEffect, useLayoutEffect, useRef } from "react";

import type { AssistantCitationSourceAnchor } from "~/lib/assistantTextSelection";

import { Button } from "../ui/button";

/** What a page shown in a thread may do with text or an element the reader picks in it. */
export interface HtmlRenderAnnotationActions {
  readonly threadRef: ScopedThreadRef;
  /** The timeline the page sits in; the cite comment editor follows the selection inside it. */
  readonly viewport: HTMLElement | null;
  readonly onCite?: (citation: AssistantCitation, anchor: AssistantCitationSourceAnchor) => boolean;
  readonly onAskInSideChat?: (citation: AssistantCitation) => boolean;
}

export const HtmlRenderAnnotationContext = createContext<HtmlRenderAnnotationActions | null>(null);

const GAP = 6;

function annotationCitation(
  annotation: HtmlRenderAnnotation,
  threadRef: ScopedThreadRef,
  messageId: MessageId,
): AssistantCitation | null {
  const before = annotation.kind === "text" ? annotation.before : "";
  const after = annotation.kind === "text" ? annotation.after : "";
  const selector = createAssistantTextSelector(
    before + annotation.text + after,
    before.length,
    before.length + annotation.text.length,
  );
  return selector === null ? null : { version: 1, ...threadRef, messageId, ...selector };
}

/**
 * Cite and side chat actions for a selection or element in a framed page. It sits beside the
 * frame, so it scrolls with it; the marker stands in for the selection the host cannot reach.
 */
export function HtmlRenderAnnotationToolbar(props: {
  readonly frameRef: RefObject<HTMLIFrameElement | null>;
  readonly annotation: HtmlRenderAnnotation | null;
  readonly actions: HtmlRenderAnnotationActions;
  readonly messageId: MessageId;
  readonly onDismiss: () => void;
  /** Runs before an action, so a dialog holding the page can close first. */
  readonly onBeforeAction?: (() => void) | undefined;
}) {
  const gt = useGT();
  const markerRef = useRef<HTMLSpanElement>(null);
  const toolbarRef = useRef<HTMLDivElement>(null);
  const { annotation, frameRef, onDismiss } = props;

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- places the marker and toolbar over the page's selection box before paint, clamped to the frame's width
  useLayoutEffect(() => {
    const marker = markerRef.current;
    const toolbar = toolbarRef.current;
    const frame = frameRef.current;
    if (!annotation || !marker || !frame) return;
    const { rect } = annotation;
    const left = frame.offsetLeft + rect.x;
    const top = frame.offsetTop + rect.y;
    // The comment editor anchors to the marker's text, which sits at the selection's end.
    Object.assign(marker.style, {
      left: `${left + rect.width}px`,
      top: `${top}px`,
      height: `${rect.height}px`,
    });
    if (!toolbar) return;
    const maxLeft = frame.offsetLeft + frame.offsetWidth - toolbar.offsetWidth;
    toolbar.style.left = `${Math.max(frame.offsetLeft, Math.min(left, maxLeft))}px`;
    toolbar.style.top =
      rect.y >= toolbar.offsetHeight + GAP
        ? `${top - toolbar.offsetHeight - GAP}px`
        : `${top + rect.height + GAP}px`;
  });

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- dismisses the actions on a press outside them or Escape in the host document
  useEffect(() => {
    const frame = frameRef.current;
    if (!annotation || !frame) return;
    const view = frame.ownerDocument.defaultView ?? window;
    const onPointerDown = (event: PointerEvent) => {
      if (!toolbarRef.current?.contains(event.target as Node)) onDismiss();
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !event.isComposing) onDismiss();
    };
    view.addEventListener("pointerdown", onPointerDown, true);
    view.addEventListener("keydown", onKeyDown, true);
    return () => {
      view.removeEventListener("pointerdown", onPointerDown, true);
      view.removeEventListener("keydown", onKeyDown, true);
    };
  }, [annotation, frameRef, onDismiss]);

  const { onCite, onAskInSideChat, threadRef, viewport } = props.actions;
  const citation = annotation ? annotationCitation(annotation, threadRef, props.messageId) : null;
  const tooLong = (annotation?.text.length ?? 0) > ASSISTANT_CITATION_MAX_TEXT_LENGTH;
  const cite = () => {
    const marker = markerRef.current;
    if (!citation || tooLong || !marker || !onCite) return;
    const range = marker.ownerDocument.createRange();
    range.selectNodeContents(marker);
    props.onBeforeAction?.();
    if (
      onCite(citation, { source: marker, range, viewport: viewport ?? marker.ownerDocument.body })
    )
      onDismiss();
  };
  const askInSideChat = () => {
    if (!citation || tooLong || !onAskInSideChat) return;
    props.onBeforeAction?.();
    if (onAskInSideChat(citation)) onDismiss();
  };

  return (
    <>
      {/* The zero-width text gives the comment editor a range to anchor to. */}
      <span
        ref={markerRef}
        aria-hidden="true"
        className="pointer-events-none absolute flex w-0 select-none items-end opacity-0"
      >
        {"​"}
      </span>
      {annotation && citation && (onCite || onAskInSideChat) ? (
        <div
          ref={toolbarRef}
          role="toolbar"
          aria-label={gt`Selection actions`}
          className="absolute z-20 flex flex-wrap gap-0.5 rounded-lg border border-border bg-popover p-1 text-popover-foreground shadow-lg"
          onPointerDown={(event) => event.preventDefault()}
        >
          {onCite ? (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              disabled={tooLong}
              aria-label={
                tooLong ? gt`Selection is too long to cite` : gt`Cite selection in composer`
              }
              onClick={cite}
            >
              <QuoteIcon aria-hidden="true" />
              {tooLong
                ? gt`Shorten selection`
                : gt({ context: "verb, button that quotes the selected text" })`Cite`}
            </Button>
          ) : null}
          {onAskInSideChat ? (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              disabled={tooLong}
              onClick={askInSideChat}
            >
              <MessagesSquareIcon aria-hidden="true" />
              {gt`Ask in side chat`}
            </Button>
          ) : null}
        </div>
      ) : null}
    </>
  );
}
