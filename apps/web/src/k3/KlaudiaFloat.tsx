/* oxlint-disable t3code/no-untranslated-copy -- K3 is English only. */
// K3: Klaudia in the bottom right corner of every page, as a box like the thread's own panel
// above it: her face for how things stand, and the short version of the kontrol dashboard:
// what needs Faiq, how many sessions are at work, and the ways into her chat and her views.
// It folds away to her face alone.
import {
  BellIcon,
  CalendarClockIcon,
  ChevronDownIcon,
  ListChecksIcon,
  LoaderCircleIcon,
  MessageCircleIcon,
  PinIcon,
  SlackIcon,
} from "lucide-react";
import { useState, useSyncExternalStore } from "react";

import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";

import { useKlaudiaWorking } from "./useKlaudiaWorking";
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
import { useKlaudiaSlackOpen } from "./KlaudiaSlack";
import { klaudiaInboxStore } from "./klaudiaInboxStore";
import { klaudiaPullsStore } from "./klaudiaPullsStore";
import { klaudiaStore } from "./klaudiaStore";

const FOLD_KEY = "k3.floatFolded";
// More than this and the box would climb over the page; the rest is on the dashboard.
const MAX_NEEDS = 4;

function readFolded(): boolean {
  try {
    return window.localStorage.getItem(FOLD_KEY) === "1";
  } catch {
    return false;
  }
}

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
  const [folded, setFolded] = useState(readFolded);
  const { thread } = useSyncExternalStore(klaudiaChatStore.subscribe, klaudiaChatStore.getSnapshot);
  const inbox = useSyncExternalStore(klaudiaInboxStore.subscribe, klaudiaInboxStore.getSnapshot);
  const slackOpen = useKlaudiaSlackOpen();
  const working = useKlaudiaWorking();
  const schedules = useSyncExternalStore(klaudiaStore.subscribe, klaudiaStore.getSnapshot);
  const pulls = useSyncExternalStore(klaudiaPullsStore.subscribe, klaudiaPullsStore.getSnapshot);
  const now = Math.max(inbox.now, schedules.now);
  // The worktree slots are left to the dashboard: reading them every few seconds for a
  // corner mark would cost more than a degraded slot there is worth.
  const sessions = homeSessions(threads, [], now);
  const needs = homeNeeds({
    sessions,
    notifications: inbox.notifications,
    schedules: schedules.schedules,
    worktrees: null,
    pulls: pulls.data,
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
    klaudiaChatStore.show(view);
  };
  const go = (target: HomeNeed["target"]) => {
    if (target.kind === "thread") onOpenThread(target);
    else klaudiaChatStore.show(target.view);
  };
  const facts = [
    `${sessions.running} running`,
    sessions.waiting > 0 ? `${sessions.waiting} waiting` : null,
    sessions.error > 0 ? `${sessions.error} stopped` : null,
    inbox.unread > 0 ? `${inbox.unread} new` : null,
  ].filter(Boolean);

  const fold = (next: boolean) => {
    setFolded(next);
    try {
      window.localStorage.setItem(FOLD_KEY, next ? "1" : "0");
    } catch {
      // The choice still holds until the app restarts.
    }
  };
  const face = (
    <span data-k3-float-face>
      {FACES.map(([name, url]) => (
        <img key={name} alt="" src={url} data-on={name === mood ? "" : undefined} />
      ))}
    </span>
  );
  const label =
    needs.length > 0
      ? `Klaudia: ${needs.length} ${needs.length === 1 ? "thing needs" : "things need"} you`
      : `Klaudia: ${MOODS[mood]}`;

  if (folded) {
    // Folded away: her face, and how much needs him. A click brings the box back.
    return (
      <div data-k3-float>
        <button type="button" aria-label={label} onClick={() => fold(false)}>
          <span data-k3-float-mark data-mood={mood}>
            {needs.length > 0 ? <span data-k3-float-label>{words.headline}</span> : null}
            {face}
            {needs.length > 0 ? <span data-k3-float-count>{needs.length}</span> : null}
          </span>
        </button>
      </div>
    );
  }

  const shownNeeds = needs.slice(0, MAX_NEEDS);
  return (
    <div data-k3-float>
      <section data-k3-home data-k3-float-box aria-label={label}>
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            aria-label="kontrol dashboard"
            data-k3-float-mark
            data-mood={mood}
            onClick={() => show("home")}
          >
            {face}
          </button>
          <div className="flex min-w-0 flex-1 flex-col">
            <b data-k3-wordmark className="self-start text-sm font-extrabold tracking-tight">
              {"Hey Faiq,"}
            </b>
            <span className="truncate text-xs text-muted-foreground">{MOODS[mood]}</span>
          </div>
          <Button
            size="icon-xs"
            variant="ghost"
            aria-label="Fold Klaudia away"
            onClick={() => fold(true)}
          >
            <ChevronDownIcon />
          </Button>
        </div>
        <h2>{words.headline}</h2>
        <p data-k3-lead>{facts.join(" · ")}</p>
        {shownNeeds.length > 0 ? (
          <ul className="flex flex-col gap-1.5" aria-label="Needs you">
            {shownNeeds.map((need) => (
              <Need key={need.key} need={need} now={now} onGo={() => go(need.target)} />
            ))}
          </ul>
        ) : null}
        {needs.length > shownNeeds.length ? (
          <Button size="xs" variant="ghost" onClick={() => show("home")}>
            {`and ${needs.length - shownNeeds.length} more`}
          </Button>
        ) : null}
        <div data-k3-float-foot>
          {thread === null ? (
            // Nothing chosen yet: the thread on screen can become Klaudia's.
            <Button size="sm" variant="outline" disabled={!canPin} onClick={onPin}>
              <PinIcon />
              Pin thread
            </Button>
          ) : (
            // Round and teal with a white mark, like the composer's send button.
            <button
              type="button"
              data-k3-chat-button
              aria-label={working ? "Chat, Klaudia is working" : "Chat"}
              data-k3-working={working ? "on" : undefined}
              disabled={onKlaudiaThread}
              onClick={() => show("chat")}
            >
              {working ? (
                <LoaderCircleIcon className="size-4 animate-spin" />
              ) : (
                <MessageCircleIcon className="size-4" />
              )}
            </button>
          )}
          <div className="flex-1" />
          <div className="relative">
            <Button
              size="icon-sm"
              variant="outline"
              aria-label={slackOpen > 0 ? `Slack, ${slackOpen} to answer` : "Slack"}
              onClick={() => show("slack")}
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
            variant="outline"
            aria-label="Pull requests and agreements"
            onClick={() => show("pulls")}
          >
            <ListChecksIcon />
          </Button>
          <Button
            size="icon-sm"
            variant="outline"
            aria-label="Klaudia's schedules"
            onClick={() => show("schedules")}
          >
            <CalendarClockIcon />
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
        </div>
      </section>
    </div>
  );
}
