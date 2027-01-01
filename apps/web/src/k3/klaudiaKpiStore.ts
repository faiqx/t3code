// K3: where the month stands, held outside React. The panel service asks Sentinel at most
// every 15 minutes, so reading it every five costs one file-sized answer.
import { fetchKlaudiaKpi, type KlaudiaKpi } from "./klaudiaPanel";

const REFRESH_MS = 5 * 60_000;

let snapshot: KlaudiaKpi | null = null;
const listeners = new Set<() => void>();
let timer: number | undefined;

async function refresh() {
  try {
    snapshot = await fetchKlaudiaKpi();
  } catch {
    // Sentinel not answering keeps the last figures; with none, the pane stays away.
    return;
  }
  for (const listener of listeners) listener();
}

export const klaudiaKpiStore = {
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
};
