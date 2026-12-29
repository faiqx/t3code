/* oxlint-disable t3code/no-untranslated-copy -- K3 is English only. */
// K3: the Klaudia page. Every schedule Klaudia runs on this machine, what it did last and
// when it runs next, with run, pause and resume.
import { PauseIcon, PlayIcon, ScrollTextIcon, StepForwardIcon } from "lucide-react";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";

import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "~/components/ui/empty";
import { SidebarInset } from "~/components/ui/sidebar";
import { Spinner } from "~/components/ui/spinner";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "~/components/ui/table";
import { WorkspacePageHeader } from "~/components/WorkspacePageHeader";
import { isElectron } from "~/env";
import { workspaceAreaProps } from "~/lib/workspaceFocus";

import type { KlaudiaSchedule, KlaudiaScheduleAction, KlaudiaScheduleLog } from "./klaudiaPanel";
import { klaudiaStore } from "./klaudiaStore";
import { clockTime, gap } from "./klaudiaTime";

const CONFIRM_MS = 4_000;

function StateBadge({ schedule }: { schedule: KlaudiaSchedule }) {
  if (schedule.state === "running") {
    return (
      <Badge variant="info">
        <Spinner />
        Running
      </Badge>
    );
  }
  if (schedule.state === "paused") return <Badge variant="warning">Paused</Badge>;
  if (schedule.failed) return <Badge variant="error">Last run failed</Badge>;
  return <Badge variant="outline">Waiting</Badge>;
}

function ScheduleRow({
  schedule,
  now,
  selected,
}: {
  schedule: KlaudiaSchedule;
  now: number;
  selected: boolean;
}) {
  // A run can take two hours and posts in Faiq's name, so it takes a second click.
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- a timer: the second click is only offered for four seconds.
  useEffect(() => {
    if (!confirming) return;
    const timer = window.setTimeout(() => setConfirming(false), CONFIRM_MS);
    return () => window.clearTimeout(timer);
  }, [confirming]);

  const act = async (action: KlaudiaScheduleAction) => {
    setBusy(true);
    setConfirming(false);
    await klaudiaStore.act(schedule.unit, action);
    setBusy(false);
  };
  const running = schedule.state === "running";

  return (
    <TableRow data-state={selected ? "selected" : undefined}>
      <TableCell>
        <span className="font-medium whitespace-nowrap">{schedule.title}</span>
      </TableCell>
      <TableCell>
        <StateBadge schedule={schedule} />
      </TableCell>
      <TableCell>
        <span className="whitespace-nowrap">
          {schedule.state === "paused" || !schedule.next ? (
            <span className="text-muted-foreground">Not scheduled</span>
          ) : (
            <>
              {clockTime(schedule.next, now)}
              <span className="text-muted-foreground"> · in {gap(schedule.next, now)}</span>
            </>
          )}
        </span>
      </TableCell>
      <TableCell>
        <span className="whitespace-nowrap">
          {running && schedule.started ? (
            <>running for {gap(schedule.started, now)}</>
          ) : schedule.finished ? (
            <>
              {clockTime(schedule.finished, now)}
              <span className="text-muted-foreground"> · {gap(schedule.finished, now)} ago</span>
            </>
          ) : (
            <span className="text-muted-foreground">Never</span>
          )}
        </span>
      </TableCell>
      <TableCell>
        <span className="line-clamp-1 font-mono break-all text-muted-foreground" dir="ltr">
          {schedule.lastLine ?? ""}
        </span>
      </TableCell>
      <TableCell>
        <div className="flex items-center justify-end gap-1">
          <Button
            size="xs"
            variant={confirming ? "default" : "ghost"}
            disabled={busy || running}
            onClick={() => (confirming ? void act("run") : setConfirming(true))}
          >
            <StepForwardIcon />
            {confirming ? "Click again to run" : "Run now"}
          </Button>
          {schedule.state === "paused" ? (
            <Button size="xs" variant="ghost" disabled={busy} onClick={() => void act("resume")}>
              <PlayIcon />
              Resume
            </Button>
          ) : (
            <Button size="xs" variant="ghost" disabled={busy} onClick={() => void act("pause")}>
              <PauseIcon />
              Pause
            </Button>
          )}
          <Button
            size="xs"
            variant={selected ? "default" : "ghost"}
            onClick={() => klaudiaStore.toggleLog(schedule.unit)}
          >
            <ScrollTextIcon />
            Log
          </Button>
        </div>
      </TableCell>
    </TableRow>
  );
}

function ScheduleLog({
  schedule,
  log,
}: {
  schedule: KlaudiaSchedule;
  log: KlaudiaScheduleLog | null;
}) {
  const end = useRef<HTMLDivElement>(null);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- a DOM node: the scroll position follows the newest log line.
  useEffect(() => {
    if (log) end.current?.scrollIntoView({ block: "end" });
  }, [log]);

  return (
    <section className="flex min-h-0 flex-1 flex-col border-t">
      <header className="flex shrink-0 items-baseline gap-2 px-(--workspace-gutter-start) py-2 text-xs">
        <h2 className="font-medium">{schedule.title}</h2>
        <span className="text-muted-foreground" dir="ltr">
          {log?.file ?? ""}
        </span>
      </header>
      <div className="min-h-0 flex-1 overflow-auto px-(--workspace-gutter-start) pb-4">
        <pre
          className="font-mono text-xs leading-5 whitespace-pre-wrap text-muted-foreground"
          dir="ltr"
        >
          {log ? log.lines.join("\n") || "This schedule has written no log yet." : ""}
        </pre>
        <div ref={end} />
      </div>
    </section>
  );
}

export function KlaudiaPage() {
  const state = useSyncExternalStore(klaudiaStore.subscribe, klaudiaStore.getSnapshot);
  const { schedules, now } = state;
  const shown = schedules.find((schedule) => schedule.unit === state.logUnit) ?? null;
  const running = schedules.filter((schedule) => schedule.state === "running").length;
  const paused = schedules.filter((schedule) => schedule.state === "paused").length;

  return (
    <SidebarInset
      {...workspaceAreaProps("klaudia", 1)}
      className="h-dvh min-h-0 overflow-hidden overscroll-y-none"
    >
      <div className="flex min-h-0 min-w-0 flex-1 flex-col bg-background">
        <WorkspacePageHeader electron={isElectron} className="border-b">
          <h1 className="truncate text-sm font-medium">Klaudia</h1>
          {state.status === "ready" ? (
            <span className="truncate text-xs text-muted-foreground">
              {schedules.length} schedules · {running} running · {paused} paused
            </span>
          ) : null}
        </WorkspacePageHeader>
        {state.status === "loading" ? (
          <div className="flex flex-1 items-center justify-center">
            <Spinner />
          </div>
        ) : state.status === "unreachable" ? (
          <Empty>
            <EmptyHeader>
              <EmptyTitle>The Klaudia service is not answering</EmptyTitle>
              <EmptyDescription>
                Start it with <code dir="ltr">systemctl --user start klaudia-panel.service</code>.
                This page retries every 10 seconds. ({state.message})
              </EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : (
          <>
            {state.actionError ? (
              <p className="border-b px-(--workspace-gutter-start) py-2 text-xs text-destructive">
                {state.actionError}
              </p>
            ) : null}
            <div className="shrink-0 overflow-auto px-3">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Schedule</TableHead>
                    <TableHead>State</TableHead>
                    <TableHead>Next run</TableHead>
                    <TableHead>Last run</TableHead>
                    <TableHead>Last log line</TableHead>
                    <TableHead />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {schedules.map((schedule) => (
                    <ScheduleRow
                      key={schedule.unit}
                      schedule={schedule}
                      now={now}
                      selected={schedule.unit === state.logUnit}
                    />
                  ))}
                </TableBody>
              </Table>
            </div>
            {shown ? <ScheduleLog schedule={shown} log={state.log} /> : null}
          </>
        )}
      </div>
    </SidebarInset>
  );
}
