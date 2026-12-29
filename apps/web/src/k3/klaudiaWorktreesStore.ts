// K3: the worktree slots, held outside React. It asks the panel service every five seconds
// while the worktrees view is on screen, and stops when it closes.
import { fetchKlaudiaWorktrees, type KlaudiaWorktrees } from "./klaudiaPanel";

const REFRESH_MS = 5_000;

export interface KlaudiaWorktreesSnapshot {
  readonly status: "loading" | "unreachable" | "ready";
  readonly message: string | null;
  readonly data: KlaudiaWorktrees | null;
  readonly now: number;
}

let snapshot: KlaudiaWorktreesSnapshot = {
  status: "loading",
  message: null,
  data: null,
  now: Date.now(),
};
const listeners = new Set<() => void>();
let timer: number | undefined;

function set(next: Partial<KlaudiaWorktreesSnapshot>) {
  snapshot = { ...snapshot, ...next };
  for (const listener of listeners) listener();
}

async function refresh() {
  try {
    set({ status: "ready", message: null, data: await fetchKlaudiaWorktrees(), now: Date.now() });
  } catch (error) {
    set({
      status: "unreachable",
      message: error instanceof Error ? error.message : String(error),
    });
  }
}

export const klaudiaWorktreesStore = {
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
  refresh: () => void refresh(),
};
