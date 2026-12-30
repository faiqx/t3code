/* oxlint-disable t3code/no-untranslated-copy -- K3 is English only. */
// K3: the worktree slots, shown in Klaudia's overlay: which of wt's slots are taken, what
// each one is running, and how much memory and disk is left, with the T3 thread working in it. It only reads.
import { ExternalLinkIcon, GlobeIcon, MessagesSquareIcon } from "lucide-react";
import { useState, useSyncExternalStore } from "react";

import { Button } from "~/components/ui/button";
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "~/components/ui/empty";
import { Spinner } from "~/components/ui/spinner";

import type { KlaudiaWorktree } from "./klaudiaPanel";
import { gap } from "./klaudiaTime";
import { klaudiaWorktreesStore } from "./klaudiaWorktreesStore";

import "./k3.css";

type SlotState = "running" | "starting" | "parked" | "stale" | "degraded" | "free";

// running: a dev server answers. starting: just made, its stack still coming up. parked:
// stack up, dev servers off. stale: parked for over a week with no thread, so a candidate to
// tear down. degraded: containers missing, or the worktree folder is gone.
const STATES: Record<SlotState, string> = {
  running: "Running",
  starting: "Starting",
  parked: "Parked",
  stale: "Stale",
  degraded: "Degraded",
  free: "Free",
};
const STARTING_MS = 15 * 60_000;
const STALE_MS = 7 * 86_400_000;

function slotState(slot: KlaudiaWorktree, hasThread: boolean, now: number): SlotState {
  const age = now - new Date(slot.created).getTime();
  if (!slot.exists) return "degraded";
  if (slot.containers_up < slot.containers_want) {
    return age < STARTING_MS ? "starting" : "degraded";
  }
  if (slot.be_up || slot.fe_up) return "running";
  return age > STALE_MS && !hasThread ? "stale" : "parked";
}

/** What the slot is for, read from its branch: a pick and where it goes, or a ticket. */
function slotKind(slot: KlaudiaWorktree): string {
  const branch = slot.branch ?? "";
  if (branch.startsWith("cherry-pick/")) {
    return branch.includes("-main-") ? "pick → main" : "pick → staging";
  }
  if (branch.startsWith("staging-base/")) return "staging base";
  return slot.ticket ? "ticket" : "branch";
}

/** The age in one unit, short enough for a tile. */
function shortAge(iso: string, now: number): string {
  const minutes = Math.max(0, Math.round((now - new Date(iso).getTime()) / 60_000));
  if (minutes < 60) return `${minutes} min`;
  return minutes < 1440 ? `${Math.floor(minutes / 60)} h` : `${Math.floor(minutes / 1440)} d`;
}

/** What of a T3 thread is needed to tell whether it works in a slot. */
export interface WorktreeThread {
  readonly environmentId: string;
  readonly id: string;
  readonly title: string;
  readonly branch: string | null;
  readonly worktreePath: string | null;
  readonly updatedAt: string;
  readonly archivedAt?: string | null | undefined;
}

/**
 * The thread that works in `slot`: one running in its folder, else one on its branch, else
 * one whose title names its ticket or its slug. Among equals the latest one touched wins.
 */
export function threadForSlot<T extends WorktreeThread>(
  slot: KlaudiaWorktree,
  threads: readonly T[],
): T | null {
  const score = (thread: T) => {
    if (thread.archivedAt) return 0;
    const title = thread.title.toLowerCase();
    if (thread.worktreePath?.includes(`/worktrees/${slot.slug}`)) return 4;
    if (slot.branch !== null && thread.branch === slot.branch) return 3;
    if (slot.ticket !== null && title.includes(slot.ticket.toLowerCase())) return 2;
    return title.includes(slot.slug.toLowerCase()) ? 1 : 0;
  };
  let best: T | null = null;
  let bestScore = 0;
  for (const thread of threads) {
    const value = score(thread);
    if (value === 0) continue;
    if (value > bestScore || (value === bestScore && best && thread.updatedAt > best.updatedAt)) {
      best = thread;
      bestScore = value;
    }
  }
  return best;
}

const gb = (bytes: number) => Math.round(bytes / 1024 ** 3);

/** A line for the overlay's header: slots taken, and what is left of the machine. */
export function useKlaudiaWorktreesSummary(): string | null {
  const { data } = useSyncExternalStore(
    klaudiaWorktreesStore.subscribe,
    klaudiaWorktreesStore.getSnapshot,
  );
  if (data === null) return null;
  const parts = [`${data.used} of ${data.total} slots taken`];
  if (data.memory) {
    parts.push(`memory ${gb(data.memory.available)} of ${gb(data.memory.total)} GB free`);
    if (data.memory.swap_total) {
      parts.push(
        `swap ${Math.round(100 * (1 - data.memory.swap_free / data.memory.swap_total))}% used`,
      );
    }
  }
  if (data.disk_free_gb !== null) parts.push(`disk ${data.disk_free_gb} GB free`);
  return parts.join(" · ");
}

function Bars({ up, of }: { up: number; of: number }) {
  return (
    <span data-k3-bars>
      {Array.from({ length: of }, (_, index) => (
        <i key={index} data-on={index < up ? "" : undefined} />
      ))}
    </span>
  );
}

interface Taken<T> {
  readonly slot: KlaudiaWorktree;
  readonly thread: T | null;
  readonly state: SlotState;
}

function Detail<T extends WorktreeThread>({
  taken,
  now,
  onOpenThread,
}: {
  taken: Taken<T>;
  now: number;
  onOpenThread: (thread: T) => void;
}) {
  const { slot, thread, state } = taken;
  return (
    <section data-k3-slot-detail data-state={state} aria-label={`Slot ${slot.slot}`}>
      <header>
        <span data-k3-slot-big>{slot.slot}</span>
        <div className="min-w-0">
          <h4>{slot.slug}</h4>
          <span data-k3-slot-pill>{`${STATES[state]} · ${gap(slot.created, now)}`}</span>
        </div>
      </header>
      {slot.exists ? null : <p role="status">The worktree folder is missing.</p>}
      <div>
        <h5>{"WHAT IS UP"}</h5>
        <dl data-k3-slot-up>
          <dt>Stack</dt>
          <dd>
            <Bars up={slot.containers_up} of={slot.containers_want} />
            <b>{`${slot.containers_up} of ${slot.containers_want}`}</b>
          </dd>
          <dt>Backend</dt>
          <dd>
            <Bars up={slot.be_up ? 1 : 0} of={1} />
            <b>{`${slot.be_up ? "on" : "off"} · ${slot.be_port}`}</b>
          </dd>
          <dt>Admin</dt>
          <dd>
            <Bars up={slot.fe_up ? 1 : 0} of={1} />
            <b>{`${slot.fe_up ? "on" : "off"} · ${slot.fe_port}`}</b>
          </dd>
        </dl>
      </div>
      <dl data-k3-slot-facts>
        <dt>Kind</dt>
        <dd>{slotKind(slot)}</dd>
        <dt>Ticket</dt>
        <dd data-mono={slot.ticket ? "" : undefined} data-none={slot.ticket ? undefined : ""}>
          {slot.ticket ?? "none"}
        </dd>
        <dt>Branch</dt>
        <dd data-mono="">{slot.branch ?? "none"}</dd>
        <dt>Thread</dt>
        <dd data-none={thread ? undefined : ""}>{thread ? thread.title : "none linked"}</dd>
      </dl>
      <footer>
        {thread ? (
          <Button size="sm" onClick={() => onOpenThread(thread)}>
            <MessagesSquareIcon />
            Open thread
          </Button>
        ) : null}
        {slot.ticket ? (
          <Button
            size="sm"
            variant="outline"
            render={
              <a
                href={`https://app.clickup.com/t/${slot.ticket}`}
                target="_blank"
                rel="noreferrer noopener"
              />
            }
          >
            <ExternalLinkIcon />
            Ticket
          </Button>
        ) : null}
        {slot.fe_up ? (
          <Button
            size="sm"
            variant="outline"
            render={
              <a
                href={`http://localhost:${slot.fe_port}`}
                target="_blank"
                rel="noreferrer noopener"
              />
            }
          >
            <GlobeIcon />
            Admin
          </Button>
        ) : null}
      </footer>
    </section>
  );
}

// The slot that most needs a look, shown until another is picked: one that is broken,
// starting or stale, else the newest.
const LOOK_FIRST: readonly SlotState[] = ["degraded", "starting", "stale"];

export function KlaudiaWorktrees<T extends WorktreeThread>({
  threads,
  onOpenThread,
}: {
  /** The T3 threads a slot may belong to, and what opening one does. */
  readonly threads: readonly T[];
  readonly onOpenThread: (thread: T) => void;
}) {
  const state = useSyncExternalStore(
    klaudiaWorktreesStore.subscribe,
    klaudiaWorktreesStore.getSnapshot,
  );
  const [picked, setPicked] = useState<number | null>(null);
  const { data, now } = state;

  if (data === null) {
    return state.status === "loading" ? (
      <div className="flex flex-1 items-center justify-center">
        <Spinner />
      </div>
    ) : (
      <Empty>
        <EmptyHeader>
          <EmptyTitle>The Klaudia service is not answering</EmptyTitle>
          <EmptyDescription>{state.message}</EmptyDescription>
        </EmptyHeader>
      </Empty>
    );
  }

  const taken = new Map<number, Taken<T>>(
    data.slots.map((slot) => {
      const thread = threadForSlot(slot, threads);
      return [slot.slot, { slot, thread, state: slotState(slot, thread !== null, now) }];
    }),
  );
  const all = [...taken.values()];
  const count = (wanted: SlotState) => all.filter((entry) => entry.state === wanted).length;
  const shown =
    (picked === null ? undefined : taken.get(picked)) ??
    LOOK_FIRST.map((wanted) => all.find((entry) => entry.state === wanted)).find(Boolean) ??
    all.toSorted((a, b) => b.slot.created.localeCompare(a.slot.created))[0];
  const lowDisk = data.disk_free_gb !== null && data.disk_free_gb < data.min_free_gb;
  const swapUsed = data.memory?.swap_total
    ? Math.round(100 * (1 - data.memory.swap_free / data.memory.swap_total))
    : 0;
  const trouble = count("degraded") + count("stale");

  return (
    <div data-k3-rack className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-7 pt-2 pb-6">
      <dl data-k3-counts data-columns="5">
        <div>
          <dd>
            {data.used}
            <small>{` / ${data.total}`}</small>
          </dd>
          <dt>Slots taken</dt>
        </div>
        <div data-tone={count("running") ? "good" : undefined}>
          <dd>{count("running")}</dd>
          <dt>Running</dt>
        </div>
        {trouble ? (
          <div data-tone="bad">
            <dd>{trouble}</dd>
            <dt>Degraded or stale</dt>
          </div>
        ) : (
          <div>
            <dd>{count("starting")}</dd>
            <dt>Starting</dt>
          </div>
        )}
        <div>
          <dd>
            {data.memory ? gb(data.memory.available) : "?"}
            <small>{" GB"}</small>
          </dd>
          <dt>Memory free</dt>
        </div>
        <div data-tone={lowDisk ? "bad" : undefined}>
          <dd>
            {data.disk_free_gb ?? "?"}
            <small>{" GB"}</small>
          </dd>
          <dt>Disk free</dt>
        </div>
      </dl>
      {lowDisk ? (
        <p data-k3-rack-warn role="status">
          <b>{`Only ${data.disk_free_gb} GB of disk is free.`}</b>
          {` A new worktree needs ${data.min_free_gb} GB.`}
        </p>
      ) : null}
      {swapUsed >= 95 && data.memory ? (
        <p data-k3-rack-warn role="status">
          <b>{`Swap is ${swapUsed}% used.`}</b>
          {` Memory has ${gb(data.memory.available)} of ${gb(data.memory.total)} GB free.`}
        </p>
      ) : null}
      <div data-k3-rack-body>
        <div data-k3-rack-grid>
          {Array.from({ length: data.total }, (_, number) => {
            const entry = taken.get(number);
            if (!entry) {
              return (
                <div key={number} data-k3-slot data-state="free">
                  <span data-k3-slot-top>
                    <i />
                    <b>{number}</b>
                  </span>
                  <span data-k3-slot-name>free</span>
                  <span />
                </div>
              );
            }
            const { slot } = entry;
            return (
              <button
                key={number}
                type="button"
                data-k3-slot
                data-state={entry.state}
                aria-pressed={entry === shown}
                aria-label={`Slot ${number}: ${slot.slug}, ${STATES[entry.state]}`}
                onClick={() => setPicked(number)}
              >
                <span data-k3-slot-top>
                  <i />
                  <b>{number}</b>
                  <small>{shortAge(slot.created, now)}</small>
                </span>
                <span data-k3-slot-name>{slot.slug}</span>
                <span data-k3-slot-meter>
                  <Bars up={slot.containers_up} of={slot.containers_want} />
                  <Bars up={(slot.be_up ? 1 : 0) + (slot.fe_up ? 1 : 0)} of={2} />
                </span>
              </button>
            );
          })}
        </div>
        {shown ? (
          <Detail taken={shown} now={now} onOpenThread={onOpenThread} />
        ) : (
          <section data-k3-slot-detail data-state="free">
            <p>All slots are free.</p>
          </section>
        )}
      </div>
      <p data-k3-rack-legend>
        {(Object.keys(STATES) as SlotState[]).map((key) => (
          <span key={key} data-state={key}>
            {STATES[key]}
          </span>
        ))}
        <span>Meter: the stack's containers, then backend and admin</span>
      </p>
    </div>
  );
}
