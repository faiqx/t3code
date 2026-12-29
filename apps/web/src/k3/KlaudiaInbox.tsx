/* oxlint-disable t3code/no-untranslated-copy -- K3 is English only. */
// K3: Klaudia's inbox, shown in her overlay. Everything her automation reported (review runs,
// bug clock steps, the open pull requests report, on-call reminders), newest first, by day.
import { useState, useSyncExternalStore } from "react";

import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "~/components/ui/empty";
import { Spinner } from "~/components/ui/spinner";

import { klaudiaInboxStore } from "./klaudiaInboxStore";
import type { KlaudiaNotification, KlaudiaNotificationLine } from "./klaudiaPanel";
import { clockTime, dayLabel } from "./klaudiaTime";

// A report of thirty lines would push everything else off the page; the rest is one click away.
const LINES_SHOWN = 6;

function Line({ line }: { line: KlaudiaNotificationLine }) {
  return (
    <p className={line.bullet ? "flex gap-2 pl-1" : line.indent ? "pl-5" : undefined}>
      {line.bullet ? <span aria-hidden>•</span> : null}
      <span className="min-w-0 wrap-anywhere">
        {line.parts.map((part, index) =>
          part.kind === "link" ? (
            <a
              // oxlint-disable-next-line react/no-array-index-key -- the pieces of a line never reorder
              key={index}
              href={part.href}
              target="_blank"
              rel="noreferrer noopener"
              className="text-primary underline-offset-2 hover:underline"
            >
              {part.text}
            </a>
          ) : part.kind === "code" ? (
            // oxlint-disable-next-line react/no-array-index-key -- the pieces of a line never reorder
            <code key={index} className="rounded-sm bg-muted px-1 font-mono text-xs">
              {part.text}
            </code>
          ) : part.kind === "bold" ? (
            // oxlint-disable-next-line react/no-array-index-key -- the pieces of a line never reorder
            <strong key={index}>{part.text}</strong>
          ) : (
            part.text
          ),
        )}
      </span>
    </p>
  );
}

function Notification({ item, now }: { item: KlaudiaNotification; now: number }) {
  const [all, setAll] = useState(false);
  const [first, ...rest] = item.lines;
  const hidden = all ? 0 : Math.max(0, rest.length - LINES_SHOWN);
  return (
    <li
      className="flex flex-col gap-1 rounded-lg border bg-card p-3 text-sm data-unread:border-primary/60"
      data-unread={item.unread ? "" : undefined}
    >
      <div className="flex items-center gap-2">
        <Badge variant={item.source === "on-call" ? "warning" : "secondary"}>
          {item.sourceLabel}
        </Badge>
        <span className="text-xs text-muted-foreground">{clockTime(item.time, now)}</span>
        {item.unread ? <Badge variant="info">New</Badge> : null}
      </div>
      {first ? (
        <div className="font-medium">
          <Line line={first} />
        </div>
      ) : null}
      {(hidden > 0 ? rest.slice(0, LINES_SHOWN) : rest).map((line, index) => (
        // oxlint-disable-next-line react/no-array-index-key -- the lines of a message never reorder
        <Line key={index} line={line} />
      ))}
      {hidden > 0 ? (
        <div>
          <Button size="xs" variant="ghost" onClick={() => setAll(true)}>
            Show {hidden} more {hidden === 1 ? "line" : "lines"}
          </Button>
        </div>
      ) : null}
    </li>
  );
}

/** A line for the overlay's header: how much is there and how much is new. */
export function useKlaudiaInboxSummary(): string | null {
  const state = useSyncExternalStore(klaudiaInboxStore.subscribe, klaudiaInboxStore.getSnapshot);
  if (state.status !== "ready") return null;
  const fresh = state.notifications.filter((item) => item.unread).length;
  return `${state.notifications.length} notifications · ${fresh} new`;
}

export function KlaudiaInbox() {
  const state = useSyncExternalStore(klaudiaInboxStore.subscribe, klaudiaInboxStore.getSnapshot);
  const [source, setSource] = useState<string | null>(null);
  const { notifications, now } = state;

  if (state.status === "loading") {
    return (
      <div className="flex flex-1 items-center justify-center">
        <Spinner />
      </div>
    );
  }
  if (state.status === "unreachable" && notifications.length === 0) {
    return (
      <Empty>
        <EmptyHeader>
          <EmptyTitle>The Klaudia service is not answering</EmptyTitle>
          <EmptyDescription>{state.message}</EmptyDescription>
        </EmptyHeader>
      </Empty>
    );
  }

  const sources = [...new Map(notifications.map((item) => [item.source, item.sourceLabel]))];
  const shown = notifications.filter((item) => source === null || item.source === source);
  const days: { label: string; items: KlaudiaNotification[] }[] = [];
  for (const item of shown) {
    const label = dayLabel(item.time, now);
    const last = days.at(-1);
    if (last?.label === label) last.items.push(item);
    else days.push({ label, items: [item] });
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-4">
      <div className="flex flex-wrap items-center gap-1">
        <Button
          size="xs"
          variant={source === null ? "secondary" : "ghost"}
          aria-pressed={source === null}
          onClick={() => setSource(null)}
        >
          Everything
        </Button>
        {sources.map(([key, label]) => (
          <Button
            key={key}
            size="xs"
            variant={source === key ? "secondary" : "ghost"}
            aria-pressed={source === key}
            onClick={() => setSource(key)}
          >
            {label}
          </Button>
        ))}
      </div>
      {state.message ? (
        <p className="text-xs text-muted-foreground" role="status">
          This list may be behind: {state.message}
        </p>
      ) : null}
      {shown.length === 0 ? (
        <Empty>
          <EmptyHeader>
            <EmptyTitle>Nothing here yet</EmptyTitle>
            <EmptyDescription>What Klaudia's automation reports shows up here.</EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : null}
      {days.map((day) => (
        <section key={day.label} className="flex flex-col gap-2">
          <h3 className="text-xs font-medium text-muted-foreground">{day.label}</h3>
          <ul className="flex flex-col gap-2">
            {day.items.map((item) => (
              <Notification key={item.id} item={item} now={now} />
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
