// K3: the Klaudia page's data, held outside React. It asks the panel service every ten
// seconds while a component is subscribed, and stops when the page closes.
import {
  fetchKlaudiaScheduleLog,
  fetchKlaudiaSchedules,
  panelAnswered,
  sendKlaudiaScheduleAction,
  type KlaudiaSchedule,
  type KlaudiaScheduleAction,
  type KlaudiaScheduleLog,
} from "./klaudiaPanel";

const REFRESH_MS = 10_000;

export interface KlaudiaSnapshot {
  readonly status: "loading" | "unreachable" | "ready";
  readonly message: string | null;
  /** While unreachable: the service did answer, with an error. */
  readonly answered: boolean;
  readonly schedules: readonly KlaudiaSchedule[];
  /** When the schedules were read, for "in 12 min". */
  readonly now: number;
  readonly logUnit: string | null;
  readonly log: KlaudiaScheduleLog | null;
  /** Why the shown log could not be read, while the schedules themselves were. */
  readonly logError: string | null;
  readonly actionError: string | null;
}

let snapshot: KlaudiaSnapshot = {
  status: "loading",
  message: null,
  answered: false,
  schedules: [],
  now: Date.now(),
  logUnit: null,
  log: null,
  logError: null,
  actionError: null,
};
const listeners = new Set<() => void>();
let timer: number | undefined;

function set(next: Partial<KlaudiaSnapshot>) {
  snapshot = { ...snapshot, ...next };
  for (const listener of listeners) listener();
}

const text = (error: unknown) => (error instanceof Error ? error.message : String(error));

async function refresh() {
  const logUnit = snapshot.logUnit;
  try {
    // A log that cannot be read is said under the table: the service did answer, so the
    // schedules stay on screen.
    const [body, log] = await Promise.all([
      fetchKlaudiaSchedules(),
      logUnit
        ? fetchKlaudiaScheduleLog(logUnit).then(
            (read) => ({ read, error: null }),
            (error: unknown) => ({ read: null, error: text(error) }),
          )
        : null,
    ]);
    // The log shown may have changed while this was in flight; keep the newer choice.
    set({
      status: "ready",
      message: null,
      schedules: body.schedules,
      now: Date.now(),
      ...(snapshot.logUnit === logUnit
        ? { log: log?.read ?? null, logError: log?.error ?? null }
        : {}),
    });
  } catch (error) {
    set({
      status: "unreachable",
      message: text(error),
      answered: panelAnswered(error),
    });
  }
}

export const klaudiaStore = {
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
  /** Shows a schedule's log under the table; the same schedule again hides it. */
  toggleLog(unit: string) {
    const logUnit = snapshot.logUnit === unit ? null : unit;
    set({ logUnit, log: null, logError: null });
    if (logUnit) void refresh();
  },
  async act(unit: string, action: KlaudiaScheduleAction) {
    set({ actionError: null });
    try {
      await sendKlaudiaScheduleAction(unit, action);
    } catch (error) {
      set({ actionError: text(error) });
    }
    await refresh();
  },
};
