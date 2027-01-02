/* oxlint-disable t3code/no-untranslated-copy -- K3 is English only. */
// K3: which thread a pull request belongs to, and what that thread is told when the pull
// request has a review to address, failing checks or a conflict. The half-hourly check finds
// the state; K3 hands it to the owning thread once, so the thread that has the context deals
// with it and Faiq only sees what no thread picked up.
import type { KlaudiaPull, KlaudiaWorktree } from "./klaudiaPanel";

export interface PullThread {
  readonly id: string;
  readonly title: string;
  readonly updatedAt: string;
  readonly archivedAt: string | null;
  readonly deletedAt: string | null;
  /** The pull requests this thread or one of its agents linked, by address. */
  readonly pullUrls?: readonly string[] | undefined;
  readonly agentIds?: readonly string[] | undefined;
}

/** A state is handed over when it has held for two checks: the thread's own watcher goes first. */
export const HAND_OVER_AFTER = 2;
/** Asked and unchanged for this long, it is Faiq's to look at. */
export const ASKED_STALE_MS = 2 * 3_600_000;

export type PullKind = "review" | "checks";

export const pullKind = (pull: KlaudiaPull): PullKind | null =>
  pull.group === "review"
    ? "review"
    : pull.group === "ci" || pull.group === "conflict"
      ? "checks"
      : null;

const address = (url: string) => url.trim().toLowerCase().replace(/\/+$/, "");

/** Waiting to be handed over: in a state of ours, held long enough, and not yet handed to anyone. */
export const toHandOver = (pulls: readonly KlaudiaPull[]) =>
  pulls.filter(
    (pull) =>
      pullKind(pull) !== null &&
      Boolean(pull.key) &&
      (pull.streak ?? 0) >= HAND_OVER_AFTER &&
      !pull.asked,
  );

/**
 * The thread that owns a pull request: the one that linked it, else the one working in the
 * worktree slot on the pull request's branch. Archived and deleted threads own nothing.
 */
export function pullOwner<T extends PullThread>(
  pull: KlaudiaPull,
  threads: readonly T[],
  slots: readonly KlaudiaWorktree[],
): T | null {
  const open = threads.filter((thread) => !thread.archivedAt && !thread.deletedAt);
  const newest = (list: readonly T[]) =>
    list.toSorted((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0] ?? null;
  const wanted = address(pull.url);
  const linked = newest(
    open.filter((thread) => thread.pullUrls?.some((url) => address(url) === wanted)),
  );
  if (linked) return linked;
  if (!pull.branch) return null;
  const slot = slots.find(
    (candidate) => candidate.branch === pull.branch || candidate.admin_branch === pull.branch,
  );
  const maker = slot?.thread_id;
  if (!maker) return null;
  return open.find((thread) => thread.id === maker || thread.agentIds?.includes(maker)) ?? null;
}

/** Asked and unchanged for two hours, unless a thread answered that the red is not ours. */
export const askedStale = (pull: KlaudiaPull, now: number) =>
  Boolean(pull.asked) &&
  !pull.asked?.settled &&
  now - Date.parse(pull.asked?.time ?? "") >= ASKED_STALE_MS;

/**
 * How a thread deals with failing checks, by whose they are. A red that is not ours is never
 * re-run; once the base is fixed the branch takes the base in, since a re-run keeps the old
 * merge commit and cannot see the fix.
 */
export const CHECK_STEPS = `For each failing check read the log and decide whose it is:
- No test ran (a runner that never started its containers, a Docker Hub 429, a dependency fetch that died): re-run the failed jobs once.
- The diff caused it, or it conflicts: fix it and push.
- Not ours (red on the base branch too, a test that depends on the date or clock, a test in code the diff does not touch): do not re-run it. Check whether the base has been fixed since: the same check is green on the base branch's latest run, or a later commit on the base changed the failing line. If it has, run gh pr update-branch on the pull request once; a re-run keeps the old merge commit and cannot pick up the fix, so this is the one case where the base goes in without a conflict. If it has not, change nothing and record the answer, so it is not asked again while nothing changes: curl -s -X POST http://127.0.0.1:3791/api/pulls/settle -H 'X-K3: 1' -H 'Content-Type: application/json' -d '{"ref":"<repo>#<number>","note":"<which test, whose it is>"}'`;

const failing = (pull: KlaudiaPull) =>
  pull.group === "conflict"
    ? "it conflicts with its base branch"
    : (pull.checks?.join(", ") ?? "failing checks");

/** What the owning thread is told, for all of its pull requests in one state. */
export function handOverMessage(kind: PullKind, pulls: readonly KlaudiaPull[], asOf: string) {
  const one = pulls.length === 1;
  const subject = one ? "Your pull request" : "Your pull requests";
  const it = one ? "it" : "each one";
  const lines = pulls
    .map((pull) => {
      const extra =
        kind === "checks"
          ? `: ${failing(pull)}`
          : pull.checks?.length
            ? ` (its checks are failing too: ${pull.checks.join(", ")})`
            : "";
      return `- ${pull.ref}${extra}\n  ${pull.url}`;
    })
    .join("\n");
  const already = "If you are already working on this, ignore this message.";
  if (kind === "review") {
    return `${subject} ${one ? "has" : "have"} a review to address (open pull requests check of ${asOf}):\n${lines}\n\n${already}\nRead ${it} as it stands now. If nothing is waiting on us any more, say so in one line and stop. Otherwise address it by CLAUDE.md § Addressing PR review comments: fix what is valid, push, reply to every comment, resolve every thread. Do not merge dev into it unless it conflicts. Tell me what you changed.`;
  }
  return `${subject} ${one ? "has" : "have"} failing checks or a conflict (open pull requests check of ${asOf}):\n${lines}\n\n${already}\nRead the checks of ${it} as they stand now. If it is green again, say so in one line and stop. PR Size Walkthrough, Vercel and cancelled checks do not count.\n${CHECK_STEPS}\nTell me what failed, why, and what you did.`;
}

export const handOverTitle = (kind: PullKind, pulls: readonly KlaudiaPull[]) =>
  `${pulls.map((pull) => pull.ref).join(", ")}: ${kind === "review" ? "review to address" : "failing checks"}`;
