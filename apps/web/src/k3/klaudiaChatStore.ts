// K3: which thread is Klaudia's, and whether her chat is open over the app. The thread is
// kept in this browser profile's storage, so it survives a restart of the app.
import type { ScopedThreadRef } from "@t3tools/contracts/environment";

import { klaudiaInboxStore } from "./klaudiaInboxStore";

const STORAGE_KEY = "k3.klaudiaThread";

export type KlaudiaView = "home" | "chat" | "inbox" | "schedules" | "pulls" | "slack";

export interface KlaudiaChatSnapshot {
  readonly thread: ScopedThreadRef | null;
  readonly open: boolean;
  /** What the overlay shows: the dashboard, her chat, what her automation reported, its schedules, or the worktree slots. */
  readonly view: KlaudiaView;
  /** True from the first opening on: the chat then stays drawn, hidden, so it reopens at once. */
  readonly warm: boolean;
}

function readThread(): ScopedThreadRef | null {
  try {
    const stored = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? "null") as unknown;
    if (
      stored !== null &&
      typeof stored === "object" &&
      "environmentId" in stored &&
      "threadId" in stored &&
      typeof stored.environmentId === "string" &&
      typeof stored.threadId === "string"
    ) {
      return stored as ScopedThreadRef;
    }
  } catch {
    // Unreadable storage reads as no thread chosen.
  }
  return null;
}

let snapshot: KlaudiaChatSnapshot = {
  thread: readThread(),
  open: false,
  view: "chat",
  warm: false,
};
const listeners = new Set<() => void>();

function set(next: Partial<KlaudiaChatSnapshot>) {
  snapshot = { ...snapshot, ...next };
  klaudiaInboxStore.setViewing(snapshot.open && snapshot.view === "inbox");
  for (const listener of listeners) listener();
}

export const klaudiaChatStore = {
  subscribe(listener: () => void) {
    listeners.add(listener);
    return () => void listeners.delete(listener);
  },
  getSnapshot: () => snapshot,
  /** Opens the overlay on `view`. The chat needs a thread; the other views do not. */
  show(view: KlaudiaView) {
    if (view === "chat" && snapshot.thread === null) return;
    set(view === "chat" ? { open: true, view, warm: true } : { open: true, view });
  },
  close() {
    set({ open: false });
  },
  toggle() {
    if (snapshot.open) klaudiaChatStore.close();
    else klaudiaChatStore.show(snapshot.thread === null ? "inbox" : "chat");
  },
  /** Makes `thread` Klaudia's, or forgets the choice with `null`. */
  setThread(thread: ScopedThreadRef | null) {
    try {
      if (thread === null) window.localStorage.removeItem(STORAGE_KEY);
      else {
        window.localStorage.setItem(
          STORAGE_KEY,
          JSON.stringify({ environmentId: thread.environmentId, threadId: thread.threadId }),
        );
      }
    } catch {
      // The choice still holds until the app restarts.
    }
    set({ thread, open: false, warm: false });
  },
};
