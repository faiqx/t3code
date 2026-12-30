/* oxlint-disable t3code/no-untranslated-copy -- K3 is English only. */
// K3: the worktree slots, shown in Klaudia's overlay: which of wt's slots are taken, what
// each one is running, and how much memory and disk is left, with the T3 thread working in it. It only reads.
import { ExternalLinkIcon, GlobeIcon, MessagesSquareIcon } from "lucide-react";
import { useSyncExternalStore } from "react";

import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "~/components/ui/empty";
import { Spinner } from "~/components/ui/spinner";

import type { KlaudiaWorktree } from "./klaudiaPanel";
import { gap } from "./klaudiaTime";
import { klaudiaWorktreesStore } from "./klaudiaWorktreesStore";

type SlotState = "running" | "parked" | "degraded" | "free";

// running: stack up, backend and admin serving. parked: stack up, dev servers off.
// degraded: containers missing, or the worktree folder is gone.
const STATES: Record<
  SlotState,
  { label: string; variant: "success" | "info" | "warning" | "outline" }
> = {
  running: { label: "Running", variant: "success" },
  parked: { label: "Parked", variant: "info" },
  degraded: { label: "Degraded", variant: "warning" },
  free: { label: "Free", variant: "outline" },
};

function slotState(slot: KlaudiaWorktree | undefined): SlotState {
  if (!slot) return "free";
  if (!slot.exists || slot.containers_up < slot.containers_want) return "degraded";
  return slot.be_up && slot.fe_up ? "running" : "parked";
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

function Row({
  slot,
  now,
  thread,
  onOpenThread,
}: {
  slot: KlaudiaWorktree;
  now: number;
  thread: WorktreeThread | null;
  onOpenThread: () => void;
}) {
  const state = slotState(slot);
  const facts = [
    !slot.exists
      ? "folder missing"
      : slot.containers_up < slot.containers_want
        ? `stack ${slot.containers_up} of ${slot.containers_want}`
        : null,
    state === "running"
      ? `admin on port ${slot.fe_port}`
      : state === "parked"
        ? "servers off"
        : null,
    slot.branch,
    `${gap(slot.created, now)} old`,
  ].filter(Boolean);
  return (
    <li className="flex items-center gap-3 rounded-md px-2 py-2 text-sm hover:bg-accent">
      <span className="flex w-8 shrink-0 justify-center">
        <Badge variant={STATES[state].variant}>{slot.slot}</Badge>
      </span>
      <span className="flex w-24 shrink-0">
        <Badge variant={STATES[state].variant}>{STATES[state].label}</Badge>
      </span>
      <span className="flex min-w-40 flex-1 flex-col">
        <span className="truncate font-medium">{slot.slug}</span>
        <span className="truncate text-xs text-muted-foreground">{facts.join(" · ")}</span>
      </span>
      {thread ? (
        <Button
          size="xs"
          variant="ghost"
          aria-label={`Thread: ${thread.title}`}
          onClick={onOpenThread}
        >
          <MessagesSquareIcon />
          <span className="max-w-48 truncate">{thread.title}</span>
        </Button>
      ) : null}
      {slot.fe_up ? (
        <Button
          size="xs"
          variant="ghost"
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
      {slot.ticket ? (
        <Button
          size="xs"
          variant="ghost"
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
    </li>
  );
}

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

  const bySlot = new Map(data.slots.map((slot) => [slot.slot, slot]));
  const count = (wanted: SlotState) =>
    wanted === "free"
      ? data.total - data.used
      : data.slots.filter((slot) => slotState(slot) === wanted).length;
  const lowDisk = data.disk_free_gb !== null && data.disk_free_gb < data.min_free_gb;

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-7 pt-2 pb-6">
      <div className="flex flex-wrap gap-1" role="img" aria-label="The slots, by number">
        {Array.from({ length: data.total }, (_, slot) => (
          <span key={slot} className="flex w-8 justify-center">
            <Badge size="lg" variant={STATES[slotState(bySlot.get(slot))].variant}>
              {slot}
            </Badge>
          </span>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
        {(Object.keys(STATES) as SlotState[]).map((key) => (
          <span key={key} className="flex items-center gap-1">
            <Badge size="sm" variant={STATES[key].variant}>
              {count(key)}
            </Badge>
            {STATES[key].label}
          </span>
        ))}
      </div>
      {lowDisk ? (
        <p className="text-xs text-warning-foreground" role="status">
          Only {data.disk_free_gb} GB of disk is free; a new worktree needs {data.min_free_gb} GB.
        </p>
      ) : null}
      {data.slots.length === 0 ? (
        <Empty>
          <EmptyHeader>
            <EmptyTitle>No worktrees</EmptyTitle>
            <EmptyDescription>All slots are free.</EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <ul className="flex flex-col">
          {data.slots.map((slot) => {
            const thread = threadForSlot(slot, threads);
            return (
              <Row
                key={slot.slot}
                slot={slot}
                now={now}
                thread={thread}
                onOpenThread={() => (thread ? onOpenThread(thread) : undefined)}
              />
            );
          })}
        </ul>
      )}
    </div>
  );
}
