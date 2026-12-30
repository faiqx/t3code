/* oxlint-disable t3code/no-untranslated-copy -- K3 is English only. */
// K3: hands one of the dashboard's needs to a new thread. The thread is made and its first
// message sent in one step, in the project's own checkout and without leaving the dashboard:
// the point of the button is that Faiq does not have to go and do it.
import { useAtomValue } from "@effect/atom-react";
import { squashAtomCommandFailure } from "@t3tools/client-runtime/state/runtime";
import { DEFAULT_SERVER_SETTINGS } from "@t3tools/contracts/settings";
import { resolveProjectSettings } from "@t3tools/shared/projectSettings";

import { toastManager } from "~/components/ui/toast";
import { useHandleNewThread } from "~/hooks/useHandleNewThread";
import { newMessageId, newThreadId } from "~/lib/utils";
import { resolveProjectDefaultProviderModelSelection } from "~/providerInstances";
import { useProjects } from "~/state/entities";
import { environmentServerConfigsAtom } from "~/state/server";
import { threadEnvironment } from "~/state/threads";
import { useOrchestrationCommand } from "~/state/use-orchestration-command";

export interface AddressRequest {
  readonly title: string;
  readonly prompt: string;
}

/**
 * Starts a thread on a request, in the project Klaudia's own thread belongs to, else the one
 * last used. Resolves to whether it started. Undefined while there is no project to start in.
 */
export function useAddressNeed(
  klaudiaProjectId: string | null,
): ((request: AddressRequest) => Promise<boolean>) | undefined {
  const { defaultProjectRef } = useHandleNewThread();
  const projects = useProjects();
  const configs = useAtomValue(environmentServerConfigsAtom);
  const startTurn = useOrchestrationCommand(threadEnvironment.startTurn, { reportFailure: false });

  const project =
    projects.find((candidate) => candidate.id === klaudiaProjectId) ??
    projects.find(
      (candidate) =>
        candidate.id === defaultProjectRef?.projectId &&
        candidate.environmentId === defaultProjectRef.environmentId,
    );
  if (project === undefined) return undefined;

  return async ({ title, prompt }) => {
    const config = configs.get(project.environmentId);
    const settings = config?.settings ?? DEFAULT_SERVER_SETTINGS;
    const resolved = resolveProjectSettings(settings, project.id, project).settings;
    const modelSelection =
      resolved.defaultModelSelection ??
      resolveProjectDefaultProviderModelSelection(config?.providers ?? [], settings, project.id);
    const fail = (description: string) => {
      toastManager.add({ type: "error", title: `Could not start: ${title}`, description });
      return false;
    };
    if (modelSelection === null) return fail("The project has no model to start a thread with.");

    const threadId = newThreadId();
    const createdAt = new Date().toISOString();
    const runtimeMode = resolved.defaultRuntimeMode;
    const result = await startTurn({
      environmentId: project.environmentId,
      input: {
        threadId,
        message: { messageId: newMessageId(), role: "user", text: prompt, attachments: [] },
        modelSelection,
        titleSeed: title,
        runtimeMode,
        interactionMode: "default",
        // No worktree is prepared: the thread works in the project's current checkout.
        bootstrap: {
          createThread: {
            projectId: project.id,
            title,
            modelSelection,
            runtimeMode,
            interactionMode: "default",
            branch: null,
            worktreePath: null,
            createdAt,
          },
        },
        createdAt,
      },
    });
    if (result._tag === "Failure") {
      const error = squashAtomCommandFailure(result);
      return fail(error instanceof Error ? error.message : String(error));
    }
    toastManager.add({ type: "success", title: `Started: ${title}` });
    return true;
  };
}
