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

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${PANEL_URL}${path}`, init);
  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as { error?: string } | null;
    throw new Error(body?.error ?? `The Klaudia service answered ${response.status}.`);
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

/** One thing the automation told Faiq: a review run, a bug clock step, an on-call reminder. */
export interface KlaudiaNotification {
  readonly id: string;
  readonly time: string;
  readonly source: string;
  readonly sourceLabel: string;
  /** One short line for the list; the whole message is in `lines`. */
  readonly summary: string;
  readonly lines: readonly KlaudiaNotificationLine[];
  readonly unread: boolean;
}

export const fetchKlaudiaNotifications = () =>
  request<{ notifications: KlaudiaNotification[]; unread: number; error: string | null }>(
    "/api/notifications",
  );

export const markKlaudiaNotificationsRead = (id: string) =>
  request<{ ok: true }>(`/api/notifications/read/${encodeURIComponent(id)}`, {
    method: "POST",
    headers: { "X-K3": "1" },
  });

export const deleteKlaudiaNotification = (id: string) =>
  request<{ ok: true }>(`/api/notifications/delete/${encodeURIComponent(id)}`, {
    method: "POST",
    headers: { "X-K3": "1" },
  });
