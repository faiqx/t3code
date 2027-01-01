/* oxlint-disable t3code/no-untranslated-copy -- K3 is English only. */
// K3: the "Follow up" button. It opens a list right under itself, joined to it by one outline:
// a new thread, or one of the threads that exist, found by typing. Picking one sends the
// request there, so the pick is the confirmation. Afterwards the button rests.
import { Popover } from "@base-ui/react/popover";
import { BotIcon, PlusIcon, SearchIcon, TimerIcon } from "lucide-react";
import { useState, useSyncExternalStore } from "react";

import { usePortalContainer } from "~/components/ui/portal-container";

import "./k3.css";
import { ADDRESS_REST_MS, klaudiaAddressStore } from "./klaudiaAddressStore";
import { gap } from "./klaudiaTime";
import type { AddressRequest } from "./useAddressNeed";

/** A thread a request can be sent to. */
export interface FollowThread {
  readonly id: string;
  readonly title: string;
  readonly updatedAt: string;
  readonly archivedAt: string | null;
  readonly deletedAt: string | null;
  readonly branch?: string | null | undefined;
  /** At work right now. */
  readonly working?: boolean | undefined;
  /** It waits for Faiq's answer, so it cannot take a message. */
  readonly waiting?: boolean | undefined;
}

/** Where a follow-up can go: a new thread, or one that exists. */
export interface FollowHand {
  readonly threads: readonly FollowThread[];
  readonly fresh: ((request: AddressRequest) => Promise<boolean>) | undefined;
  readonly tell: ((threadId: string, text: string) => Promise<boolean>) | undefined;
}

/** The threads to offer: its owner first, then those at work, then the latest; found by words. */
export function followThreads(
  threads: readonly FollowThread[],
  query: string,
  ownerId: string | null,
): FollowThread[] {
  const words = query.trim().toLowerCase();
  const rank = (thread: FollowThread) => (thread.id === ownerId ? 0 : thread.working ? 1 : 2);
  return threads
    .filter((thread) => thread.archivedAt === null && thread.deletedAt === null)
    .filter((thread) => `${thread.title} ${thread.branch ?? ""}`.toLowerCase().includes(words))
    .toSorted((a, b) => rank(a) - rank(b) || b.updatedAt.localeCompare(a.updatedAt));
}

export function K3FollowUp({
  name,
  restKey,
  request,
  hand,
  ownerId = null,
  now,
}: {
  /** What it follows up, for the button's spoken name. */
  readonly name: string;
  /** Under which the button rests after it sent. */
  readonly restKey: string;
  readonly request: AddressRequest;
  readonly hand: FollowHand;
  /** The thread that already has this, listed first. */
  readonly ownerId?: string | null;
  readonly now: number;
}) {
  const rests = useSyncExternalStore(
    klaudiaAddressStore.subscribe,
    klaudiaAddressStore.getSnapshot,
  );
  const container = usePortalContainer();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  // The row the arrow keys are on; none until one is pressed, so a stray Enter sends nothing.
  const [active, setActive] = useState(-1);
  const threads = hand.tell ? followThreads(hand.threads, query, ownerId) : [];
  const owner = threads.find((thread) => thread.id === ownerId);
  // Its owner comes before "New thread": that is where it most likely belongs.
  const choices: readonly (FollowThread | null)[] = [
    ...(owner ? [owner] : []),
    ...(hand.fresh ? [null] : []),
    ...threads.filter((thread) => thread !== owner),
  ];
  const left = (rests[restKey] ?? 0) - now;

  const show = (next: boolean) => {
    setOpen(next);
    setQuery("");
    setActive(-1);
  };
  const send = (thread: FollowThread | null) => {
    if (thread?.waiting) return;
    show(false);
    klaudiaAddressStore.rest(restKey, now);
    const wake = () => klaudiaAddressStore.wake(restKey);
    const done =
      thread === null
        ? (hand.fresh?.(request) ?? Promise.resolve(false))
        : (hand.tell?.(thread.id, request.prompt) ?? Promise.resolve(false));
    void done.then((ok) => (ok ? undefined : wake()), wake);
  };

  return (
    <Popover.Root open={open} onOpenChange={show}>
      <Popover.Trigger
        data-k3-btn="action"
        data-k3-address
        aria-label={`Follow up: ${name}`}
        disabled={left > 0}
      >
        {left > 0 ? <TimerIcon /> : <BotIcon />}
        {left > 0
          ? `${Math.min(ADDRESS_REST_MS / 60_000, Math.ceil(left / 60_000))} min`
          : "Follow up"}
      </Popover.Trigger>
      <Popover.Portal container={container}>
        <Popover.Positioner data-k3-follow-at side="bottom" align="end" sideOffset={0}>
          <Popover.Popup data-k3-follow aria-label={`Where to follow up: ${name}`}>
            <div data-k3-follow-body>
              <label>
                <SearchIcon />
                <input
                  aria-label="Find a thread"
                  placeholder="Search threads"
                  value={query}
                  autoFocus
                  onChange={(event) => {
                    setQuery(event.target.value);
                    setActive(-1);
                  }}
                  onKeyDown={(event) => {
                    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
                      event.preventDefault();
                      const step = event.key === "ArrowDown" ? 1 : -1;
                      setActive((active + step + choices.length) % Math.max(choices.length, 1));
                    } else if (event.key === "Enter" && active >= 0) {
                      const choice = choices[active];
                      if (choice !== undefined) send(choice);
                    }
                  }}
                />
              </label>
              <ul>
                {choices.map((thread, index) =>
                  thread === null ? (
                    <li key="new">
                      <button
                        type="button"
                        data-active={index === active ? "" : undefined}
                        onClick={() => send(null)}
                      >
                        <PlusIcon />
                        <span>New thread</span>
                      </button>
                    </li>
                  ) : (
                    <li key={thread.id}>
                      <button
                        type="button"
                        data-active={index === active ? "" : undefined}
                        disabled={thread.waiting}
                        onClick={() => send(thread)}
                      >
                        <i data-live={thread.working ? "" : undefined} />
                        <span>{thread.title}</span>
                        {thread.id === ownerId ? <b>owns it</b> : null}
                        <small>
                          {thread.waiting
                            ? "waits for you"
                            : thread.working
                              ? "working now"
                              : `${gap(thread.updatedAt, now)} ago`}
                        </small>
                      </button>
                    </li>
                  ),
                )}
              </ul>
            </div>
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}
