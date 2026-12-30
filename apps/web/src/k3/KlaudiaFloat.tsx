/* oxlint-disable t3code/no-untranslated-copy -- K3 is English only. */
// K3: Klaudia in the bottom right corner of every page: her face for how things stand and the
// number of things that need Faiq. A click opens the short version of the kontrol dashboard:
// what needs him, how many sessions are at work, and the ways into her chat and her views.
import {
  BellIcon,
  CalendarClockIcon,
  FolderGit2Icon,
  LayoutDashboardIcon,
  MessageCircleIcon,
  PinIcon,
} from "lucide-react";
import { useState, useSyncExternalStore } from "react";

import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import { Popover, PopoverPopup, PopoverTrigger } from "~/components/ui/popover";

import "./k3.css";
import { klaudiaChatStore, type KlaudiaView } from "./klaudiaChatStore";
import { FACES, MOODS } from "./klaudiaFaces";
import { Need } from "./KlaudiaHome";
import {
  homeMood,
  homeNeeds,
  homeSessions,
  homeWords,
  type HomeNeed,
  type HomeThread,
} from "./klaudiaHome.logic";
import { klaudiaInboxStore } from "./klaudiaInboxStore";
import { klaudiaStore } from "./klaudiaStore";

export function KlaudiaFloat<T extends HomeThread>({
  threads,
  canPin,
  onPin,
  onKlaudiaThread,
  onOpenThread,
}: {
  readonly threads: readonly T[];
  /** A saved thread is on screen, so it can become Klaudia's. */
  readonly canPin: boolean;
  readonly onPin: () => void;
  /** The page already shows Klaudia's thread, so her chat has nothing to add. */
  readonly onKlaudiaThread: boolean;
  readonly onOpenThread: (thread: { environmentId: string; id: string }) => void;
}) {
  const [open, setOpen] = useState(false);
  const { thread } = useSyncExternalStore(klaudiaChatStore.subscribe, klaudiaChatStore.getSnapshot);
  const inbox = useSyncExternalStore(klaudiaInboxStore.subscribe, klaudiaInboxStore.getSnapshot);
  const schedules = useSyncExternalStore(klaudiaStore.subscribe, klaudiaStore.getSnapshot);
  const now = Math.max(inbox.now, schedules.now);
  // The worktree slots are left to the dashboard: reading them every few seconds for a
  // corner mark would cost more than a degraded slot there is worth.
  const sessions = homeSessions(threads, [], now);
  const needs = homeNeeds({
    sessions,
    notifications: inbox.notifications,
    schedules: schedules.schedules,
    worktrees: null,
    now,
  });
  const mood = homeMood({
    needs,
    sessions,
    scheduleRunning: schedules.schedules.some((schedule) => schedule.state === "running"),
    now,
  });
  const words = homeWords(needs.length, sessions.running, now);
  const show = (view: KlaudiaView) => {
    setOpen(false);
    klaudiaChatStore.show(view);
  };
  const go = (target: HomeNeed["target"]) => {
    setOpen(false);
    if (target.kind === "thread") onOpenThread(target);
    else klaudiaChatStore.show(target.view);
  };
  const facts = [
    `${sessions.running} running`,
    sessions.waiting > 0 ? `${sessions.waiting} waiting` : null,
    sessions.error > 0 ? `${sessions.error} stopped` : null,
    inbox.unread > 0 ? `${inbox.unread} new in the inbox` : null,
  ].filter(Boolean);

  return (
    <div data-k3-float>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger
          aria-label={
            needs.length > 0
              ? `Klaudia: ${needs.length} ${needs.length === 1 ? "thing needs" : "things need"} you`
              : `Klaudia: ${MOODS[mood]}`
          }
        >
          <span data-k3-float-mark data-mood={mood}>
            {needs.length > 0 ? <span data-k3-float-label>{words.headline}</span> : null}
            <span data-k3-float-face>
              {FACES.map(([name, url]) => (
                <img key={name} alt="" src={url} data-on={name === mood ? "" : undefined} />
              ))}
            </span>
            {needs.length > 0 ? <span data-k3-float-count>{needs.length}</span> : null}
          </span>
        </PopoverTrigger>
        <PopoverPopup side="top" align="end" padding="compact" sideOffset={10}>
          <div data-k3-home data-k3-float-card>
            <h2>
              {words.greeting} <em data-k3-wordmark>{words.headline}</em>
            </h2>
            <p data-k3-lead>{facts.join(" · ")}</p>
            {needs.length > 0 ? (
              <ul className="flex flex-col gap-1.5" aria-label="Needs you">
                {needs.map((need) => (
                  <Need key={need.key} need={need} onGo={() => go(need.target)} />
                ))}
              </ul>
            ) : null}
            <div className="mt-3 flex items-center gap-1">
              {thread === null ? (
                // Nothing chosen yet: the thread on screen can become Klaudia's.
                <Button size="sm" variant="outline" disabled={!canPin} onClick={onPin}>
                  <PinIcon />
                  Make this Klaudia's thread
                </Button>
              ) : (
                <Button size="sm" disabled={onKlaudiaThread} onClick={() => show("chat")}>
                  <MessageCircleIcon />
                  Chat
                </Button>
              )}
              <div className="flex-1" />
              <Button
                size="icon-sm"
                variant="outline"
                aria-label="kontrol dashboard"
                onClick={() => show("home")}
              >
                <LayoutDashboardIcon />
              </Button>
              <div className="relative">
                <Button
                  size="icon-sm"
                  variant="outline"
                  aria-label={
                    inbox.unread > 0 ? `Klaudia's inbox, ${inbox.unread} unread` : "Klaudia's inbox"
                  }
                  onClick={() => show("inbox")}
                >
                  <BellIcon />
                </Button>
                {inbox.unread > 0 ? (
                  <span className="pointer-events-none absolute -top-1 -right-1 flex" aria-hidden>
                    <Badge size="sm" variant="destructive">
                      {inbox.unread > 99 ? "99+" : inbox.unread}
                    </Badge>
                  </span>
                ) : null}
              </div>
              <Button
                size="icon-sm"
                variant="outline"
                aria-label="Klaudia's schedules"
                onClick={() => show("schedules")}
              >
                <CalendarClockIcon />
              </Button>
              <Button
                size="icon-sm"
                variant="outline"
                aria-label="Worktrees"
                onClick={() => show("worktrees")}
              >
                <FolderGit2Icon />
              </Button>
            </div>
          </div>
        </PopoverPopup>
      </Popover>
    </div>
  );
}
