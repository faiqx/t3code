/* oxlint-disable t3code/no-untranslated-copy -- K3 is English only. */
// K3: the worktree slots, as a card on the kontrol dashboard: which of wt's slots are taken,
// what each one is running, and how much memory and disk is left, with the T3 thread working
// in it. It only reads.
import { ExternalLinkIcon, GlobeIcon, MessagesSquareIcon, Trash2Icon } from "lucide-react";
import { useState } from "react";

import {
  AlertDialog,
  AlertDialogClose,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogPopup,
  AlertDialogTitle,
} from "~/components/ui/alert-dialog";
import { Button } from "~/components/ui/button";

import type { KlaudiaWorktree, KlaudiaWorktrees } from "./klaudiaPanel";
import { STACK_ICONS } from "./klaudiaStackIcons";
import { teardownRequest, type TeardownRequest } from "./klaudiaTeardown";
import { gap } from "./klaudiaTime";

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
  /** Its agents' threads. A worktree an agent made belongs to the thread that sent the agent. */
  readonly agentIds?: readonly string[] | undefined;
}

/**
 * The thread that works in `slot`: the one `wt new` noted when it made the worktree (itself
 * or one of its agents), which holds even after the thread is archived. Failing that, a guess:
 * one running in its folder, else one on its branch, else one whose title names its ticket or
 * its slug. Among equals the latest one touched wins.
 */
export function threadForSlot<T extends WorktreeThread>(
  slot: KlaudiaWorktree,
  threads: readonly T[],
): T | null {
  const maker = slot.thread_id ?? null;
  const score = (thread: T) => {
    if (maker !== null && (thread.id === maker || thread.agentIds?.includes(maker))) return 5;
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

// An older panel service names no services; the count then lights that many, in order.
const STACK = ["postgres", "timescaledb", "redis"];

/** What of the slot is up: a mark per stack service, then BE and FE, each lit in the slot's colour. */
function Lights({ slot }: { slot: KlaudiaWorktree }) {
  const want = slot.services_want ?? STACK.slice(0, slot.containers_want);
  const up = slot.services_up ?? want.slice(0, slot.containers_up);
  return (
    <span data-k3-slot-lights>
      {want.map((service) => {
        const icon = STACK_ICONS[service];
        const on = up.includes(service);
        return (
          <svg
            key={service}
            viewBox="0 0 24 24"
            role="img"
            aria-label={`${icon?.label ?? service} ${on ? "up" : "down"}`}
            data-on={on ? "" : undefined}
          >
            {icon ? <path d={icon.path} /> : <circle cx="12" cy="12" r="8" />}
          </svg>
        );
      })}
      <i />
      <b data-on={slot.be_up ? "" : undefined} aria-label={`Backend ${slot.be_up ? "up" : "off"}`}>
        {"BE"}
      </b>
      <b data-on={slot.fe_up ? "" : undefined} aria-label={`Admin ${slot.fe_up ? "up" : "off"}`}>
        {"FE"}
      </b>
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
  onTeardown,
}: {
  taken: Taken<T>;
  now: number;
  onOpenThread: (thread: T) => void;
  onTeardown: ((request: TeardownRequest) => Promise<boolean>) | undefined;
}) {
  const { slot, thread, state } = taken;
  const [confirming, setConfirming] = useState(false);
  return (
    <section data-k3-slot-detail data-state={state} aria-label={`Slot ${slot.slot}`}>
      <header>
        <span data-k3-slot-big>{slot.slot}</span>
        <div className="min-w-0">
          <h4>{slot.slug}</h4>
          <span data-k3-slot-pill>{`${STATES[state]} · ${gap(slot.created, now)}`}</span>
        </div>
        {onTeardown ? (
          <button
            type="button"
            data-k3-slot-trash
            aria-label={`Tear down slot ${slot.slot}`}
            onClick={() => setConfirming(true)}
          >
            <Trash2Icon />
          </button>
        ) : null}
      </header>
      <AlertDialog open={confirming} onOpenChange={setConfirming}>
        <AlertDialogPopup>
          <AlertDialogHeader>
            <AlertDialogTitle>{`Tear down slot ${slot.slot}?`}</AlertDialogTitle>
            <AlertDialogDescription>
              {`Klaudia checks that nothing still needs ${slot.slug}: its thread, open pull requests, unpushed work and the ticket. She tears it down only if all of that is clear, and tells you what blocks it otherwise.`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogClose render={<Button variant="outline" />}>Cancel</AlertDialogClose>
            <Button
              variant="destructive"
              onClick={() => {
                setConfirming(false);
                void onTeardown?.(teardownRequest(slot, thread));
              }}
            >
              Ask Klaudia
            </Button>
          </AlertDialogFooter>
        </AlertDialogPopup>
      </AlertDialog>
      {slot.exists ? null : <p role="status">The worktree folder is missing.</p>}
      <dl data-k3-slot-facts>
        <dt>Stack</dt>
        <dd>{`${slot.containers_up} of ${slot.containers_want}`}</dd>
        <dt>Servers</dt>
        <dd>
          {slot.be_up && slot.fe_up
            ? "both on"
            : slot.be_up
              ? "backend on"
              : slot.fe_up
                ? "admin on"
                : "both off"}
        </dd>
        <dt>Kind</dt>
        <dd>{slotKind(slot)}</dd>
        <dt>Ticket</dt>
        <dd data-none={slot.ticket ? undefined : ""}>{slot.ticket ?? "none"}</dd>
        <dt>Thread</dt>
        <dd data-none={thread ? undefined : ""}>
          {thread
            ? thread.title
            : slot.started_by
              ? `none · started by ${slot.started_by}`
              : "none linked"}
        </dd>
      </dl>
      {/* Always the same three, in the same places; one with nothing to open is greyed out. */}
      <footer>
        <button
          type="button"
          data-k3-slot-action="main"
          disabled={!thread}
          onClick={() => (thread ? onOpenThread(thread) : undefined)}
        >
          <MessagesSquareIcon />
          Thread
        </button>
        {slot.ticket ? (
          <a
            data-k3-slot-action
            href={`https://app.clickup.com/t/${slot.ticket}`}
            target="_blank"
            rel="noreferrer noopener"
          >
            <ExternalLinkIcon />
            Ticket
          </a>
        ) : (
          <span data-k3-slot-action aria-disabled="true">
            <ExternalLinkIcon />
            Ticket
          </span>
        )}
        {slot.fe_up ? (
          <a
            data-k3-slot-action
            href={`http://localhost:${slot.fe_port}`}
            target="_blank"
            rel="noreferrer noopener"
          >
            <GlobeIcon />
            Admin
          </a>
        ) : (
          <span data-k3-slot-action aria-disabled="true">
            <GlobeIcon />
            Admin
          </span>
        )}
      </footer>
    </section>
  );
}

// The slot that most needs a look, shown until another is picked: one that is broken,
// starting or stale, else the newest.
const LOOK_FIRST: readonly SlotState[] = ["degraded", "starting", "stale"];

export function KlaudiaRack<T extends WorktreeThread>({
  data,
  now,
  threads,
  onOpenThread,
  onTeardown,
}: {
  readonly data: KlaudiaWorktrees;
  readonly now: number;
  /** The T3 threads a slot may belong to, and what opening one does. */
  readonly threads: readonly T[];
  readonly onOpenThread: (thread: T) => void;
  /** Asks Klaudia to tear a slot down. Without it the panel offers no teardown. */
  readonly onTeardown?: ((request: TeardownRequest) => Promise<boolean>) | undefined;
}) {
  const [picked, setPicked] = useState<number | null>(null);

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
  const swapFull = swapUsed >= 95;

  return (
    <section data-k3-card data-k3-rack aria-label="Worktrees">
      <h3>{"WORKTREES"}</h3>
      <dl data-k3-counts data-columns="6">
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
        <div>
          <dd>{count("parked")}</dd>
          <dt>Parked</dt>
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
            {swapFull ? <em>{`swap ${swapUsed}%`}</em> : null}
          </dd>
          <dt>Memory free</dt>
        </div>
        <div data-tone={lowDisk ? "bad" : undefined}>
          <dd>
            {data.disk_free_gb ?? "?"}
            <small>{" GB"}</small>
            {lowDisk ? <em>{`needs ${data.min_free_gb}`}</em> : null}
          </dd>
          <dt>Disk free</dt>
        </div>
      </dl>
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
                <Lights slot={slot} />
              </button>
            );
          })}
        </div>
        {shown ? (
          <Detail
            key={shown.slot.slug}
            taken={shown}
            now={now}
            onOpenThread={onOpenThread}
            onTeardown={onTeardown}
          />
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
        <span>Lit when up: Postgres, Timescale, Redis, then backend (BE) and admin (FE)</span>
      </p>
    </section>
  );
}
