// K3: when each need was last handed to a new thread. For ten minutes after that its
// "Address it" button rests, so a second click cannot start the same work twice. Kept in the
// browser's storage, so a reload does not forget it.
const KEY = "k3.addressed";
export const ADDRESS_REST_MS = 10 * 60_000;

type Rests = Readonly<Record<string, number>>;

function read(): Rests {
  try {
    const stored: unknown = JSON.parse(window.localStorage.getItem(KEY) ?? "{}");
    if (stored === null || typeof stored !== "object") return {};
    return Object.fromEntries(
      Object.entries(stored).filter(
        (entry): entry is [string, number] => typeof entry[1] === "number",
      ),
    );
  } catch {
    return {};
  }
}

let snapshot: Rests = read();
const listeners = new Set<() => void>();

export const klaudiaAddressStore = {
  subscribe(listener: () => void) {
    listeners.add(listener);
    return () => void listeners.delete(listener);
  },
  /** For each need's key, the time until which its button rests. */
  getSnapshot: () => snapshot,
  rest(key: string, now: number) {
    // Rests that are over are dropped here, so the stored list stays short.
    snapshot = {
      ...Object.fromEntries(Object.entries(snapshot).filter(([, until]) => until > now)),
      [key]: now + ADDRESS_REST_MS,
    };
    try {
      window.localStorage.setItem(KEY, JSON.stringify(snapshot));
    } catch {
      // Storage is full or off: the rest still holds until the page reloads.
    }
    for (const listener of listeners) listener();
  },
  /** Ends one rest early: the thread did not start, so the button must work again. */
  wake(key: string) {
    snapshot = Object.fromEntries(Object.entries(snapshot).filter(([name]) => name !== key));
    try {
      window.localStorage.setItem(KEY, JSON.stringify(snapshot));
    } catch {
      // Storage is full or off; the page's own copy is already right.
    }
    for (const listener of listeners) listener();
  },
  /** Forgets every rest. */
  clear() {
    snapshot = {};
    try {
      window.localStorage.removeItem(KEY);
    } catch {
      // Nothing was stored.
    }
    for (const listener of listeners) listener();
  },
};
