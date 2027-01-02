/* oxlint-disable t3code/no-untranslated-copy -- K3 is English only. */
// K3: what the pull requests view says about each pull request: one sentence for its state,
// who has it, and the one thing Faiq can do about it from the row. Fixed rules over what the
// half-hourly check wrote; nothing here is generated.
import { hm, pullPrompts, RECHECK_AFTER, REVIEW_AFTER, withFeedback } from "./klaudiaHome.logic";
import type { KlaudiaPull, KlaudiaWorktree } from "./klaudiaPanel";
import { ASKED_STALE_MS, pullOwner, type PullThread } from "./klaudiaPullDispatch";
import { gap } from "./klaudiaTime";

export type PullTab = "me" | "ours" | "reviewer" | "ready" | "all";
export type PullLane = "ours" | "reviewer" | "ready" | "other";
export type PullIcon =
  | "review"
  | "checks"
  | "conflict"
  | "quiz"
  | "recheck"
  | "waiting"
  | "ready"
  | "running"
  | "draft";

export type PullAction =
  /** Starts a new thread on it. */
  | {
      readonly kind: "thread";
      readonly label: string;
      readonly title: string;
      readonly prompt: string;
    }
  /** Sends its requested reviewers the fixed nudge again. */
  | { readonly kind: "nudge"; readonly label: string; readonly urls: readonly string[] }
  /** Opens a page: nothing is sent or started. */
  | { readonly kind: "link"; readonly label: string; readonly href: string };

export interface PullLine {
  readonly pull: KlaudiaPull;
  readonly lane: PullLane;
  readonly icon: PullIcon;
  readonly tone: "bad" | "wait" | "good" | "muted";
  /** The state, said first and in colour. */
  readonly lead: string;
  /** Who has it, said after the state. Starts with its own comma or space. */
  readonly rest: string;
  readonly action: PullAction | null;
  /** Nothing moves it unless Faiq does. */
  readonly needsMe: boolean;
  /** How long it has been in this state or open, short. */
  readonly age: string;
}

// The people who review, by GitHub login. Anyone else is shown by login.
const PEOPLE: Readonly<Record<string, string>> = {
  ramaardanaa: "Rama",
  ericjchang: "Eric",
  lutfifadlan: "Lutfi",
  ahmadnizar: "Nizar",
  fadlikadn: "Fadli",
  nazhifkojaz: "Nazhif",
  pragusga25: "Taufik",
  willypraditya: "Willy",
};

const listed = (words: readonly string[]) =>
  words.length <= 1
    ? (words[0] ?? "")
    : `${words.slice(0, -1).join(", ")} and ${words[words.length - 1]}`;
const people = (logins: readonly string[]) =>
  listed(logins.map((login) => PEOPLE[login.toLowerCase()] ?? login));

const shortAge = (iso: string, now: number) => {
  const minutes = Math.max(0, Math.round((now - Date.parse(iso)) / 60_000));
  if (minutes < 60) return `${minutes}m`;
  if (minutes < 24 * 60) return `${Math.floor(minutes / 60)}h`;
  return `${Math.floor(minutes / (24 * 60))}d`;
};

const LANE_ORDER: Readonly<Record<PullLane, number>> = { ours: 0, reviewer: 1, ready: 2, other: 3 };

/**
 * One line per pull request, what needs Faiq first. `slots` is null while the worktree slots
 * are still loading: a thread that owns a pull request through its slot is not known yet, so
 * nothing is offered that would start a second thread on it.
 */
export function pullLines(
  pulls: readonly KlaudiaPull[],
  threads: readonly PullThread[],
  slots: readonly KlaudiaWorktree[] | null,
  asOfIso: string | null,
  now: number,
): PullLine[] {
  const asOf = asOfIso ? hm(Date.parse(asOfIso)) : "just now";
  const thread = (pull: KlaudiaPull, what: string, prompt: string) =>
    ({
      kind: "thread",
      label: "Follow up",
      title: `${pull.ref}: ${what}`,
      prompt: withFeedback(prompt),
    }) as const;

  const ours = (
    pull: KlaudiaPull,
    icon: PullIcon,
    lead: string,
    what: string,
    prompt: () => string,
  ): PullLine => {
    const base = {
      pull,
      lane: "ours",
      icon,
      tone: "bad",
      lead,
      age: shortAge(pull.since, now),
    } as const;
    const asked = pull.asked;
    if (asked?.settled) {
      return {
        ...base,
        rest: `, not ours: ${asked.settled.note}`,
        action: null,
        needsMe: false,
      };
    }
    if (asked) {
      const ago = gap(asked.time, now);
      return now - Date.parse(asked.time) >= ASKED_STALE_MS
        ? {
            ...base,
            rest: `, ${asked.title} was asked ${ago} ago and it has not changed`,
            action: thread(pull, what, prompt()),
            needsMe: true,
          }
        : { ...base, rest: `, ${asked.title} was asked ${ago} ago`, action: null, needsMe: false };
    }
    const owner = pullOwner(pull, threads, slots ?? []);
    if (owner) {
      return {
        ...base,
        rest: `, ${owner.title} owns it and is asked after the next check`,
        action: null,
        needsMe: false,
      };
    }
    if (slots === null) return { ...base, rest: "", action: null, needsMe: false };
    return {
      ...base,
      rest: " and no thread owns it",
      action: thread(pull, what, prompt()),
      needsMe: true,
    };
  };

  const lines = pulls.map((pull): PullLine => {
    const age = shortAge(pull.since, now);
    switch (pull.group) {
      case "review": {
        const checks = pull.checks?.length ? `, ${pull.checks.join(", ")} failing too` : "";
        return ours(pull, "review", `Review to address${checks}`, "review to address", () =>
          pullPrompts.review([pull], asOf, now),
        );
      }
      case "ci": {
        const checks = pull.checks ?? [];
        const lead =
          checks.length === 0
            ? "Checks are failing"
            : `${checks.join(", ")} ${checks.length === 1 ? "is" : "are"} failing`;
        // Red on its base branch for other people too: no thread of ours is asked to fix it.
        if (pull.shared) {
          return {
            pull,
            lane: "other",
            icon: "checks",
            tone: "wait",
            lead,
            rest: ` on other ${pull.shared} pull requests too, so it is not ours to fix here`,
            action: null,
            needsMe: false,
            age,
          };
        }
        return ours(pull, "checks", lead, "failing checks", () =>
          pullPrompts.checks([pull], asOf, now),
        );
      }
      case "conflict":
        return ours(pull, "conflict", "Conflicts with its base branch", "conflict", () =>
          pullPrompts.checks([pull], asOf, now),
        );
      case "quiz":
        // Faiq's own: Sentinel asks nobody for a review before the quiz is passed.
        return {
          pull,
          lane: "ours",
          icon: "quiz",
          tone: "wait",
          lead: "Quiz to pass",
          rest: ", Sentinel asks for a review once it is passed",
          action: pull.quiz ? { kind: "link", label: "Take the quiz", href: pull.quiz } : null,
          needsMe: true,
          age,
        };
      case "recheck": {
        const who = pull.reviewers;
        const nudged = pull.nudged ?? null;
        // Asked back by the fixed nudge once it has waited two hours, and again three hours
        // after the last one.
        // There is a button only when the check has said whom to ask: a list from before it
        // knew, or a pull request with nobody to ask, would send nothing.
        const someone =
          pull.back !== undefined && pull.back.length + (pull.requested?.length ?? 0) > 0;
        const due =
          someone &&
          now - Date.parse(pull.since) >= RECHECK_AFTER &&
          (nudged === null || now - Date.parse(nudged.time) >= REVIEW_AFTER);
        return {
          pull,
          lane: "reviewer",
          icon: "recheck",
          tone: "wait",
          lead:
            who.length === 0
              ? "Nobody has looked again"
              : `${people(who)} ${who.length === 1 ? "has" : "have"} not looked again`,
          rest: ` since it was addressed ${gap(pull.since, now)} ago${
            nudged ? `, nudged ${gap(nudged.time, now)} ago` : ""
          }`,
          action: due ? { kind: "nudge", label: "Nudge", urls: [pull.url] } : null,
          needsMe: due,
          age,
        };
      }
      case "waiting": {
        const requested = pull.requested ?? [];
        const nudged = pull.nudged ?? null;
        const again = nudged !== null && now - Date.parse(nudged.time) >= REVIEW_AFTER;
        const nobody = pull.requested !== undefined && requested.length === 0;
        const old = now - Date.parse(pull.since) >= REVIEW_AFTER;
        return {
          pull,
          lane: "reviewer",
          icon: "waiting",
          tone: "wait",
          lead: "No review yet",
          rest: nudged
            ? `, ${people(nudged.logins)} ${nudged.logins.length === 1 ? "was" : "were"} nudged ${gap(nudged.time, now)} ago`
            : nobody
              ? " and no reviewer is set"
              : requested.length > 0
                ? `, requested from ${people(requested)}`
                : "",
          action: again ? { kind: "nudge", label: "Nudge", urls: [pull.url] } : null,
          needsMe: again || (nobody && old),
          age,
        };
      }
      case "ready":
        return {
          pull,
          lane: "ready",
          icon: "ready",
          tone: "good",
          lead: "Approved and ready to merge",
          rest: "",
          action: thread(pull, "ready to merge", pullPrompts.ready([pull], asOf)),
          needsMe: true,
          age,
        };
      case "running":
        return {
          pull,
          lane: "other",
          icon: "running",
          tone: "muted",
          lead: "Checks are running",
          rest: "",
          action: null,
          needsMe: false,
          age,
        };
      default:
        return {
          pull,
          lane: "other",
          icon: "draft",
          tone: "muted",
          lead: "Draft",
          rest: "",
          action: null,
          needsMe: false,
          age,
        };
    }
  });

  return lines.toSorted(
    (a, b) =>
      Number(b.needsMe) - Number(a.needsMe) ||
      LANE_ORDER[a.lane] - LANE_ORDER[b.lane] ||
      a.pull.since.localeCompare(b.pull.since),
  );
}

export const inTab = (line: PullLine, tab: PullTab) =>
  tab === "all" ||
  (tab === "me" && line.needsMe) ||
  (tab === "ours" && line.lane === "ours") ||
  (tab === "reviewer" && line.lane === "reviewer") ||
  (tab === "ready" && line.lane === "ready");

export const PULL_TABS: readonly { readonly tab: PullTab; readonly label: string }[] = [
  { tab: "me", label: "Needs me" },
  { tab: "ours", label: "Ours to fix" },
  { tab: "reviewer", label: "With a reviewer" },
  { tab: "ready", label: "Ready" },
  { tab: "all", label: "All" },
];
