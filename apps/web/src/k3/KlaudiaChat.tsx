/* oxlint-disable t3code/no-untranslated-copy -- K3 is English only. */
// K3: Klaudia's overlay. One thread is Klaudia's; her corner of the sidebar slides her chat
// (or her inbox, or her schedules) in from the right over whatever is open, with the rest of the app dimmed behind it. It is the
// same thread as in the sidebar, not a copy: history, a running turn and the draft are shared.
import type { ScopedThreadRef } from "@t3tools/contracts/environment";
import { threadFollowsConnection } from "@t3tools/client-runtime/state/models";
import { isListedThreadLineage } from "@t3tools/contracts/orchestrationV2";
import { useNavigate } from "@tanstack/react-router";
import {
  BellIcon,
  CalendarClockIcon,
  ExternalLinkIcon,
  ListChecksIcon,
  LoaderCircleIcon,
  MessageCircleIcon,
  PinOffIcon,
  SlackIcon,
} from "lucide-react";
import { useEffect, useEffectEvent, useSyncExternalStore } from "react";

import ChatView from "~/components/ChatView";
import { BackgroundThreadContext } from "~/components/chat/backgroundThread";
import { PoppedOutThreadState } from "~/components/ThreadPopoutHost";
import { useOpenThreadFamily } from "~/components/ThreadRouteView";
import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import { Sheet, SheetHeader, SheetPopup, SheetTitle } from "~/components/ui/sheet";
import { ComposerHandleContext } from "~/composerHandleContext";
import { useShownThreadRouteTarget } from "~/hooks/useShownThreadRouteTarget";
import type { SideChatParentPanel } from "~/lib/sideChatPane";
import { showPanelOnPage } from "~/rightPanelStore";
import { useProjects, useQuietThreadShell, useQuietThreadShells } from "~/state/entities";
import { useEnvironmentShellStatus } from "~/state/shell";
import { useThreadPopout } from "~/threadPopoutStore";
import { buildThreadRouteParams, isThreadRouteSnapshotAuthoritative } from "~/threadRoutes";

import "./k3.css";
import avatarUrl from "./klaudia-avatar.jpg";
import { isThreadWorking } from "./klaudiaHome.logic";
import { useAddressNeed } from "./useAddressNeed";
import { useTellThread } from "./useTellThread";
import { useKlaudiaWorking } from "./useKlaudiaWorking";
import { useAskKontrol } from "./useAskKontrol";
import { klaudiaChatStore } from "./klaudiaChatStore";
import { KlaudiaFloat } from "./KlaudiaFloat";
import { usePullDispatch } from "./usePullDispatch";
import { KlaudiaHome } from "./KlaudiaHome";
import { KlaudiaInbox, useKlaudiaInboxSummary } from "./KlaudiaInbox";
import { klaudiaInboxStore } from "./klaudiaInboxStore";
import { KlaudiaPulls, useKlaudiaPullsSummary } from "./KlaudiaPulls";
import { KlaudiaSlack, useKlaudiaSlackOpen, useKlaudiaSlackSummary } from "./KlaudiaSlack";
import { KlaudiaSchedules, useKlaudiaSchedulesSummary } from "./KlaudiaSchedules";

const sameThread = (a: ScopedThreadRef | null, b: ScopedThreadRef | null) =>
  a !== null && b !== null && a.environmentId === b.environmentId && a.threadId === b.threadId;

/** The thread on screen in the main area, if it is a saved one. */
export function useCurrentThread(): ScopedThreadRef | null {
  const { shownTarget, modalOpen } = useShownThreadRouteTarget();
  return shownTarget?.kind === "server" && !modalOpen ? shownTarget.threadRef : null;
}

/** Whether the main area already shows Klaudia's thread. */
export function useOnKlaudiaThread(): boolean {
  const { thread } = useSyncExternalStore(klaudiaChatStore.subscribe, klaudiaChatStore.getSnapshot);
  return sameThread(thread, useCurrentThread());
}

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

// The threads of Klaudia's own projects, as the dashboard reads them. Subagents, side chats and workflow steps live
// inside their parent, as in the sidebar, so only listed threads count as sessions.
function useHomeThreads() {
  const everything = useQuietThreadShells(true);
  const projects = useProjects();
  const { thread: klaudia } = useSyncExternalStore(
    klaudiaChatStore.subscribe,
    klaudiaChatStore.getSnapshot,
  );
  // Only the work Klaudia looks after: projects at or under the folder her own thread lives in.
  const home = everything.find(
    (thread) => thread.environmentId === klaudia?.environmentId && thread.id === klaudia.threadId,
  );
  const folderOf = (thread: { environmentId: string; projectId: string }) =>
    projects.find(
      (project) =>
        project.environmentId === thread.environmentId && project.id === thread.projectId,
    )?.workspaceRoot;
  const root = home ? folderOf(home) : undefined;
  const all = root
    ? everything.filter((thread) => {
        const folder = folderOf(thread);
        return folder === root || folder?.startsWith(`${root}/`) === true;
      })
    : everything;
  // Each thread's agents, by the thread they answer to in the end.
  const agents = new Map<string, string[]>();
  // The pull requests each thread linked, its agents' included: that thread owns them.
  const pulls = new Map<string, string[]>();
  for (const thread of all) {
    const root = isListedThreadLineage(thread.lineage) ? thread.id : thread.lineage.rootThreadId;
    const urls = thread.pullRequests?.map((link) => link.url) ?? [];
    if (urls.length > 0) pulls.set(root, [...(pulls.get(root) ?? []), ...urls]);
    if (isListedThreadLineage(thread.lineage)) continue;
    const of = agents.get(thread.lineage.rootThreadId) ?? [];
    of.push(thread.id);
    agents.set(thread.lineage.rootThreadId, of);
  }
  return all
    .filter((thread) => isListedThreadLineage(thread.lineage))
    .map((thread) => ({
      ...thread,
      agentIds: agents.get(thread.id) ?? [],
      pullUrls: pulls.get(thread.id) ?? [],
      // An orchestrator waiting for its agents is reported as idle; it is still at work.
      holdsBackgroundWork: threadFollowsConnection(thread),
      backgroundAgents: thread.pendingBackgroundTasks.filter((task) => task.kind === "subagent")
        .length,
    }));
}

function useOpenHomeThread(threads: ReturnType<typeof useHomeThreads>) {
  const navigate = useNavigate();
  return (thread: { environmentId: string; id: string }) => {
    const found = threads.find(
      (shell) => shell.environmentId === thread.environmentId && shell.id === thread.id,
    );
    if (!found) return;
    klaudiaChatStore.close();
    void navigate({
      to: "/$environmentId/$threadId",
      params: buildThreadRouteParams({ environmentId: found.environmentId, threadId: found.id }),
    });
  };
}

/** Sends a request to one of the listed threads by its id, queued behind what it is doing. */
function useTellById(threads: ReturnType<typeof useHomeThreads>) {
  const tell = useTellThread();
  return (threadId: string, text: string) => {
    const found = threads.find((thread) => thread.id === threadId);
    return found ? tell(found, text) : Promise.resolve(false);
  };
}

function HomeView() {
  const threads = useHomeThreads();
  const { thread: klaudia } = useSyncExternalStore(
    klaudiaChatStore.subscribe,
    klaudiaChatStore.getSnapshot,
  );
  // New work starts in the project Klaudia's own thread belongs to.
  const klaudiaProjectId =
    threads.find(
      (thread) => thread.environmentId === klaudia?.environmentId && thread.id === klaudia.threadId,
    )?.projectId ?? null;
  return (
    <KlaudiaHome
      threads={threads}
      onAddress={useAddressNeed(klaudiaProjectId)}
      onTell={useTellById(threads)}
      onTeardown={useAskKontrol(threads)}
      onOpenView={(view) => klaudiaChatStore.show(view)}
      onOpenThread={useOpenHomeThread(threads)}
    />
  );
}

function PullsView() {
  const threads = useHomeThreads();
  const { thread: klaudia } = useSyncExternalStore(
    klaudiaChatStore.subscribe,
    klaudiaChatStore.getSnapshot,
  );
  const klaudiaProjectId =
    threads.find(
      (thread) => thread.environmentId === klaudia?.environmentId && thread.id === klaudia.threadId,
    )?.projectId ?? null;
  return (
    <KlaudiaPulls
      threads={threads.map((thread) => ({
        ...thread,
        working: isThreadWorking(thread),
        waiting: thread.hasPendingApprovals || thread.hasPendingUserInput,
      }))}
      onAddress={useAddressNeed(klaudiaProjectId)}
      onTell={useTellById(threads)}
    />
  );
}

function SlackView() {
  const threads = useHomeThreads();
  const { thread: klaudia } = useSyncExternalStore(
    klaudiaChatStore.subscribe,
    klaudiaChatStore.getSnapshot,
  );
  const klaudiaProjectId =
    threads.find(
      (thread) => thread.environmentId === klaudia?.environmentId && thread.id === klaudia.threadId,
    )?.projectId ?? null;
  return (
    <KlaudiaSlack
      onAddress={useAddressNeed(klaudiaProjectId)}
      threads={threads.map((thread) => ({ ...thread, working: isThreadWorking(thread) }))}
      onTell={useTellThread()}
    />
  );
}

// Always there, whatever is on screen: a pull request's review or failing checks go to the
// thread that owns it as soon as the check has confirmed them.
function PullDispatch() {
  usePullDispatch(useHomeThreads());
  return null;
}

// Klaudia in the corner, with the app's threads and the thread on screen.
function FloatHost() {
  const threads = useHomeThreads();
  const current = useCurrentThread();
  return (
    <KlaudiaFloat
      threads={threads}
      canPin={current !== null}
      onPin={() => (current === null ? undefined : klaudiaChatStore.setThread(current))}
      onKlaudiaThread={useOnKlaudiaThread()}
      onOpenThread={useOpenHomeThread(threads)}
    />
  );
}

/** Klaudia's overlay: her chat, her inbox or her schedules, over whatever page is open. Drawn once. */
export function KlaudiaChatHost() {
  const { thread, open, view, warm } = useSyncExternalStore(
    klaudiaChatStore.subscribe,
    klaudiaChatStore.getSnapshot,
  );
  const navigate = useNavigate();
  const onKlaudiaThread = useOnKlaudiaThread();
  const schedulesSummary = useKlaudiaSchedulesSummary();
  const inboxSummary = useKlaudiaInboxSummary();
  const pullsSummary = useKlaudiaPullsSummary();
  const slackSummary = useKlaudiaSlackSummary();
  const slackOpen = useKlaudiaSlackOpen();
  const working = useKlaudiaWorking();
  const { unread } = useSyncExternalStore(
    klaudiaInboxStore.subscribe,
    klaudiaInboxStore.getSnapshot,
  );
  // On Klaudia's own thread her chat is already on screen; a second composer would fight it.
  const chatShown = view === "chat" && !onKlaudiaThread;
  const shown = open && (view !== "chat" || chatShown);

  const onKey = useEffectEvent((event: KeyboardEvent) => {
    if (!event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    if (event.code !== "KeyK") return;
    event.preventDefault();
    klaudiaChatStore.toggle();
  });
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- a window listener: Alt+K opens and closes Klaudia's overlay from anywhere
  useEffect(() => {
    const listener = (event: KeyboardEvent) => onKey(event);
    window.addEventListener("keydown", listener);
    return () => window.removeEventListener("keydown", listener);
  }, []);

  const openFull = () => {
    if (thread === null) return;
    klaudiaChatStore.close();
    void navigate({ to: "/$environmentId/$threadId", params: buildThreadRouteParams(thread) });
  };

  return (
    <>
      {/* The stock sheet backdrop is the page's own colour, which on a light theme dims
          nothing, so the grey comes from this layer just beneath the sheet. */}
      <div data-k3-dim={shown ? "on" : "off"} aria-hidden />
      <PullDispatch />
      {shown ? null : <FloatHost />}
      <Sheet open={shown} onOpenChange={(next) => (next ? undefined : klaudiaChatStore.close())}>
        <SheetPopup
          side="right"
          className="max-w-5xl"
          showCloseButton={false}
          keepMounted
          data-k3-chat
        >
          {/* The panel toggles and the window's own buttons float over the top right corner of the
              app, above any sheet, so this row starts at the left and leaves that corner empty. */}
          <SheetHeader className="-mb-4">
            <div className="flex items-center gap-1">
              {/* Her portrait and the name are the way home: they open the dashboard. */}
              <button
                type="button"
                aria-label="kontrol dashboard"
                className="flex cursor-pointer items-center gap-1"
                onClick={() => klaudiaChatStore.show("home")}
              >
                <img
                  alt=""
                  src={avatarUrl}
                  data-k3-avatar
                  className="size-6 shrink-0 rounded-full object-cover"
                />
                <SheetTitle>
                  {/* The same lettering as the mark in the sidebar's corner. */}
                  <span data-k3-wordmark className="font-extrabold tracking-tight">
                    {"kontrol"}
                  </span>
                </SheetTitle>
              </button>
              <div className="w-3" />
              <Button
                size="icon-sm"
                variant={view === "chat" ? "default" : "ghost"}
                aria-label={working ? "Chat, Klaudia is working" : "Chat"}
                data-k3-working={working ? "on" : undefined}
                disabled={thread === null || onKlaudiaThread}
                onClick={() => klaudiaChatStore.show("chat")}
              >
                {working ? <LoaderCircleIcon className="animate-spin" /> : <MessageCircleIcon />}
              </Button>
              <div className="relative">
                <Button
                  size="icon-sm"
                  variant={view === "slack" ? "default" : "ghost"}
                  aria-label="Slack"
                  onClick={() => klaudiaChatStore.show("slack")}
                >
                  <SlackIcon />
                </Button>
                {slackOpen > 0 ? (
                  <span className="pointer-events-none absolute -top-1 -right-1 flex" aria-hidden>
                    <Badge size="sm" variant="destructive">
                      {slackOpen > 99 ? "99+" : slackOpen}
                    </Badge>
                  </span>
                ) : null}
              </div>
              <Button
                size="icon-sm"
                variant={view === "pulls" ? "default" : "ghost"}
                aria-label="Pull requests and agreements"
                onClick={() => klaudiaChatStore.show("pulls")}
              >
                <ListChecksIcon />
              </Button>
              <Button
                size="icon-sm"
                variant={view === "schedules" ? "default" : "ghost"}
                aria-label="Schedules"
                onClick={() => klaudiaChatStore.show("schedules")}
              >
                <CalendarClockIcon />
              </Button>
              <div className="relative">
                <Button
                  size="icon-sm"
                  variant={view === "inbox" ? "default" : "ghost"}
                  aria-label="Inbox"
                  onClick={() => klaudiaChatStore.show("inbox")}
                >
                  <BellIcon />
                </Button>
                {unread > 0 ? (
                  <span className="pointer-events-none absolute -top-1 -right-1 flex" aria-hidden>
                    <Badge size="sm" variant="destructive">
                      {unread > 99 ? "99+" : unread}
                    </Badge>
                  </span>
                ) : null}
              </div>
            </div>
            {/* What belongs to the view on screen sits under the row of views, so that row
                never moves when the view changes. The dashboard has nothing to put there. */}
            <div className={view === "home" ? "hidden" : "flex h-6 items-center gap-1"}>
              {view === "chat" ? (
                <>
                  <Button size="xs" variant="ghost" onClick={openFull}>
                    <ExternalLinkIcon />
                    Open as full thread
                  </Button>
                  <Button
                    size="xs"
                    variant="ghost"
                    onClick={() => klaudiaChatStore.setThread(null)}
                  >
                    <PinOffIcon />
                    Use another thread
                  </Button>
                </>
              ) : (
                <span className="truncate px-1 text-xs text-muted-foreground">
                  {view === "inbox"
                    ? inboxSummary
                    : view === "schedules"
                      ? schedulesSummary
                      : view === "pulls"
                        ? pullsSummary
                        : view === "slack"
                          ? slackSummary
                          : null}
                </span>
              )}
            </div>
          </SheetHeader>
          {/* Drawing a long thread takes a moment, which showed as an empty white panel on every
              opening. After the first one the chat stays drawn while another view shows: out of
              sight but at its full size, because a chat without a size loses its place and
              scrolls down from the first message when it comes back. */}
          <div className="relative flex min-h-0 flex-1 flex-col">
            {warm && thread !== null && !onKlaudiaThread ? (
              <div
                inert={view !== "chat"}
                className={
                  view === "chat"
                    ? "flex min-h-0 flex-1 flex-col"
                    : "pointer-events-none invisible absolute inset-0 flex flex-col"
                }
              >
                <KlaudiaChatPane threadRef={thread} onOpenFull={openFull} />
              </div>
            ) : null}
            {shown && view === "home" ? <HomeView /> : null}
            {shown && view === "inbox" ? <KlaudiaInbox /> : null}
            {shown && view === "schedules" ? <KlaudiaSchedules /> : null}
            {shown && view === "pulls" ? <PullsView /> : null}
            {shown && view === "slack" ? <SlackView /> : null}
          </div>
        </SheetPopup>
      </Sheet>
    </>
  );
}
