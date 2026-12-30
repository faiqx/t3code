/* oxlint-disable t3code/no-untranslated-copy -- K3 is English only. */
// K3: Klaudia's row at the top of the sidebar, under the title bar. One row: "Chat",
// which opens her chat over the app, a bell for what her automation reported, with
// the number not yet read, and small buttons for her schedules and the worktree slots.
import {
  BellIcon,
  CalendarClockIcon,
  FolderGit2Icon,
  MessageCircleIcon,
  PinIcon,
} from "lucide-react";
import { useSyncExternalStore } from "react";

import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";

import "./k3.css";
import { useCurrentThread, useOnKlaudiaThread } from "./KlaudiaChat";
import { klaudiaChatStore } from "./klaudiaChatStore";
import { klaudiaInboxStore } from "./klaudiaInboxStore";

export function KlaudiaDock() {
  const { thread } = useSyncExternalStore(klaudiaChatStore.subscribe, klaudiaChatStore.getSnapshot);
  const { unread } = useSyncExternalStore(
    klaudiaInboxStore.subscribe,
    klaudiaInboxStore.getSnapshot,
  );
  const current = useCurrentThread();
  const onKlaudiaThread = useOnKlaudiaThread();

  return (
    <div className="flex min-w-0 items-center gap-1 pt-1">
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
          <MessageCircleIcon />
          <span className="truncate">Chat</span>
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
          <span className="pointer-events-none absolute -top-1 -right-1 flex" aria-hidden>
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
      <Button
        size="icon-sm"
        variant="outline"
        aria-label="Worktrees"
        onClick={() => klaudiaChatStore.show("worktrees")}
      >
        <FolderGit2Icon />
      </Button>
    </div>
  );
}
