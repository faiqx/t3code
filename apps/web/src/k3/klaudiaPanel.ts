// K3: client of the Klaudia panel service (klaudia repository, home/.claude/k3/klaudia-panel.py).
// The service listens on this machine only and answers this interface's origin only.
const PANEL_URL = import.meta.env.VITE_K3_PANEL_URL?.trim() || "http://127.0.0.1:3791";

export type KlaudiaScheduleState = "running" | "waiting" | "paused";
export type KlaudiaScheduleAction = "run" | "pause" | "resume";

export interface KlaudiaSchedule {
  readonly unit: string;
  readonly title: string;
  readonly state: KlaudiaScheduleState;
  readonly next: string | null;
  readonly started: string | null;
  readonly finished: string | null;
  readonly failed: boolean;
  readonly result: string | null;
  readonly lastLine: string | null;
}

export interface KlaudiaScheduleLog {
  readonly file: string | null;
  readonly lines: readonly string[];
}

/** The service is running and answered, but with an error: starting it would change nothing. */
export const panelAnswered = (error: unknown) =>
  error instanceof Error && (error as { answered?: boolean }).answered === true;

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${PANEL_URL}${path}`, init);
  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as { error?: string } | null;
    throw Object.assign(
      new Error(body?.error ?? `The Klaudia service answered ${response.status}.`),
      { answered: true },
    );
  }
  return (await response.json()) as T;
}

export const fetchKlaudiaSchedules = (signal?: AbortSignal) =>
  request<{ now: string; schedules: KlaudiaSchedule[] }>(
    "/api/schedules",
    signal ? { signal } : {},
  );

export const fetchKlaudiaScheduleLog = (unit: string, signal?: AbortSignal) =>
  request<KlaudiaScheduleLog>(
    `/api/schedules/${encodeURIComponent(unit)}/log?lines=300`,
    signal ? { signal } : {},
  );

export const sendKlaudiaScheduleAction = (unit: string, action: KlaudiaScheduleAction) =>
  request<{ ok: true }>(`/api/schedules/${encodeURIComponent(unit)}/${action}`, {
    method: "POST",
    headers: { "X-K3": "1" },
  });

export interface KlaudiaNotificationPart {
  readonly kind: "text" | "link" | "code" | "bold";
  readonly text: string;
  readonly href?: string;
}

export interface KlaudiaNotificationLine {
  readonly bullet: boolean;
  readonly indent: boolean;
  readonly parts: readonly KlaudiaNotificationPart[];
}

export type KlaudiaReportTone = "good" | "bad" | "wait" | "muted";

export interface KlaudiaReportRow {
  readonly title: string;
  /** What the row is about: a pull request ("clinic-os#11857") or a ticket id. */
  readonly ref?: string;
  readonly url?: string;
  readonly sub?: string;
  readonly pill?: string;
  readonly tone?: KlaudiaReportTone;
  readonly meta?: string;
  readonly actionLabel?: string;
  readonly actionUrl?: string;
}

/** A schedule's result as data, which the inbox draws as a page of rows instead of text. */
export interface KlaudiaReport {
  readonly title: string;
  readonly note?: string;
  readonly stats?: readonly {
    readonly label: string;
    readonly value: string;
    readonly tone?: KlaudiaReportTone;
  }[];
  readonly groups: readonly {
    readonly label?: string;
    readonly tone?: KlaudiaReportTone;
    readonly rows: readonly KlaudiaReportRow[];
  }[];
}

/** One thing the automation told Faiq: a review run, a bug clock step, an on-call reminder. */
export interface KlaudiaNotification {
  readonly id: string;
  readonly time: string;
  readonly source: string;
  readonly sourceLabel: string;
  /** One short line for the list; the whole message is in `lines`. */
  readonly summary: string;
  readonly lines: readonly KlaudiaNotificationLine[];
  /** Set by schedules that send their result as data; older entries have text only. */
  readonly report?: KlaudiaReport | null;
  readonly unread: boolean;
}

export const fetchKlaudiaNotifications = () =>
  request<{ notifications: KlaudiaNotification[]; unread: number; error: string | null }>(
    "/api/notifications",
  );

/** Marks one entry read or unread; "read-all" reads every entry up to and including it. */
export const markKlaudiaNotification = (id: string, as: "read" | "unread" | "read-all") =>
  request<{ ok: true }>(`/api/notifications/${as}/${encodeURIComponent(id)}`, {
    method: "POST",
    headers: { "X-K3": "1" },
  });

/** One action on many entries at once. The ids travel as plain text, so no preflight is needed. */
export const bulkKlaudiaNotifications = (
  ids: readonly string[],
  action: "read" | "unread" | "delete",
) =>
  request<{ ok: true }>(`/api/notifications/bulk/${action}`, {
    method: "POST",
    headers: { "X-K3": "1" },
    body: JSON.stringify(ids),
  });

export const deleteKlaudiaNotification = (id: string) =>
  request<{ ok: true }>(`/api/notifications/delete/${encodeURIComponent(id)}`, {
    method: "POST",
    headers: { "X-K3": "1" },
  });

/** One taken worktree slot, as `wt` and the slots collector describe it. */
export interface KlaudiaWorktree {
  readonly slug: string;
  readonly slot: number;
  readonly created: string;
  readonly exists: boolean;
  readonly branch: string | null;
  readonly admin_branch?: string | null;
  readonly ticket: string | null;
  readonly containers_up: number;
  readonly containers_want: number;
  readonly be_port: number;
  readonly fe_port: number;
  readonly be_up: boolean;
  readonly fe_up: boolean;
  /** The stack's services by name: the ones running, and the ones the slot should have. */
  readonly services_up?: readonly string[];
  readonly services_want?: readonly string[];
  /** The T3 thread whose shell ran `wt new`, which may be an agent of the thread that owns the work. */
  readonly thread_id?: string | null;
  /** The schedule that made it, when no thread did. */
  readonly started_by?: string | null;
}

export interface KlaudiaWorktrees {
  readonly total: number;
  readonly used: number;
  readonly slots: readonly KlaudiaWorktree[];
  readonly memory: {
    readonly total: number;
    readonly available: number;
    readonly swap_total: number;
    readonly swap_free: number;
  } | null;
  readonly disk_free_gb: number | null;
  /** Below this much free disk `wt new` refuses. */
  readonly min_free_gb: number;
}

export type KlaudiaPullGroup =
  | "ready"
  | "review"
  | "ci"
  | "conflict"
  | "quiz"
  | "recheck"
  | "running"
  | "waiting"
  | "draft";

export interface KlaudiaPull {
  readonly group: KlaudiaPullGroup;
  /** "clinic-os#11857". */
  readonly ref: string;
  readonly url: string;
  readonly title: string;
  /** Since when it waits for a re-check; when it was opened for every other group. */
  readonly since: string;
  /** The people who have reviewed it, by GitHub login. */
  readonly reviewers: readonly string[];
  /** Where its Sentinel quiz is taken, while Faiq has not passed it. */
  readonly quiz?: string | null;
  /** The pull request's own branch. */
  readonly branch?: string;
  /** The names of its failing checks. */
  readonly checks?: readonly string[];
  /** The base branch its failing checks also fail on for other people's pull requests. */
  readonly shared?: string | null;
  /** Names the state K3 hands to the owning thread, once: null where there is none to hand. */
  readonly key?: string | null;
  /** For how many checks in a row it has been in that state. */
  readonly streak?: number;
  /** Who was asked to review it and has not yet, by GitHub login. */
  readonly requested?: readonly string[];
  /**
   * While it waits for a re-check: whom to go back to, and whether for another look or for
   * their approval again after a later push. Missing in a list written before the check knew.
   */
  readonly back?: readonly { readonly login: string; readonly how: "look" | "again" }[];
  /** When its requested reviewers were last nudged by Slack DM, and how often so far. */
  readonly nudged?: {
    readonly time: string;
    readonly logins: readonly string[];
    readonly count: number;
  } | null;
  /** The thread that state was handed to, and when. */
  readonly asked?: {
    readonly thread: string;
    readonly title: string;
    readonly time: string;
    /** A thread found the failing checks are not ours; holds while they and the commit stay. */
    readonly settled?: { readonly note: string; readonly time: string } | null;
  } | null;
}

/** Faiq's open pull requests as the half-hourly check last wrote them. */
export interface KlaudiaPulls {
  readonly time: string | null;
  readonly report: KlaudiaReport | null;
  readonly pulls: readonly KlaudiaPull[];
  /** Pull requests and tickets that could cost an agreement point, with the reason. */
  readonly risks?: readonly KlaudiaRisk[];
}

/** One thing that could cost an agreement point: which agreement, and why. */
export interface KlaudiaRisk {
  readonly kind: "pull" | "ticket";
  /** A pull request's short name, or a ticket's title. */
  readonly ref: string;
  readonly url: string;
  readonly rule: string;
  /** Which of the cases it is; what a thread is asked depends on it. */
  readonly case?:
    | "points"
    | "unnamed"
    | "assignees"
    | "ticket"
    | "explainer"
    | "quiz"
    | "person"
    | "stacked";
  readonly text: string;
  /** How many assignees share the ticket. */
  readonly people?: number;
  /** The branch a stacked pull request is based on. */
  readonly base?: string;
  /** Where the quiz is taken. */
  readonly link?: string | null;
  /** Points of the rules score one more miss on this agreement takes; null when not counted. */
  readonly cost?: number | null;
  /** Sprint Points of output that go to the other assignees; null when it has none yet. */
  readonly points?: number | null;
}

/** What a risk is called in one word or two: the pull request's name, or the ticket's id. */
export const riskName = (risk: KlaudiaRisk) =>
  risk.kind === "pull" ? risk.ref : (risk.url.split("/").pop() ?? risk.ref);

export const fetchKlaudiaPulls = () => request<KlaudiaPulls>("/api/pulls");

/**
 * Takes the states for one thread before they are sent to it, and answers with the ones that
 * were still free: a state another window took a moment ago is not sent twice.
 */
export const claimKlaudiaPulls = (keys: readonly string[], thread: string, title: string) =>
  request<{ ok: true; claimed: string[] }>("/api/pulls/claim", {
    method: "POST",
    headers: { "X-K3": "1" },
    body: JSON.stringify({ keys, thread, title }),
  });

export interface KlaudiaNudgeResult {
  readonly sent: readonly { readonly name: string; readonly refs: readonly string[] }[];
  readonly skipped: readonly { readonly ref: string; readonly why: string }[];
}

/** Sends the requested reviewers of these pull requests another nudge by Slack DM, now. */
export const nudgeKlaudiaPulls = (urls: readonly string[]) =>
  request<KlaudiaNudgeResult>("/api/pulls/nudge", {
    method: "POST",
    headers: { "X-K3": "1" },
    body: JSON.stringify({ urls }),
  });

/** Gives states back when their message could not be sent. */
export const releaseKlaudiaPulls = (keys: readonly string[]) =>
  request<{ ok: true }>("/api/pulls/release", {
    method: "POST",
    headers: { "X-K3": "1" },
    body: JSON.stringify({ keys }),
  });

export const fetchKlaudiaWorktrees = () => request<KlaudiaWorktrees>("/api/worktrees");

/** One Slack message for Faiq (several, when the sender wrote again), with Klaudia's draft. */
export interface KlaudiaMention {
  readonly id: string;
  /** "DM", "group DM" or "#channel". */
  readonly where: string;
  readonly direct: boolean;
  readonly thread: boolean;
  readonly name: string;
  readonly first: string;
  readonly messages: readonly { readonly ts: string; readonly text: string }[];
  readonly permalink: string | null;
  readonly time: string;
  readonly state: "drafting" | "ready" | "failed" | "answered" | "read" | "dismissed";
  readonly draft: string | null;
  /** What the draft rests on, in a sentence or two. */
  readonly found: string | null;
  /** The draft run thinks it needs real work before a proper answer. */
  readonly wants_thread: boolean;
  /** Counts up with every new draft, so an edit of an older draft is not shown on a newer one. */
  readonly gen: number;
  readonly answered: {
    readonly time: string;
    readonly by: "k3" | "slack";
    readonly text: string;
  } | null;
  /** Put aside by the draft run itself: the message needs no answer. */
  readonly auto?: boolean | null;
  /** On a read message: whether Slack took the reaction that tells its sender so. */
  readonly reacted?: boolean | null;
}

export const fetchKlaudiaSlack = () => request<{ items: readonly KlaudiaMention[] }>("/api/slack");

/** Sends the reply as Faiq, puts the entry aside, brings it back, or has it drafted again. */
export const sendKlaudiaSlack = (
  action: "send" | "dismiss" | "restore" | "redraft",
  id: string,
  text?: string,
) =>
  request<{ ok: true }>(`/api/slack/${action}`, {
    method: "POST",
    headers: { "X-K3": "1" },
    body: JSON.stringify(text === undefined ? { id } : { id, text }),
  });

/** One agreement of the pay rules: how far Faiq keeps it and what it costs the rules score. */
export interface KlaudiaAgreement {
  readonly key: string;
  readonly name: string;
  readonly value: number;
  readonly loss: number;
  readonly tone: "ok" | "mid" | "bad";
}

/** Where the month stands, from Sentinel's figures for the sprints that started in it. */
export interface KlaudiaKpi {
  readonly time: string;
  readonly month: string;
  readonly sprints: readonly number[];
  readonly grade: string;
  readonly output: number;
  readonly rules: number;
  readonly agreements: readonly KlaudiaAgreement[];
}

export const fetchKlaudiaKpi = () => request<KlaudiaKpi>("/api/kpi");
