// K3: Klaudia's inbox, held outside React: what her automation reported, and how much of it
// is unread. It asks the panel service once a minute while anything shows it (the sidebar
// row always does, for the count).
import {
  deleteKlaudiaNotification,
  fetchKlaudiaNotifications,
  markKlaudiaNotificationsRead,
  type KlaudiaNotification,
} from "./klaudiaPanel";

const REFRESH_MS = 60_000;

export interface KlaudiaInboxSnapshot {
  readonly status: "loading" | "unreachable" | "ready";
  /** Why the list may be behind: the service or Slack did not answer. */
  readonly message: string | null;
  readonly notifications: readonly KlaudiaNotification[];
  readonly unread: number;
  readonly now: number;
}

let snapshot: KlaudiaInboxSnapshot = {
  status: "loading",
  message: null,
  notifications: [],
  unread: 0,
  now: Date.now(),
};
const listeners = new Set<() => void>();
let timer: number | undefined;
let viewing = false;

function set(next: Partial<KlaudiaInboxSnapshot>) {
  snapshot = { ...snapshot, ...next };
  for (const listener of listeners) listener();
}

// The rows keep their unread mark until the next reading, so what is new stays visible
// while the inbox is open; only the count drops at once.
async function markRead() {
  const newest = snapshot.notifications[0];
  if (snapshot.unread === 0 || newest === undefined) return;
  set({ unread: 0 });
  try {
    await markKlaudiaNotificationsRead(newest.id);
  } catch {
    // The next reading brings the count back, and the next opening tries again.
  }
}

async function refresh() {
  try {
    const body = await fetchKlaudiaNotifications();
    set({
      status: "ready",
      message: body.error,
      notifications: body.notifications,
      unread: body.unread,
      now: Date.now(),
    });
    if (viewing) await markRead();
  } catch (error) {
    set({
      status: "unreachable",
      message: error instanceof Error ? error.message : String(error),
    });
  }
}

export const klaudiaInboxStore = {
  subscribe(listener: () => void) {
    listeners.add(listener);
    if (listeners.size === 1) {
      void refresh();
      timer = window.setInterval(() => void refresh(), REFRESH_MS);
    }
    return () => {
      listeners.delete(listener);
      if (listeners.size === 0) window.clearInterval(timer);
    };
  },
  getSnapshot: () => snapshot,
  /** Takes an entry out of the inbox for good; it goes from the list at once. */
  async remove(id: string) {
    const notifications = snapshot.notifications.filter((item) => item.id !== id);
    set({ notifications, unread: notifications.filter((item) => item.unread).length });
    try {
      await deleteKlaudiaNotification(id);
    } catch {
      // The next reading shows it again, which says the delete did not go through.
    }
    await refresh();
  },
  /** The inbox came on screen or left it. On screen, what is there counts as read. */
  setViewing(next: boolean) {
    if (viewing === next) return;
    viewing = next;
    if (next) void refresh();
  },
};
