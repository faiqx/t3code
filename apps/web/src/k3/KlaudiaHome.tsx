/* oxlint-disable t3code/no-untranslated-copy -- K3 is English only. */
// K3: the kontrol dashboard, the overlay's first page: what needs Faiq, the sessions at work,
// the automation and the worktree slots, with Klaudia's face following how things stand.
// It only reads; every row leads to the thread or the view that holds the thing itself.
import {
  AlarmClockIcon,
  BellRingIcon,
  BotIcon,
  HardDriveIcon,
  SirenIcon,
  TimerIcon,
  type LucideIcon,
} from "lucide-react";
import { useSyncExternalStore } from "react";

import { ADDRESS_REST_MS, klaudiaAddressStore } from "./klaudiaAddressStore";
import { K3Button } from "./K3Button";
import { K3Tag } from "./K3Tag";
import type { KlaudiaView } from "./klaudiaChatStore";
import {
  homeMood,
  homeNeeds,
  homeSessions,
  homeWords,
  type HomeNeed,
  type HomeThread,
} from "./klaudiaHome.logic";
import { FACES, MOODS } from "./klaudiaFaces";
import type { AddressRequest } from "./useAddressNeed";
import { useSecondClick } from "./useSecondClick";
import { klaudiaInboxStore } from "./klaudiaInboxStore";
import { klaudiaKpiStore } from "./klaudiaKpiStore";
import { KlaudiaMonth } from "./KlaudiaMonth";
import { klaudiaStore } from "./klaudiaStore";
import { clockTime, gap } from "./klaudiaTime";
import type { TeardownRequest } from "./klaudiaTeardown";
import { nudgeKlaudiaPulls } from "./klaudiaPanel";
import { klaudiaPullsStore } from "./klaudiaPullsStore";
import { KlaudiaRack, threadForSlot } from "./KlaudiaWorktrees";
import { klaudiaWorktreesStore } from "./klaudiaWorktreesStore";

import { toastManager } from "~/components/ui/toast";

import "./k3.css";

/** The tiles whose mark is a picture: a passed deadline, on-call, a full disk. */
const MARK_ICONS: Readonly<Record<string, LucideIcon>> = {
  alarm: AlarmClockIcon,
  siren: SirenIcon,
  disk: HardDriveIcon,
};

const weekday = new Intl.DateTimeFormat(undefined, { weekday: "short" });
const two = (value: number) => String(value).padStart(2, "0");
// "Wed 30.12", whatever the locale's own order of day and month.
const caption = (now: number) => {
  const date = new Date(now);
  return `${weekday.format(date)} ${two(date.getDate())}.${two(date.getMonth() + 1)}`;
};

// As many of the latest notes as the inbox card lists; the rest are in the inbox itself.
const INBOX_ROWS = 20;

/** Sends the reviewers another nudge and says who got one. Resolves to whether any was sent. */
export async function sendNudge(urls: readonly string[]): Promise<boolean> {
  try {
    const { sent, skipped } = await nudgeKlaudiaPulls(urls);
    if (sent.length > 0) {
      toastManager.add({
        type: "success",
        title: `Nudged ${sent.map((entry) => entry.name).join(", ")}`,
        ...(skipped.length > 0
          ? { description: skipped.map((entry) => `${entry.ref}: ${entry.why}`).join("; ") }
          : {}),
      });
      await klaudiaPullsStore.refresh();
      return true;
    }
    toastManager.add({
      type: "error",
      title: "Nobody was nudged",
      description:
        skipped.map((entry) => `${entry.ref}: ${entry.why}`).join("; ") ||
        "None of them is waiting for a first review any more.",
    });
  } catch (error) {
    toastManager.add({
      type: "error",
      title: "Could not nudge",
      description: error instanceof Error ? error.message : String(error),
    });
  }
  return false;
}

export function Need({
  need,
  now,
  onGo,
  onAddress,
}: {
  need: HomeNeed;
  now: number;
  onGo: () => void;
  /**
   * Starts a new thread on it and says whether it started; without one the row has only its
   * own action.
   */
  onAddress?: ((request: AddressRequest) => Promise<boolean>) | undefined;
}) {
  const rests = useSyncExternalStore(
    klaudiaAddressStore.subscribe,
    klaudiaAddressStore.getSnapshot,
  );
  const address = need.address;
  // A nudge is a Slack message to colleagues, so it takes a second click.
  const [nudging, nudge] = useSecondClick(() => {
    klaudiaAddressStore.rest(need.key, now);
    void sendNudge(need.nudge ?? []).then((sent) =>
      sent ? undefined : klaudiaAddressStore.wake(need.key),
    );
  });
  // A thread is real work, so starting one takes a second click too.
  const [addressing, addressIt] = useSecondClick(() => {
    if (!onAddress || !address) return;
    klaudiaAddressStore.rest(need.key, now);
    void onAddress({ title: need.title, prompt: address }).then(
      (started) => (started ? undefined : klaudiaAddressStore.wake(need.key)),
      () => klaudiaAddressStore.wake(need.key),
    );
  });
  // After a click the button rests, so the same work is not started twice.
  const left = (rests[need.key] ?? 0) - now;
  const Mark = MARK_ICONS[need.mark];
  return (
    <li data-k3-need-row>
      <button type="button" data-k3-need onClick={onGo}>
        <span data-k3-mark={need.hot ? "hot" : "calm"}>{Mark ? <Mark /> : need.mark}</span>
        <span className="flex min-w-0 flex-1 flex-col text-left">
          <strong className="truncate">{need.title}</strong>
          <small className="truncate">{need.detail}</small>
        </span>
      </button>
      {onAddress && address ? (
        <K3Button
          kind="action"
          data-k3-address
          aria-label={`Address it: ${need.title}`}
          armed={addressing}
          disabled={left > 0}
          onClick={addressIt}
        >
          {left > 0 ? <TimerIcon /> : <BotIcon />}
          {left > 0
            ? `${Math.min(ADDRESS_REST_MS / 60_000, Math.ceil(left / 60_000))} min`
            : addressing
              ? "Click again"
              : "Address it"}
        </K3Button>
      ) : null}
      {onAddress && need.nudge ? (
        <K3Button
          kind="action"
          data-k3-address
          armed={nudging}
          aria-label={`Nudge: ${need.title}`}
          disabled={left > 0}
          onClick={nudge}
        >
          {left > 0 ? <TimerIcon /> : <BellRingIcon />}
          {left > 0
            ? `${Math.min(ADDRESS_REST_MS / 60_000, Math.ceil(left / 60_000))} min`
            : nudging
              ? "Click again"
              : "Nudge"}
        </K3Button>
      ) : null}
    </li>
  );
}

export function KlaudiaHome<T extends HomeThread>({
  threads,
  onOpenThread,
  onOpenView,
  onAddress,
  onTeardown,
}: {
  readonly threads: readonly T[];
  /** Asks Klaudia to tear a worktree slot down, and says whether the request was sent. */
  readonly onTeardown?: ((request: TeardownRequest) => Promise<boolean>) | undefined;
  /** Starts a new thread on a need, and says whether it started. */
  readonly onAddress?: ((request: AddressRequest) => Promise<boolean>) | undefined;
  readonly onOpenThread: (thread: { environmentId: string; id: string }) => void;
  readonly onOpenView: (view: KlaudiaView) => void;
}) {
  const inbox = useSyncExternalStore(klaudiaInboxStore.subscribe, klaudiaInboxStore.getSnapshot);
  const schedules = useSyncExternalStore(klaudiaStore.subscribe, klaudiaStore.getSnapshot);
  const worktrees = useSyncExternalStore(
    klaudiaWorktreesStore.subscribe,
    klaudiaWorktreesStore.getSnapshot,
  );
  const pulls = useSyncExternalStore(klaudiaPullsStore.subscribe, klaudiaPullsStore.getSnapshot);
  const kpi = useSyncExternalStore(klaudiaKpiStore.subscribe, klaudiaKpiStore.getSnapshot);
  // The stores read the clock when they refresh; the freshest of them is "now" here.
  const now = Math.max(inbox.now, schedules.now, worktrees.now);
  const slots = worktrees.data?.slots ?? [];
  const sessions = homeSessions(threads, slots, now);
  const needs = homeNeeds({
    sessions,
    notifications: inbox.notifications,
    schedules: schedules.schedules,
    worktrees: worktrees.data,
    pulls: pulls.data,
    slotThreads: new Map(
      slots.flatMap((slot) => {
        const owner = threadForSlot(slot, threads);
        return owner ? [[slot.slot, { title: owner.title, id: owner.id }] as const] : [];
      }),
    ),
    now,
  });
  const runningSchedules = schedules.schedules.filter((schedule) => schedule.state === "running");
  const nextSchedules = schedules.schedules
    .filter((schedule) => schedule.state === "waiting" && schedule.next !== null)
    .toSorted((a, b) => Date.parse(a.next ?? "") - Date.parse(b.next ?? ""));
  const mood = homeMood({
    needs,
    sessions,
    scheduleRunning: runningSchedules.length > 0,
    now,
  });
  const words = homeWords(needs.length, sessions.running, now);
  const go = (target: HomeNeed["target"]) =>
    target.kind === "thread" ? onOpenThread(target) : onOpenView(target.view);
  const unreachable =
    inbox.status === "unreachable" ||
    schedules.status === "unreachable" ||
    worktrees.status === "unreachable";

  const data = worktrees.data;
  return (
    <div data-k3-home className="min-h-0 flex-1 overflow-y-auto">
      <section data-k3-hero>
        <div data-k3-face role="img" aria-label={`Klaudia: ${MOODS[mood]}`}>
          {FACES.map(([name, url]) => (
            <img key={name} alt="" src={url} data-on={name === mood ? "" : undefined} />
          ))}
          <span data-k3-nametag>
            <i data-mood={mood} />
            <b data-k3-wordmark>{"klaudia"}</b>
            <span>{MOODS[mood]}</span>
          </span>
        </div>
        <div data-k3-hero-side>
          <p data-k3-caption>
            {`${caption(now)} · ${clockTime(new Date(now).toISOString(), now)} · ${sessions.running} ${sessions.running === 1 ? "session" : "sessions"} running`}
          </p>
          <h2>
            {words.greeting} <em data-k3-wordmark>{words.headline}</em>
          </h2>
          <p data-k3-lead role={unreachable ? "status" : undefined}>
            {unreachable
              ? "The Klaudia service is not answering, so automation and worktrees may be out of date."
              : words.lead}
          </p>
          {/* The list keeps its place and scrolls, so the hero is the same height with one need or six. */}
          <ul data-k3-needs aria-label="Needs you">
            {needs.map((need) => (
              <Need
                key={need.key}
                need={need}
                now={now}
                onGo={() => go(need.target)}
                onAddress={onAddress}
              />
            ))}
          </ul>
          <dl data-k3-counts data-k3-strip aria-label="Sessions in numbers">
            <div>
              <dd>{sessions.running}</dd>
              <dt>running</dt>
            </div>
            <div data-tone="wait">
              <dd>{sessions.waiting}</dd>
              <dt>waiting</dt>
            </div>
            <div data-tone="error">
              <dd>{sessions.error}</dd>
              <dt>error</dt>
            </div>
            <div>
              <dd>{sessions.doneToday}</dd>
              <dt>done today</dt>
            </div>
          </dl>
        </div>
      </section>

      <div data-k3-cols>
        <section data-k3-card aria-label="Sessions">
          <h3>
            {"SESSIONS"}
            <span>
              {[
                sessions.waiting > 0 ? `${sessions.waiting} waiting` : "",
                sessions.running > 0 ? `${sessions.running} running` : "",
                sessions.error > 0 ? `${sessions.error} failed` : "",
              ]
                .filter(Boolean)
                .join(" · ") || "none"}
            </span>
          </h3>
          {sessions.rows.length === 0 ? (
            <p data-k3-empty>No session is running or waiting.</p>
          ) : (
            <ul>
              {sessions.rows.map((row) => (
                <li key={`${row.thread.environmentId}:${row.thread.id}`}>
                  <button
                    type="button"
                    data-k3-row="session"
                    aria-label={`Open ${row.thread.title}`}
                    onClick={() => onOpenThread(row.thread)}
                  >
                    <i data-k3-dot={row.state} />
                    <span data-k3-name>{row.thread.title}</span>
                    <span>
                      {row.note ? (
                        <K3Tag
                          tone={
                            row.state === "waiting" ? "wait" : row.state === "error" ? "bad" : "run"
                          }
                        >
                          {row.note}
                        </K3Tag>
                      ) : null}
                    </span>
                    <span data-k3-when>
                      {row.since === null
                        ? ""
                        : row.state === "error"
                          ? clockTime(row.since, now)
                          : gap(row.since, now)}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section data-k3-card aria-label="Automation">
          <h3>
            {"AUTOMATION"}
            <span>{`${schedules.schedules.length} schedules`}</span>
          </h3>
          <ul>
            {runningSchedules.map((schedule) => (
              <li key={schedule.unit}>
                <button type="button" data-k3-row="plain" onClick={() => onOpenView("schedules")}>
                  <i data-k3-dot="running" />
                  <span data-k3-name>{schedule.title}</span>
                  <span data-k3-when>
                    {schedule.started ? gap(schedule.started, now) : "running"}
                  </span>
                </button>
              </li>
            ))}
            {nextSchedules.map((schedule) => (
              <li key={schedule.unit}>
                <button type="button" data-k3-row="plain" onClick={() => onOpenView("schedules")}>
                  <i data-k3-dot={schedule.failed ? "error" : "idle"} />
                  <span data-k3-name>{schedule.title}</span>
                  <span data-k3-when>{clockTime(schedule.next ?? "", now)}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>

        <section data-k3-card aria-label="Inbox">
          <h3>
            {"INBOX"}
            <span>{inbox.unread > 0 ? `${inbox.unread} new` : "nothing new"}</span>
          </h3>
          {inbox.notifications.length === 0 ? (
            <p data-k3-empty>No notes yet.</p>
          ) : (
            <ul>
              {inbox.notifications.slice(0, INBOX_ROWS).map((note) => (
                <li key={note.id}>
                  <button type="button" data-k3-row="plain" onClick={() => onOpenView("inbox")}>
                    <i data-k3-dot={note.unread ? "waiting" : "idle"} />
                    <span data-k3-name>{note.summary}</span>
                    <span data-k3-when>{clockTime(note.time, now)}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
      {kpi ? <KlaudiaMonth kpi={kpi} /> : null}
      {data ? (
        <KlaudiaRack
          data={data}
          now={now}
          threads={threads}
          onOpenThread={onOpenThread}
          onTeardown={onTeardown}
        />
      ) : null}
    </div>
  );
}
