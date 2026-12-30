// K3: Faiq's open pull requests as the half-hourly check last wrote them, held outside
// React. The panel service only reads a file, so asking once a minute costs nothing.
import { fetchKlaudiaPulls, type KlaudiaPulls } from "./klaudiaPanel";

const REFRESH_MS = 60_000;

export interface KlaudiaPullsSnapshot {
  readonly status: "loading" | "unreachable" | "ready";
  readonly message: string | null;
  readonly data: KlaudiaPulls | null;
}

let snapshot: KlaudiaPullsSnapshot = { status: "loading", message: null, data: null };
const listeners = new Set<() => void>();
let timer: number | undefined;

function set(next: Partial<KlaudiaPullsSnapshot>) {
  snapshot = { ...snapshot, ...next };
  for (const listener of listeners) listener();
}

async function refresh() {
  try {
    set({ status: "ready", message: null, data: await fetchKlaudiaPulls() });
  } catch (error) {
    set({
      status: "unreachable",
      message: error instanceof Error ? error.message : String(error),
    });
  }
}

export const klaudiaPullsStore = {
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
  /** Reads the list again now, after something here changed it. */
  refresh,
};
