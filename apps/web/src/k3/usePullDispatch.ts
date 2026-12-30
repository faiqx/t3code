/* oxlint-disable t3code/no-untranslated-copy -- K3 is English only. */
// K3: hands a pull request's review, failing checks or conflict to the thread that owns it,
// the moment the half-hourly check has seen it twice. Runs wherever K3 is open; the panel
// service keeps the record of what was handed over, so two windows never send the same thing.
import { squashAtomCommandFailure } from "@t3tools/client-runtime/state/runtime";
import type { EnvironmentId, ThreadId } from "@t3tools/contracts/baseSchemas";
import type { RuntimeMode } from "@t3tools/contracts/providerPolicy";
import { useEffect, useEffectEvent, useSyncExternalStore } from "react";

import { toastManager } from "~/components/ui/toast";
import { newMessageId } from "~/lib/utils";
import { threadEnvironment } from "~/state/threads";
import { useOrchestrationCommand } from "~/state/use-orchestration-command";

import {
  claimKlaudiaPulls,
  fetchKlaudiaWorktrees,
  releaseKlaudiaPulls,
  type KlaudiaPull,
} from "./klaudiaPanel";
import {
  handOverMessage,
  handOverTitle,
  pullKind,
  pullOwner,
  toHandOver,
  type PullKind,
  type PullThread,
} from "./klaudiaPullDispatch";
import { klaudiaPullsStore } from "./klaudiaPullsStore";
import { clockTime } from "./klaudiaTime";

interface DispatchThread extends PullThread {
  readonly environmentId: EnvironmentId;
  readonly id: ThreadId;
  readonly runtimeMode: RuntimeMode;
}

// One hand-over at a time in this window; the panel service's claim covers the other windows.
let busy = false;

export function usePullDispatch<T extends DispatchThread>(threads: readonly T[]) {
  const startTurn = useOrchestrationCommand(threadEnvironment.startTurn, { reportFailure: false });
  const { data } = useSyncExternalStore(klaudiaPullsStore.subscribe, klaudiaPullsStore.getSnapshot);

  const handOver = useEffectEvent(async () => {
    const waiting = toHandOver(data?.pulls ?? []);
    if (busy || waiting.length === 0 || !data?.time || threads.length === 0) return;
    busy = true;
    try {
      const slots = (await fetchKlaudiaWorktrees()).slots;
      // One message per thread and kind, covering all of that thread's pull requests.
      const groups = new Map<string, { thread: T; kind: PullKind; pulls: KlaudiaPull[] }>();
      for (const pull of waiting) {
        const thread = pullOwner(pull, threads, slots);
        const kind = pullKind(pull);
        if (!thread || !kind) continue;
        const group = groups.get(`${thread.id} ${kind}`) ?? { thread, kind, pulls: [] };
        group.pulls.push(pull);
        groups.set(`${thread.id} ${kind}`, group);
      }
      const asOf = clockTime(data.time, Date.now());
      for (const { thread, kind, pulls } of groups.values()) {
        const keys = pulls.flatMap((pull) => (pull.key ? [pull.key] : []));
        const { claimed } = await claimKlaudiaPulls(keys, thread.id, thread.title);
        const mine = pulls.filter((pull) => pull.key && claimed.includes(pull.key));
        if (mine.length === 0) continue;
        const result = await startTurn({
          environmentId: thread.environmentId,
          input: {
            threadId: thread.id,
            message: {
              messageId: newMessageId(),
              role: "user",
              text: handOverMessage(kind, mine, asOf),
              attachments: [],
            },
            runtimeMode: thread.runtimeMode,
            interactionMode: "default",
            dispatchMode: "queue",
          },
        });
        if (result._tag === "Failure") {
          await releaseKlaudiaPulls(claimed);
          const error = squashAtomCommandFailure(result);
          toastManager.add({
            type: "error",
            title: `Could not ask ${thread.title}`,
            description: error instanceof Error ? error.message : String(error),
          });
          continue;
        }
        toastManager.add({
          type: "success",
          title: `Asked ${thread.title}`,
          description: handOverTitle(kind, mine),
        });
      }
      if (groups.size > 0) await klaudiaPullsStore.refresh();
    } catch {
      // The Klaudia service is not answering: the next result tries again.
    } finally {
      busy = false;
    }
  });

  // What is waiting, by name: a new check result or a newly loaded thread list both retry.
  const waiting = toHandOver(data?.pulls ?? [])
    .map((pull) => pull.key)
    .join(" ");
  const known = threads.length > 0;
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- sends to other threads: a pull request state the check has confirmed goes to its owning thread once
  useEffect(() => {
    if (waiting && known) void handOver();
  }, [waiting, known]);
}
