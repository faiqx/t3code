// K3: the Slack messages for Faiq and Klaudia's drafts for them, held outside React. The
// panel service only reads a file, so asking every ten seconds costs nothing; the header's
// count keeps it asking while the app is open.
import { fetchKlaudiaSlack, type KlaudiaMention } from "./klaudiaPanel";

const REFRESH_MS = 10_000;

export interface KlaudiaSlackSnapshot {
  readonly status: "loading" | "unreachable" | "ready";
  readonly message: string | null;
  readonly items: readonly KlaudiaMention[];
  readonly now: number;
}

let snapshot: KlaudiaSlackSnapshot = {
  status: "loading",
  message: null,
  items: [],
  now: Date.now(),
};
const listeners = new Set<() => void>();
let timer: number | undefined;

function set(next: Partial<KlaudiaSlackSnapshot>) {
  snapshot = { ...snapshot, ...next };
  for (const listener of listeners) listener();
}

async function refresh() {
  try {
    const { items } = await fetchKlaudiaSlack();
    set({ status: "ready", message: null, items, now: Date.now() });
  } catch (error) {
    set({
      status: "unreachable",
      message: error instanceof Error ? error.message : String(error),
    });
  }
}

/** Still waiting for Faiq: a draft is being written, is ready, or could not be written. */
export const isOpenMention = (item: KlaudiaMention) =>
  item.state === "drafting" || item.state === "ready" || item.state === "failed";

export const klaudiaSlackStore = {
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

// What Faiq typed over a draft, kept in the browser's storage so leaving the pane or
// reloading does not lose it. Keyed by the entry and its draft's number: a new draft starts
// clean.
const EDITS_KEY = "k3.slackEdits";

function readEdits(): Record<string, string> {
  try {
    const stored: unknown = JSON.parse(window.localStorage.getItem(EDITS_KEY) ?? "{}");
    if (stored === null || typeof stored !== "object") return {};
    return Object.fromEntries(
      Object.entries(stored).filter(
        (entry): entry is [string, string] => typeof entry[1] === "string",
      ),
    );
  } catch {
    return {};
  }
}

export const klaudiaSlackEdits = {
  get: (item: KlaudiaMention) => readEdits()[`${item.id}:${item.gen}`],
  set(item: KlaudiaMention, text: string | null) {
    const edits = readEdits();
    // Edits of entries that are gone are dropped here, so the stored list stays short.
    const live = new Set(snapshot.items.map((entry) => `${entry.id}:${entry.gen}`));
    const kept = Object.fromEntries(Object.entries(edits).filter(([key]) => live.has(key)));
    const key = `${item.id}:${item.gen}`;
    if (text === null) delete kept[key];
    else kept[key] = text;
    try {
      window.localStorage.setItem(EDITS_KEY, JSON.stringify(kept));
    } catch {
      // Storage is full or off: the edit still holds while the pane is open.
    }
  },
};
