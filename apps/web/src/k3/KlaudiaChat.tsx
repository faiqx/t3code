/* oxlint-disable t3code/no-untranslated-copy -- K3 is English only. */
// K3: "Talk to Klaudia". One thread is Klaudia's; a button on every page slides her chat in
// from the right over whatever is open, with the rest of the app dimmed behind it. It is the
// same thread as in the sidebar, not a copy: history, a running turn and the draft are shared.
import type { ScopedThreadRef } from "@t3tools/contracts/environment";
import { useNavigate } from "@tanstack/react-router";
import { ExternalLinkIcon, MessageCircleIcon, PinIcon, PinOffIcon } from "lucide-react";
import { useEffect, useEffectEvent, useSyncExternalStore } from "react";

import ChatView from "~/components/ChatView";
import { BackgroundThreadContext } from "~/components/chat/backgroundThread";
import { PoppedOutThreadState } from "~/components/ThreadPopoutHost";
import { useOpenThreadFamily } from "~/components/ThreadRouteView";
import { Button } from "~/components/ui/button";
import { Sheet, SheetHeader, SheetPopup, SheetTitle } from "~/components/ui/sheet";
import { ComposerHandleContext } from "~/composerHandleContext";
import { useShownThreadRouteTarget } from "~/hooks/useShownThreadRouteTarget";
import type { SideChatParentPanel } from "~/lib/sideChatPane";
import { showPanelOnPage } from "~/rightPanelStore";
import { useQuietThreadShell } from "~/state/entities";
import { useEnvironmentShellStatus } from "~/state/shell";
import { useThreadPopout } from "~/threadPopoutStore";
import { buildThreadRouteParams, isThreadRouteSnapshotAuthoritative } from "~/threadRoutes";

import "./k3.css";
import { klaudiaChatStore } from "./klaudiaChatStore";

const sameThread = (a: ScopedThreadRef | null, b: ScopedThreadRef | null) =>
  a !== null && b !== null && a.environmentId === b.environmentId && a.threadId === b.threadId;

function KlaudiaChatPane({
  threadRef,
  onOpenFull,
}: {
  readonly threadRef: ScopedThreadRef;
  readonly onOpenFull: () => void;
}) {
  const shell = useQuietThreadShell(threadRef);
  const shellLive = isThreadRouteSnapshotAuthoritative(
    useEnvironmentShellStatus(threadRef.environmentId),
  );
  const missing = shellLive && shell === null;
  useOpenThreadFamily(threadRef, missing);
  const poppedOut = useThreadPopout(threadRef) !== undefined;
  // The diff panel, the terminal and the side panel belong to the full thread view, so
  // opening any of them from here leads there.
  const panel: SideChatParentPanel = {
    hostRef: threadRef,
    openToolDiff: onOpenFull,
    runShellCommand: onOpenFull,
  };
  const showPanel = useEffectEvent(onOpenFull);
  const { environmentId, threadId } = threadRef;
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- registers this thread's page with the panel store while Klaudia's chat shows the thread
  useEffect(() => {
    if (poppedOut) return;
    return showPanelOnPage({ environmentId, threadId }, () => showPanel());
  }, [environmentId, poppedOut, threadId]);

  if (poppedOut) return <PoppedOutThreadState threadRef={threadRef} />;
  if (shell === null) {
    return (
      <p className="p-3 text-xs text-muted-foreground" role="status">
        {missing
          ? "Klaudia's thread is no longer there. Choose another one."
          : "Loading the thread…"}
      </p>
    );
  }
  return (
    // The attribute is how the embedded chat knows the keyboard is meant for it.
    <div data-side-chat-pane className="flex min-h-0 flex-1 flex-col">
      <BackgroundThreadContext value>
        <ComposerHandleContext value={null}>
          <ChatView
            environmentId={environmentId}
            threadId={threadId}
            routeKind="server"
            embedded={panel}
          />
        </ComposerHandleContext>
      </BackgroundThreadContext>
    </div>
  );
}

/** The button and the chat it opens. Drawn once, beside the app's layout. */
export function KlaudiaChatHost() {
  const { thread, open, warm } = useSyncExternalStore(
    klaudiaChatStore.subscribe,
    klaudiaChatStore.getSnapshot,
  );
  const navigate = useNavigate();
  const { shownTarget, modalOpen } = useShownThreadRouteTarget();
  const current = shownTarget?.kind === "server" && !modalOpen ? shownTarget.threadRef : null;
  // On Klaudia's own thread the chat is already on screen; a second composer for it would
  // fight the first.
  const onKlaudiaThread = sameThread(thread, current);

  const onKey = useEffectEvent((event: KeyboardEvent) => {
    if (!event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    if (event.code !== "KeyK" || onKlaudiaThread) return;
    event.preventDefault();
    klaudiaChatStore.toggle();
  });
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- a window listener: Alt+K opens and closes Klaudia's chat from anywhere
  useEffect(() => {
    const listener = (event: KeyboardEvent) => onKey(event);
    window.addEventListener("keydown", listener);
    return () => window.removeEventListener("keydown", listener);
  }, []);

  const openFull = () => {
    if (thread === null) return;
    klaudiaChatStore.setOpen(false);
    void navigate({ to: "/$environmentId/$threadId", params: buildThreadRouteParams(thread) });
  };

  if (thread === null) {
    // Nothing chosen yet: any thread on screen can become Klaudia's.
    return current === null ? null : (
      <div className="fixed end-4 bottom-4 z-10">
        <Button
          size="sm-pill"
          variant="outline"
          onClick={() => klaudiaChatStore.setThread(current)}
        >
          <PinIcon />
          Make this Klaudia's thread
        </Button>
      </div>
    );
  }

  return (
    <>
      {open || onKlaudiaThread ? null : (
        <div className="fixed end-4 bottom-4 z-10">
          <Button size="sm-pill" onClick={() => klaudiaChatStore.setOpen(true)}>
            <MessageCircleIcon />
            Talk to Klaudia
          </Button>
        </div>
      )}
      {/* The stock sheet backdrop is the page's own colour, which on a light theme dims
          nothing, so the grey comes from this layer just beneath the sheet. */}
      <div data-k3-dim={open && !onKlaudiaThread ? "on" : "off"} aria-hidden />
      <Sheet open={open && !onKlaudiaThread} onOpenChange={klaudiaChatStore.setOpen}>
        <SheetPopup
          side="right"
          className="max-w-3xl"
          showCloseButton={false}
          keepMounted
          data-k3-chat
        >
          {/* The panel toggles and the window's own buttons float over the top right corner of the
              app, above any sheet, so this row starts at the left and leaves that corner empty. */}
          <SheetHeader>
            <div className="flex items-center gap-1">
              <SheetTitle>Klaudia</SheetTitle>
              <div className="w-3" />
              <Button size="xs" variant="ghost" onClick={openFull}>
                <ExternalLinkIcon />
                Open as full thread
              </Button>
              <Button size="xs" variant="ghost" onClick={() => klaudiaChatStore.setThread(null)}>
                <PinOffIcon />
                Use another thread
              </Button>
            </div>
          </SheetHeader>
          {/* Drawing a long thread takes a moment, which showed as an empty white panel on every
              opening. After the first one the chat stays drawn while hidden. */}
          {warm && !onKlaudiaThread ? (
            <KlaudiaChatPane threadRef={thread} onOpenFull={openFull} />
          ) : null}
        </SheetPopup>
      </Sheet>
    </>
  );
}
