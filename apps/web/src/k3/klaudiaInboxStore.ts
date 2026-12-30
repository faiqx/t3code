// K3: Klaudia's inbox, held outside React: what her automation reported, and how much of it
// is unread. It asks the panel service every twenty seconds while anything shows it (the sidebar
// row always does, for the count).
import { chimeEnabled, playChime, setChimeEnabled } from "./klaudiaChime";
import {
  bulkKlaudiaNotifications,
  deleteKlaudiaNotification,
  fetchKlaudiaNotifications,
  markKlaudiaNotification,
  type KlaudiaNotification,
} from "./klaudiaPanel";

const REFRESH_MS = 20_000;

export interface KlaudiaInboxSnapshot {
  readonly status: "loading" | "unreachable" | "ready";
  /** Why the list may be behind: the service or Slack did not answer. */
  readonly message: string | null;
  readonly notifications: readonly KlaudiaNotification[];
  readonly unread: number;
  readonly now: number;
  /** Whether a new entry rings. */
  readonly sound: boolean;
}

let snapshot: KlaudiaInboxSnapshot = {
  status: "loading",
  message: null,
  notifications: [],
  unread: 0,
  now: Date.now(),
  sound: chimeEnabled(),
};
const listeners = new Set<() => void>();
let timer: number | undefined;
let viewing = false;
// The entries seen so far; null until the first reading, which never rings.
let known: Set<string> | null = null;

function set(next: Partial<KlaudiaInboxSnapshot>) {
  snapshot = { ...snapshot, ...next };
  for (const listener of listeners) listener();
}

async function refresh() {
  try {
    const body = await fetchKlaudiaNotifications();
    const fresh = body.notifications.filter((item) => item.unread && known?.has(item.id) === false);
    if (known !== null && fresh.length > 0 && snapshot.sound) playChime();
    known = new Set(body.notifications.map((item) => item.id));
    set({
      status: "ready",
      message: body.error,
      notifications: body.notifications,
      unread: body.unread,
      now: Date.now(),
    });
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
  /** Marks one entry read (opening it does) or unread. Opening the inbox alone reads nothing. */
  async mark(id: string, unread: boolean) {
    const item = snapshot.notifications.find((entry) => entry.id === id);
    if (item === undefined || item.unread === unread) return;
    const notifications = snapshot.notifications.map((entry) =>
      entry.id === id ? { ...entry, unread } : entry,
    );
    set({ notifications, unread: notifications.filter((entry) => entry.unread).length });
    try {
      await markKlaudiaNotification(id, unread ? "unread" : "read");
    } catch {
      // The next reading shows it as it was.
    }
  },
  /** Reads, unreads or deletes the selected entries in one go; the list shows it at once. */
  async bulk(ids: readonly string[], action: "read" | "unread" | "delete") {
    if (ids.length === 0) return;
    const chosen = new Set(ids);
    const notifications =
      action === "delete"
        ? snapshot.notifications.filter((item) => !chosen.has(item.id))
        : snapshot.notifications.map((item) =>
            chosen.has(item.id) ? { ...item, unread: action === "unread" } : item,
          );
    set({ notifications, unread: notifications.filter((item) => item.unread).length });
    try {
      await bulkKlaudiaNotifications(ids, action);
    } catch {
      // The next reading shows the entries as they were.
    }
    await refresh();
  },
  /** Turns the ring for a new entry on or off; turning it on plays it once. */
  setSound(sound: boolean) {
    setChimeEnabled(sound);
    set({ sound });
    if (sound) playChime();
  },
  async markAllRead() {
    const newest = snapshot.notifications[0];
    if (newest === undefined || snapshot.unread === 0) return;
    set({
      notifications: snapshot.notifications.map((entry) => ({ ...entry, unread: false })),
      unread: 0,
    });
    try {
      await markKlaudiaNotification(newest.id, "read-all");
    } catch {
      // The next reading brings the marks back.
    }
  },
  /** The inbox came on screen or left it; coming on screen, it is read afresh. */
  setViewing(next: boolean) {
    if (viewing === next) return;
    viewing = next;
    if (next) void refresh();
  },
};
