/* oxlint-disable t3code/no-untranslated-copy -- K3 is English only. */
// K3: Faiq's open pull requests, grouped by who has to move next. The half-hourly check
// writes the list; this view only draws it, so nothing is sent to the inbox for a run.
import { useSyncExternalStore } from "react";

import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "~/components/ui/empty";

import "./k3.css";
import { klaudiaPullsStore } from "./klaudiaPullsStore";
import { KlaudiaReport } from "./KlaudiaReport";
import { clockTime } from "./klaudiaTime";

/** One line for the overlay's header: how many are open and how fresh the list is. */
export function useKlaudiaPullsSummary() {
  const { data } = useSyncExternalStore(klaudiaPullsStore.subscribe, klaudiaPullsStore.getSnapshot);
  if (!data?.report || !data.time) return "No list yet";
  return `${data.report.title} · as of ${clockTime(data.time, Date.parse(data.time))}`;
}

export function KlaudiaPulls() {
  const { status, message, data } = useSyncExternalStore(
    klaudiaPullsStore.subscribe,
    klaudiaPullsStore.getSnapshot,
  );
  if (!data?.report) {
    return (
      <Empty>
        <EmptyHeader>
          <EmptyTitle>
            {status === "unreachable" ? "The Klaudia service is not answering" : "No list yet"}
          </EmptyTitle>
          <EmptyDescription>
            {status === "unreachable"
              ? message
              : "The open pull requests check runs on the hour and the half hour."}
          </EmptyDescription>
        </EmptyHeader>
      </Empty>
    );
  }
  return (
    <div data-k3-pulls className="min-h-0 flex-1 overflow-y-auto px-6 pb-6">
      <KlaudiaReport report={data.report} />
    </div>
  );
}
