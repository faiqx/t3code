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
  return `${subject} ${one ? "has" : "have"} failing checks or a conflict (open pull requests check of ${asOf}):\n${lines}\n\n${already}\nRead the checks of ${it} as they stand now. If it is green again, say so in one line and stop. PR Size Walkthrough, Vercel and cancelled checks do not count.\nFor each failing check read the log: if it is flaky (red on the base branch too, or outside what the diff touches), re-run the failed jobs once. If the diff caused it, or it conflicts, fix it and push. Tell me what failed, why, and what you did.`;
}

export const handOverTitle = (kind: PullKind, pulls: readonly KlaudiaPull[]) =>
  `${pulls.map((pull) => pull.ref).join(", ")}: ${kind === "review" ? "review to address" : "failing checks"}`;
