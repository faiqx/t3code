/* oxlint-disable t3code/no-untranslated-copy -- K3 is English only. */
// K3: what the kontrol dashboard says. Fixed rules over data the app already holds (its
// threads) and the panel service already serves (inbox, schedules, worktree slots); nothing
// here is generated.
import { ASKED_STALE_MS, HAND_OVER_AFTER } from "./klaudiaPullDispatch";
import { KLAUDIA_KONTROL } from "./klaudiaTeardown";
import type {
  KlaudiaNotification,
  KlaudiaPull,
  KlaudiaPullGroup,
  KlaudiaPulls,
  KlaudiaRisk,
  KlaudiaSchedule,
  KlaudiaWorktree,
  KlaudiaWorktrees,
} from "./klaudiaPanel";
import { riskName } from "./klaudiaPanel";
import type { KlaudiaView } from "./klaudiaChatStore";

/** What of a T3 thread the dashboard reads. The app's thread rows fit it as they are. */
export interface HomeThread {
  readonly environmentId: string;
  readonly id: string;
  readonly title: string;
  readonly branch: string | null;
  readonly worktreePath: string | null;
  readonly updatedAt: string;
  readonly archivedAt: string | null;
  readonly deletedAt: string | null;
  readonly hasPendingApprovals: boolean;
  readonly hasPendingUserInput: boolean;
  readonly pendingUserInputAt?: string | null | undefined;
  readonly pendingSubagentRequest?: "approval" | "user_input" | null | undefined;
  readonly hasActionableProposedPlan: boolean;
  readonly remoteWorking?: boolean | undefined;
  readonly blockedOnThreadWait?: boolean | undefined;
  readonly runningSubagentCount?: number | undefined;
  /**
   * Agents or commands it started still run and it waits for them. The app then reports the
   * thread itself as idle, so without this an orchestrator with agents out reads as stopped.
   */
  readonly holdsBackgroundWork?: boolean | undefined;
  /** How many of those are agents. */
  readonly backgroundAgents?: number | undefined;
  readonly latestRun: {
    readonly status: string;
    readonly requestedAt: string | null;
    readonly startedAt: string | null;
    readonly completedAt: string | null;
  } | null;
  readonly runtime: {
    readonly status: string;
    readonly activityStartedAt?: string | null | undefined;
    readonly lastErrorClass?: string | null | undefined;
    readonly usageLimitResetAt?: string | null | undefined;
  } | null;
}

export type SessionState = "waiting" | "running" | "error";

export interface HomeSession<T extends HomeThread = HomeThread> {
  readonly thread: T;
  readonly state: SessionState;
  /** What it waits for, what it runs with, or why it stopped. */
  readonly note: string | null;
  /** Since when it has been in this state, if known. */
  readonly since: string | null;
}

export interface HomeSessions<T extends HomeThread = HomeThread> {
  readonly rows: readonly HomeSession<T>[];
  readonly running: number;
  readonly waiting: number;
  readonly error: number;
  readonly doneToday: number;
}

const OPEN_RUN = new Set(["preparing", "queued", "starting", "running", "waiting"]);
const DAY = 86_400_000;
const sameDay = (iso: string, now: number) =>
  new Date(iso).toDateString() === new Date(now).toDateString();
const time = (iso: string | null | undefined) => (iso ? Date.parse(iso) : Number.NaN);

function slotOf(thread: HomeThread, slots: readonly KlaudiaWorktree[]): number | null {
  for (const slot of slots) {
    if (thread.worktreePath?.includes(`/worktrees/${slot.slug}`)) return slot.slot;
    if (slot.branch !== null && thread.branch === slot.branch) return slot.slot;
  }
  return null;
}

/** Whether a thread is at work right now, its background agents included. */
export const isThreadWorking = (thread: HomeThread) =>
  thread.remoteWorking === true ||
  thread.holdsBackgroundWork === true ||
  OPEN_RUN.has(thread.runtime?.status ?? "idle");

/**
 * The sessions worth a row: those waiting for an answer first, then those at work (longest
 * first), then those whose last run failed in the past day. Finished ones are only counted.
 */
export function homeSessions<T extends HomeThread>(
  threads: readonly T[],
  slots: readonly KlaudiaWorktree[],
  now: number,
): HomeSessions<T> {
  const rows: HomeSession<T>[] = [];
  let doneToday = 0;
  for (const thread of threads) {
    if (thread.archivedAt || thread.deletedAt) continue;
    const run = thread.latestRun;
    const working = isThreadWorking(thread);
    const approval = thread.hasPendingApprovals || thread.pendingSubagentRequest === "approval";
    const question = thread.hasPendingUserInput || thread.pendingSubagentRequest === "user_input";
    if (approval || question || (thread.hasActionableProposedPlan && !working)) {
      rows.push({
        thread,
        state: "waiting",
        note: approval ? "needs an approval" : question ? "asks a question" : "plan to review",
        since: thread.pendingUserInputAt ?? run?.startedAt ?? null,
      });
    } else if (working) {
      const agents = Math.max(thread.runningSubagentCount ?? 0, thread.backgroundAgents ?? 0);
      const slot = slotOf(thread, slots);
      const notes = [
        agents > 0 ? `${agents} ${agents === 1 ? "agent" : "agents"}` : null,
        slot === null ? null : `slot ${slot}`,
      ].filter(Boolean);
      rows.push({
        thread,
        state: "running",
        note: notes.length > 0 ? notes.join(" · ") : null,
        since: thread.runtime?.activityStartedAt ?? run?.startedAt ?? run?.requestedAt ?? null,
      });
    } else if (run?.status === "failed" && now - time(run.completedAt) < DAY) {
      rows.push({
        thread,
        state: "error",
        note:
          thread.runtime?.usageLimitResetAt || thread.runtime?.lastErrorClass === "usage_limit"
            ? "usage limit"
            : "stopped on an error",
        since: run.completedAt,
      });
    } else if (run?.status === "completed" && run.completedAt && sameDay(run.completedAt, now)) {
      doneToday += 1;
    }
  }
  const order: Record<SessionState, number> = { waiting: 0, running: 1, error: 2 };
  rows.sort(
    (a, b) =>
      order[a.state] - order[b.state] ||
      (a.state === "error" ? time(b.since) - time(a.since) : time(a.since) - time(b.since)) ||
      a.thread.title.localeCompare(b.thread.title),
  );
  const count = (state: SessionState) => rows.filter((row) => row.state === state).length;
  return {
    rows,
    running: count("running"),
    waiting: count("waiting"),
    error: count("error"),
    doneToday,
  };
}

export interface HomeNeed {
  readonly key: string;
  /** The short mark in the tile: a count, time left, or an icon by name (alarm, siren, disk). */
  readonly mark: string;
  readonly hot: boolean;
  readonly title: string;
  readonly detail: string;
  /** Where the row leads: a thread, or one of the overlay's views. */
  readonly target:
    | { readonly kind: "thread"; readonly environmentId: string; readonly id: string }
    | { readonly kind: "view"; readonly view: KlaudiaView };
  /**
   * What to ask a new thread so it deals with this. Absent where the thing is an answer only
   * Faiq can give, which the row already leads to.
   */
  readonly address?: string;
  /**
   * The pull requests whose requested reviewers can be sent another nudge, by address. The
   * check nudges each one once on its own; after that it is Faiq's click.
   */
  readonly nudge?: readonly string[];
}

const INBOX = "the K3 inbox (GET http://127.0.0.1:3791/api/notifications)";

// Every request ends with this, so what gets in a thread's way reaches the one thread that
// may change Klaudia's tools and rules. Only real obstacles, or it would report on every run.
const FEEDBACK = `When you are done: if a Klaudia tool, skill or rule got in your way during this run (it failed, was missing a step, was out of date, or contradicted another rule), send one message to the Klaudia-Kontrol thread (t3_thread_send to ${KLAUDIA_KONTROL}) with what you ran, what happened and what you expected. Do not fix it yourself. If nothing got in your way, send nothing.`;
// The failed-schedule request already writes to Klaudia-Kontrol, so there it is the same message.
const FEEDBACK_SAME =
  "If a Klaudia tool, skill or rule got in your way during this run (it failed, was missing a step, was out of date, or contradicted another rule), add it to that same message with what you ran, what happened and what you expected.";
/** A pull request waits this long for a re-check before the dashboard asks about it. */
export const RECHECK_AFTER = 2 * 60 * 60_000;
/** How long a pull request waits for a first review, and after a nudge, before it is Faiq's. */
export const REVIEW_AFTER = 3 * 3_600_000;

const names = (titles: readonly string[]) =>
  titles.length <= 2
    ? titles.join(" · ")
    : `${titles.slice(0, 2).join(" · ")} and ${titles.length - 2} more`;
const flat = (notification: KlaudiaNotification) =>
  notification.lines.map((line) => line.parts.map((part) => part.text).join("")).join("\n");
export const hm = (at: number) =>
  new Intl.DateTimeFormat(undefined, {
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(at);

/** A bug clock warning of the past day that no later pick has answered, with its deadline. */
function bugDeadline(notifications: readonly KlaudiaNotification[], now: number) {
  // Newest first, so a pick met before the warning is a later one.
  for (const notification of notifications) {
    if (notification.source !== "bug-clock") continue;
    const sent = time(notification.time);
    if (now - sent > DAY) return null;
    if (/^picked into/i.test(notification.summary)) return null;
    const due = /No pick PR open yet.*?\(due (\d{2}):(\d{2})\)/.exec(notification.summary);
    if (!due) continue;
    const at = new Date(sent);
    at.setHours(Number(due[1]), Number(due[2]), 0, 0);
    if (at.getTime() < sent) at.setDate(at.getDate() + 1);
    return at.getTime();
  }
  return null;
}

const askedStale = (pull: KlaudiaPull, now: number) =>
  Boolean(pull.asked) && now - time(pull.asked?.time) >= ASKED_STALE_MS;
const unowned = (list: readonly KlaudiaPull[], now: number) =>
  list.some((pull) => askedStale(pull, now))
    ? "and no thread has dealt with them"
    : "and no thread is linked to them";
const line = (pull: KlaudiaPull, now: number, extra = "") =>
  `- ${pull.ref}${pull.branch ? ` (branch ${pull.branch})` : ""}${extra} ${pull.url}${
    pull.asked
      ? `\n  The thread "${pull.asked.title}" (id ${pull.asked.thread}) was asked at ${hm(time(pull.asked.time))} and the pull request has not changed since.`
      : ""
  }`;
const failing = (pull: KlaudiaPull) =>
  pull.group === "conflict"
    ? "conflicts with its base"
    : (pull.checks?.join(", ") ?? "failing checks");

/**
 * What a new thread is told about pull requests in one state. The dashboard's alerts send them
 * for all of a state's pull requests, the pull requests view for the one in its row.
 */
/**
 * What a new thread is asked about one thing that could cost an agreement point; null where
 * no thread can help: an open quiz is Faiq's to take, a review by a person is a colleague's.
 */
export function riskAsk(risk: KlaudiaRisk): string | null {
  switch (risk.case) {
    case "points":
      return `${risk.url}\nThis ticket is at work with no Sprint Points, which costs me on the "Tasks pointed" agreement once it is finished. Set its points from its Archon design's effort, or from its scope when there is no design, and say which you used. For a parent, use the sum of its subtasks, and point any subtask of mine that has none. If our work did not do this ticket, set nothing and tell me whose it is. Read the points back and tell me what you set.`;
    case "unnamed":
      return `${risk.url}\nThis ticket carries 13 or more Sprint Points and no pull request names it. Find the pull requests that delivered it (the ticket's comments, its branch name, the threads that worked on it). Where one of mine is still open, add [CU-<id>] to its title and read it back. Tell me which pull requests belong to it, or that none exists yet.`;
    case "assignees":
      return `${risk.url}\nThis ticket has ${risk.people ?? "several"} assignees, so its Sprint Points are split evenly between them. Find out who built it: the authors of the pull requests that name it, and the assignees of its subtasks. Change nothing. Tell me per assignee what they delivered, and whether the split is fair or someone should be taken off, so I can raise it with them.`;
    case "ticket":
      return `${risk.url}\nThis pull request names no ticket, which costs me on the "Ticket in the PR" agreement when it merges. Find its ticket from the branch, the body, the commits and the thread that opened it. If it is clear, add [CU-<id>] to the title and read it back. If there is none, tell me; file nothing.`;
    case "explainer":
      return `${risk.url}\nThis pull request has no Sentinel explainer, which costs me on the "Quiz before merge" agreement if it merges without one. Look for the thread that opened it (t3_thread_search for the number and the branch). If you find one, send it this with t3_thread_send and ask it to run /klaudia-ship. If no thread owns it, run /klaudia-ship yourself. Tell me the explainer link and whether it has a quiz.`;
    case "stacked":
      return `${risk.url}\nThis pull request is based on the branch ${risk.base ?? "of another pull request"}, so it does not count as output. If the pull request below it has merged, retarget this one to dev and check it has no conflict. If it has not merged, change nothing and tell me which pull request it waits for.`;
    default:
      return null;
  }
}

/** The same for several at once, one request per item; null when a thread can help with none. */
// The list is a reading a few minutes old, and another thread may have settled an item since.
const RISK_FRESH =
  "First read the ticket or pull request as it stands now (assignees, Sprint Points, status); if it no longer applies to me, change nothing and say so in one line.";

export function riskPrompt(risks: readonly KlaudiaRisk[]): string | null {
  const asks = risks.map(riskAsk).filter((ask) => ask !== null);
  if (asks.length === 0) return null;
  if (asks.length === 1) return `${asks[0]}\n\n${RISK_FRESH}`;
  return `These items could cost me a KPI agreement point. ${RISK_FRESH} Deal with each remaining one as its own task and end with one line per item: what you did, or what is needed from me.\n\n${asks.map((ask, index) => `${index + 1}. ${ask}`).join("\n\n")}`;
}

export const pullPrompts = {
  ready: (list: readonly KlaudiaPull[], asOf: string) =>
    `The open pull requests check of ${asOf} lists these as approved and ready to merge: ${list.map((pull) => pull.ref).join(", ")}. Check each one as it stands now against klaudia-atlas § Merging (approval still valid, checks green, quiz passed where there is one, nothing it waits for) and merge every one that section allows. Nudge nobody: if one can no longer be merged, tell me what blocks it. Tell me what you merged and what blocks the rest.`,
  review: (list: readonly KlaudiaPull[], asOf: string, now: number) =>
    `The open pull requests check of ${asOf} lists these with a review to address, ${unowned(list, now)}:\n${list.map((pull) => line(pull, now)).join("\n")}\n\nRead each one as it stands now and leave out any that no longer has a review waiting on us.\n\nFirst look for the thread that opened it (t3_thread_search for the number and the branch). If you find one, address nothing yourself: send it the pull request and the open comments with t3_thread_send and ask it to address them.\nIf no thread owns it, address it yourself by CLAUDE.md § Addressing PR review comments: fix what is valid, push, reply to every comment, resolve every thread. Work in its worktree if it still exists, otherwise wt new on the branch. Do not merge dev into it unless it conflicts.\n\nTell me per pull request whom you nudged or what you changed.`,
  checks: (list: readonly KlaudiaPull[], asOf: string, now: number) =>
    `The open pull requests check of ${asOf} lists these with failing checks or a conflict, ${unowned(list, now)}:\n${list.map((pull) => line(pull, now, `: ${failing(pull)}`)).join("\n")}\n\nRead each one's checks as they stand now and leave out any that is green again. PR Size Walkthrough, Vercel and cancelled checks do not count.\n\nFor each failing check read the log. If it is flaky (red on the base branch too, or outside what the diff touches), re-run the failed jobs once and say so.\nIf the diff caused it, or it conflicts: first look for the thread that opened it (t3_thread_search for the number and the branch) and, if you find one, send it the failing check and the line that fails with t3_thread_send and ask it to fix it. If no thread owns it, fix it yourself in its worktree (wt new on the branch if it is gone) and push.\n\nTell me per pull request what failed, why, and whom you nudged or what you did.`,
};

/** Every request to a new thread ends with where to report what got in its way. */
export const withFeedback = (prompt: string) => `${prompt}\n\n${FEEDBACK}`;

export function homeNeeds(input: {
  readonly sessions: HomeSessions;
  readonly notifications: readonly KlaudiaNotification[];
  readonly schedules: readonly KlaudiaSchedule[];
  readonly worktrees: KlaudiaWorktrees | null;
  /** Faiq's open pull requests as the half-hourly check last wrote them. */
  readonly pulls?: KlaudiaPulls | null | undefined;
  /** The thread working in a slot, by slot number, so a request about the slot can name it. */
  readonly slotThreads?: ReadonlyMap<number, { readonly title: string; readonly id: string }>;
  readonly now: number;
}): HomeNeed[] {
  const { sessions, notifications, schedules, worktrees, pulls, now } = input;
  const needs: HomeNeed[] = [];
  const thread = (session: HomeSession) =>
    ({
      kind: "thread",
      environmentId: session.thread.environmentId,
      id: session.thread.id,
    }) as const;

  const waiting = sessions.rows.filter((row) => row.state === "waiting");
  if (waiting[0]) {
    needs.push({
      key: "waiting",
      mark: String(waiting.length),
      hot: true,
      title:
        waiting.length === 1
          ? "A session is waiting for your answer"
          : "Sessions are waiting for your answer",
      detail: names(waiting.map((row) => `${row.thread.title} ${row.note}`)),
      target: thread(waiting[0]),
    });
  }

  const failed = sessions.rows.filter((row) => row.state === "error");
  if (failed[0]) {
    needs.push({
      key: "failed",
      mark: String(failed.length),
      hot: true,
      title: failed.length === 1 ? "A session stopped" : "Sessions stopped",
      detail: names(failed.map((row) => `${row.thread.title}: ${row.note}`)),
      target: thread(failed[0]),
    });
  }

  const due = bugDeadline(notifications, now);
  if (due !== null) {
    const minutes = Math.round((due - now) / 60_000);
    needs.push({
      key: "bug",
      mark: minutes <= 0 ? "alarm" : minutes < 60 ? `${minutes}m` : `${Math.floor(minutes / 60)}h`,
      hot: true,
      title: minutes <= 0 ? `Bug deadline passed at ${hm(due)}` : `Bug deadline at ${hm(due)}`,
      detail: "No pick pull request open yet",
      target: { kind: "view", view: "inbox" },
      address: `The bug clock says the deadline for a cherry-pick ${minutes <= 0 ? "passed" : "is"} at ${hm(due)} and no pick pull request is open yet. Read the newest bug clock notes in ${INBOX}, find the tickets that are due, and open the picks with /klaudia-cherry-pick, one pull request per affected repository. Tell me what you picked and what you could not, with the reason.`,
    });
  }

  const onCall = notifications.find(
    (notification) =>
      notification.source === "on-call" &&
      sameDay(notification.time, now) &&
      /on call today/i.test(notification.summary),
  );
  if (onCall) {
    needs.push({
      key: "on-call",
      mark: "siren",
      hot: true,
      title: "You are on call today",
      detail: /no on-call summary is posted yet/i.test(flat(onCall))
        ? "No summary posted yet"
        : "The morning sweep is in the inbox",
      target: { kind: "view", view: "inbox" },
      address: `I am on call today. Read today's on-call notes in ${INBOX}, then run /klaudia-on-call. If the summary needs nothing from me (no decision, no open question, nothing I have to confirm), post it without showing me a draft and read it back. If it does need something from me, show me the draft and say what you need.`,
    });
  }

  if (pulls?.time) {
    const asOf = hm(time(pulls.time));
    const of = (group: KlaudiaPullGroup) => pulls.pulls.filter((pull) => pull.group === group);
    const refs = (list: readonly KlaudiaPull[]) =>
      `${list[0]?.ref}${list.length > 1 ? ` and ${list.length - 1} more` : ""} · as of ${asOf}`;
    const target = { kind: "view", view: "pulls" } as const;
    const one = (list: readonly KlaudiaPull[], single: string, several: string) =>
      list.length === 1 ? single : several;

    const ready = of("ready");
    if (ready.length > 0) {
      needs.push({
        key: "pulls",
        mark: String(ready.length),
        hot: false,
        title: "Approved and ready to merge",
        detail: refs(ready),
        target,
        address: pullPrompts.ready(ready, asOf),
      });
    }

    // A review or failing checks go to the thread that owns the pull request, on their own.
    // What is left for Faiq is what no thread took, and what a thread was asked about more
    // than two hours ago without the pull request changing.
    const stale = (pull: KlaudiaPull) =>
      Boolean(pull.asked) && now - time(pull.asked?.time) >= ASKED_STALE_MS;
    const left = (list: readonly KlaudiaPull[]) =>
      list.filter(
        (pull) =>
          (pull.streak ?? HAND_OVER_AFTER) >= HAND_OVER_AFTER && (!pull.asked || stale(pull)),
      );
    const whose = (list: readonly KlaudiaPull[]) => {
      const asked = list.filter(stale).length;
      const none = list.length - asked;
      return [
        none > 0 ? `${none} with no thread` : "",
        asked > 0 ? `${asked} asked, no change` : "",
      ]
        .filter(Boolean)
        .join(", ");
    };
    const review = left(of("review"));
    if (review.length > 0) {
      needs.push({
        key: "review",
        mark: String(review.length),
        hot: false,
        title: one(review, "Review to address", "Reviews to address"),
        detail: `${review[0]?.ref}${review.length > 1 ? ` and ${review.length - 1} more` : ""} · ${whose(review)}`,
        target,
        address: pullPrompts.review(review, asOf, now),
      });
    }

    const ci = left([...of("ci"), ...of("conflict")]);
    if (ci.length > 0) {
      needs.push({
        key: "ci",
        mark: String(ci.length),
        hot: false,
        title: "Failing CI to address",
        detail: `${ci[0]?.ref}${ci.length > 1 ? ` and ${ci.length - 1} more` : ""} · ${whose(ci)}`,
        target,
        address: pullPrompts.checks(ci, asOf, now),
      });
    }

    // Never reviewed: the check nudges the requested reviewers once, three hours after the
    // pull request was opened. Left for Faiq is what was nudged three hours ago and is still
    // unreviewed, and what has nobody to nudge.
    const old = (pull: KlaudiaPull) => now - time(pull.since) >= REVIEW_AFTER;
    const nudged = of("waiting").filter(
      (pull) => pull.nudged && now - time(pull.nudged.time) >= REVIEW_AFTER,
    );
    const nobody = of("waiting").filter(
      (pull) => old(pull) && pull.requested !== undefined && pull.requested.length === 0,
    );
    const unreviewed = [...nudged, ...nobody];
    if (unreviewed.length > 0) {
      needs.push({
        key: "unreviewed",
        mark: String(unreviewed.length),
        hot: false,
        title: "Waiting for review",
        detail: `${unreviewed[0]?.ref}${unreviewed.length > 1 ? ` and ${unreviewed.length - 1} more` : ""} · ${[
          nudged.length > 0 ? `${nudged.length} nudged` : "",
          nobody.length > 0 ? `${nobody.length} without a reviewer` : "",
        ]
          .filter(Boolean)
          .join(", ")}`,
        target,
        ...(nudged.length > 0 ? { nudge: nudged.map((pull) => pull.url) } : {}),
      });
    }

    // Reviewed, addressed, and nobody has come back: the one state nothing else chases.
    // The reviewers are asked back by the fixed nudge, and again once that is three hours old.
    const unchecked = of("recheck").filter(
      (pull) =>
        // Only where the check has said whom to ask, or the nudge would send nothing.
        pull.back !== undefined &&
        pull.back.length + (pull.requested?.length ?? 0) > 0 &&
        now - time(pull.since) >= RECHECK_AFTER &&
        (!pull.nudged || now - time(pull.nudged.time) >= REVIEW_AFTER),
    );
    if (unchecked.length > 0) {
      needs.push({
        key: "recheck",
        mark: String(unchecked.length),
        hot: false,
        title: "Waiting for a re-check",
        detail: refs(unchecked),
        target,
        nudge: unchecked.map((pull) => pull.url),
      });
    }

    const risks = pulls.risks ?? [];
    const first = risks[0];
    if (first) {
      needs.push({
        key: "risk",
        mark: String(risks.length),
        hot: false,
        title: "Agreement points at risk",
        detail: `${first.rule}: ${riskName(first)}${risks.length > 1 ? ` and ${risks.length - 1} more` : ""}`,
        target,
        ...(riskPrompt(risks) ? { address: riskPrompt(risks) ?? "" } : {}),
      });
    }
  }

  const broken = schedules.filter((schedule) => schedule.failed && schedule.state !== "running");
  if (broken[0]) {
    needs.push({
      key: "schedules",
      mark: String(broken.length),
      hot: true,
      title: broken.length === 1 ? "A schedule failed" : "Schedules failed",
      detail: names(broken.map((schedule) => schedule.title)),
      target: { kind: "view", view: "schedules" },
      address: `${broken.length === 1 ? "This Klaudia schedule failed" : "These Klaudia schedules failed"} on the last run: ${broken.map((schedule) => `${schedule.title} (${schedule.unit})`).join(", ")}. Read the log of each (journalctl --user -u <unit> -n 200) and find the root cause. Do not change the klaudia repository yourself: send what broke, the evidence and the fix you propose to the Klaudia-Kontrol thread (t3_thread_send to ${KLAUDIA_KONTROL}), and tell me what you sent.`,
    });
  }

  if (worktrees) {
    const degraded = worktrees.slots.filter(
      (slot) => !slot.exists || slot.containers_up < slot.containers_want,
    );
    const slotLine = (slot: KlaudiaWorktree) => {
      const owner = input.slotThreads?.get(slot.slot);
      const state = slot.exists
        ? `stack ${slot.containers_up} of ${slot.containers_want} up`
        : "folder missing";
      return `- slot ${slot.slot} ${slot.slug} (${state}): ${owner ? `the thread "${owner.title}" (id ${owner.id}) works in it` : "no thread is linked to it"}`;
    };
    if (degraded[0]) {
      needs.push({
        key: "worktrees",
        mark: String(degraded.length),
        hot: false,
        title: degraded.length === 1 ? "A worktree is degraded" : "Worktrees are degraded",
        detail: names(degraded.map((slot) => `slot ${slot.slot} ${slot.slug}`)),
        target: { kind: "view", view: "home" },
        address: `${degraded.length === 1 ? "This worktree slot is degraded" : "These worktree slots are degraded"}:\n${degraded.map(slotLine).join("\n")}\n\nCheck why (wt ls, and the state and logs of the slot's containers). Where a thread works in the slot, do not repair anything yourself: send that thread what you found with t3_thread_send and ask it to bring its stack back up. Where no thread is linked, bring the stack back up yourself; if the slot is beyond repair or no longer needed, tell me and wait. Tear nothing down without my go. Tell me the cause, and what you did or whom you nudged.`,
      });
    }
    if (worktrees.disk_free_gb !== null && worktrees.disk_free_gb < worktrees.min_free_gb) {
      needs.push({
        key: "disk",
        mark: "disk",
        hot: true,
        title: `Only ${worktrees.disk_free_gb} GB of disk is free`,
        detail: `A new worktree needs ${worktrees.min_free_gb} GB`,
        target: { kind: "view", view: "home" },
        address: `Only ${worktrees.disk_free_gb} GB of disk is free and a new worktree needs ${worktrees.min_free_gb} GB. Find what can be freed (a dry run of wt gc, worktrees whose pull requests are merged, leftover folders under ~/clinicos-claude) and list it with sizes. Delete nothing without my go, and never touch ~/clinicos-claude/quizzes.`,
      });
    }
  }
  return needs.map((need) =>
    need.address
      ? {
          ...need,
          address: `${need.address}\n\n${need.key === "schedules" ? FEEDBACK_SAME : FEEDBACK}`,
        }
      : need,
  );
}

export type HomeMood = "quiet" | "working" | "waiting" | "trouble" | "night";

/** Which of Klaudia's faces fits: the worst thing going on decides. */
export function homeMood(input: {
  readonly needs: readonly HomeNeed[];
  readonly sessions: HomeSessions;
  readonly scheduleRunning: boolean;
  readonly now: number;
}): HomeMood {
  const { needs, sessions } = input;
  const has = (...keys: string[]) => needs.some((need) => keys.includes(need.key));
  if (has("failed", "schedules", "bug", "disk")) return "trouble";
  if (needs.length > 0) return "waiting";
  if (sessions.running > 0) return "working";
  const hour = new Date(input.now).getHours();
  if (hour >= 23 || hour < 5) return "night";
  return input.scheduleRunning ? "working" : "quiet";
}

export function homeWords(needs: number, running: number, now: number) {
  const hour = new Date(now).getHours();
  const greeting = hour < 5 ? "Late" : hour < 12 ? "Morning" : hour < 18 ? "Afternoon" : "Evening";
  return {
    greeting: `${greeting}, Faiq.`,
    headline:
      needs === 0 ? "All quiet." : `${needs} ${needs === 1 ? "thing needs" : "things need"} you.`,
    lead:
      needs > 0
        ? running > 0
          ? "Everything else is moving on its own."
          : "Nothing else is running."
        : running > 0
          ? `${running} ${running === 1 ? "session is" : "sessions are"} at work; none of them needs you.`
          : "Nothing is running and nothing needs you.",
  };
}
