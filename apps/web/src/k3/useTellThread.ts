/* oxlint-disable t3code/no-untranslated-copy -- K3 is English only. */
// K3: sends a message to a thread that already exists, queued behind whatever it is doing,
// without leaving the page. For work Faiq forwards to the thread that already knows about it.
import { squashAtomCommandFailure } from "@t3tools/client-runtime/state/runtime";
import type { EnvironmentId, ThreadId } from "@t3tools/contracts/baseSchemas";
import type { RuntimeMode } from "@t3tools/contracts/providerPolicy";

import { toastManager } from "~/components/ui/toast";
import { newMessageId } from "~/lib/utils";
import { threadEnvironment } from "~/state/threads";
import { useOrchestrationCommand } from "~/state/use-orchestration-command";

export interface TellThread {
  readonly environmentId: EnvironmentId;
  readonly id: ThreadId;
  readonly title: string;
  readonly runtimeMode: RuntimeMode;
}

/** Resolves to whether the thread took the message. */
export function useTellThread(): (thread: TellThread, text: string) => Promise<boolean> {
  const startTurn = useOrchestrationCommand(threadEnvironment.startTurn, { reportFailure: false });
  return async (thread, text) => {
    const result = await startTurn({
      environmentId: thread.environmentId,
      input: {
        threadId: thread.id,
        message: { messageId: newMessageId(), role: "user", text, attachments: [] },
        runtimeMode: thread.runtimeMode,
        interactionMode: "default",
        dispatchMode: "queue",
      },
    });
    if (result._tag === "Failure") {
      const error = squashAtomCommandFailure(result);
      toastManager.add({
        type: "error",
        title: `Could not forward it to ${thread.title}`,
        description: error instanceof Error ? error.message : String(error),
      });
      return false;
    }
    toastManager.add({ type: "success", title: `Forwarded to ${thread.title}` });
    return true;
  };
}
