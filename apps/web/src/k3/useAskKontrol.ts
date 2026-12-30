/* oxlint-disable t3code/no-untranslated-copy -- K3 is English only. */
// K3: sends a request to Klaudia-Kontrol's own thread, queued behind whatever she is doing,
// without leaving the dashboard.
import { squashAtomCommandFailure } from "@t3tools/client-runtime/state/runtime";
import type { EnvironmentId, ThreadId } from "@t3tools/contracts/baseSchemas";
import type { RuntimeMode } from "@t3tools/contracts/providerPolicy";

import { toastManager } from "~/components/ui/toast";
import { newMessageId } from "~/lib/utils";
import { threadEnvironment } from "~/state/threads";
import { useOrchestrationCommand } from "~/state/use-orchestration-command";

import { KLAUDIA_KONTROL, type TeardownRequest } from "./klaudiaTeardown";

interface KontrolThread {
  readonly environmentId: EnvironmentId;
  readonly id: ThreadId;
  readonly runtimeMode: RuntimeMode;
}

/** Resolves to whether the request was sent. Undefined while her thread is not known here. */
export function useAskKontrol<T extends KontrolThread>(
  threads: readonly T[],
): ((request: TeardownRequest) => Promise<boolean>) | undefined {
  const startTurn = useOrchestrationCommand(threadEnvironment.startTurn, { reportFailure: false });
  const kontrol = threads.find((thread) => thread.id === KLAUDIA_KONTROL);
  if (kontrol === undefined) return undefined;

  return async ({ title, prompt }) => {
    const result = await startTurn({
      environmentId: kontrol.environmentId,
      input: {
        threadId: kontrol.id,
        message: { messageId: newMessageId(), role: "user", text: prompt, attachments: [] },
        runtimeMode: kontrol.runtimeMode,
        interactionMode: "default",
        dispatchMode: "queue",
      },
    });
    if (result._tag === "Failure") {
      const error = squashAtomCommandFailure(result);
      toastManager.add({
        type: "error",
        title: `Could not ask: ${title}`,
        description: error instanceof Error ? error.message : String(error),
      });
      return false;
    }
    toastManager.add({ type: "success", title: `Asked Klaudia: ${title}` });
    return true;
  };
}
