import { threadFollowsConnection } from "@t3tools/client-runtime/state/models";
import { useSyncExternalStore } from "react";

import { useQuietThreadShellSelector } from "~/state/entities";

import { klaudiaChatStore } from "./klaudiaChatStore";
import { isThreadWorking } from "./klaudiaHome.logic";

/** Whether Klaudia's own thread is at work right now, her background agents included. */
export function useKlaudiaWorking(): boolean {
  const { thread } = useSyncExternalStore(klaudiaChatStore.subscribe, klaudiaChatStore.getSnapshot);
  return useQuietThreadShellSelector(
    thread,
    (shell) =>
      shell !== null &&
      isThreadWorking({ ...shell, holdsBackgroundWork: threadFollowsConnection(shell) }),
  );
}
