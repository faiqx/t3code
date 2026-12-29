/* oxlint-disable t3code/no-untranslated-copy -- K3 is English only. */
// K3: Klaudia's row at the top of the sidebar, under the title bar. One row: her portrait and "Talk to
// Klaudia", which opens her chat over the app, a bell for what her automation reported, with
// the number not yet read, and a small button for her schedules.
import { BellIcon, CalendarClockIcon, PinIcon } from "lucide-react";
import { useSyncExternalStore } from "react";

import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";

import "./k3.css";
import { useCurrentThread, useOnKlaudiaThread } from "./KlaudiaChat";
import { klaudiaChatStore } from "./klaudiaChatStore";
import { klaudiaInboxStore } from "./klaudiaInboxStore";
import avatarUrl from "./klaudia-avatar.jpg";

export function KlaudiaDock() {
  const { thread } = useSyncExternalStore(klaudiaChatStore.subscribe, klaudiaChatStore.getSnapshot);
  const { unread } = useSyncExternalStore(
    klaudiaInboxStore.subscribe,
    klaudiaInboxStore.getSnapshot,
  );
  const current = useCurrentThread();
  const onKlaudiaThread = useOnKlaudiaThread();

  return (
    <div className="flex min-w-0 items-center gap-1">
      {thread === null ? (
        // Nothing chosen yet: the thread on screen can become Klaudia's.
        <Button
          size="sm"
          variant="outline"
          className="min-w-0 flex-1 justify-start"
          disabled={current === null}
          onClick={() => (current === null ? undefined : klaudiaChatStore.setThread(current))}
        >
          <PinIcon />
          <span className="truncate">Make this Klaudia's thread</span>
        </Button>
      ) : (
        <Button
          size="sm"
          className="min-w-0 flex-1 justify-start"
          disabled={onKlaudiaThread}
          onClick={() => klaudiaChatStore.show("chat")}
        >
          <img alt="" src={avatarUrl} className="size-4 shrink-0 rounded-full object-cover" />
          <span className="truncate">
            {onKlaudiaThread ? "You are talking to Klaudia" : "Talk to Klaudia"}
          </span>
        </Button>
      )}
      <div className="relative">
        <Button
          size="icon-sm"
          variant="outline"
          aria-label={unread > 0 ? `Klaudia's inbox, ${unread} unread` : "Klaudia's inbox"}
          onClick={() => klaudiaChatStore.show("inbox")}
        >
          <BellIcon />
        </Button>
        {unread > 0 ? (
          <span className="pointer-events-none absolute -top-1.5 -right-1.5" aria-hidden>
            <Badge size="sm" variant="destructive">
              {unread > 99 ? "99+" : unread}
            </Badge>
          </span>
        ) : null}
      </div>
      <Button
        size="icon-sm"
        variant="outline"
        aria-label="Klaudia's schedules"
        onClick={() => klaudiaChatStore.show("schedules")}
      >
        <CalendarClockIcon />
      </Button>
    </div>
  );
}
