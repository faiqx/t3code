import { useSyncExternalStore } from "react";

import { klaudiaChatStore } from "./klaudiaChatStore";

/** The threads without Klaudia's own: hers opens from the Kontrol buttons, not from the list. */
export function useWithoutKlaudia<T extends { environmentId: string; id: string }>(
  threads: ReadonlyArray<T>,
): ReadonlyArray<T> {
  const { thread: klaudia } = useSyncExternalStore(
    klaudiaChatStore.subscribe,
    klaudiaChatStore.getSnapshot,
  );
  if (!klaudia) return threads;
  return threads.filter(
    (thread) => thread.environmentId !== klaudia.environmentId || thread.id !== klaudia.threadId,
  );
}
