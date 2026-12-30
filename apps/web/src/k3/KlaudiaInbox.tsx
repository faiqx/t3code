/* oxlint-disable t3code/no-untranslated-copy -- K3 is English only. */
// K3: Klaudia's inbox, shown in her overlay. Everything her automation reported (review runs,
// bug clock steps, the open pull requests report, on-call reminders), newest first, by day:
// one line each, and a row opens the whole message.
import {
  ArrowLeftIcon,
  BellOffIcon,
  BellRingIcon,
  CheckCheckIcon,
  ChevronRightIcon,
  MailIcon,
  MailOpenIcon,
  Trash2Icon,
  XIcon,
} from "lucide-react";
import { useState, useSyncExternalStore } from "react";

import {
  AlertDialog,
  AlertDialogClose,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogPopup,
  AlertDialogTitle,
} from "~/components/ui/alert-dialog";
import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import { Checkbox } from "~/components/ui/checkbox";
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "~/components/ui/empty";
import { Spinner } from "~/components/ui/spinner";

import { klaudiaInboxStore } from "./klaudiaInboxStore";
import type { KlaudiaNotification, KlaudiaNotificationLine } from "./klaudiaPanel";
import { KlaudiaReport } from "./KlaudiaReport";
import { clockTime, dayLabel } from "./klaudiaTime";

// A colour per automation, so a row can be placed without reading it.
const TONE: Record<string, "info" | "warning" | "success" | "error"> = {
  review: "info",
  "bug-clock": "warning",
  "open-prs": "success",
  "on-call": "error",
};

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

function Row({
  item,
  selected,
  onSelect,
  onOpen,
  onDelete,
}: {
  item: KlaudiaNotification;
  selected: boolean;
  onSelect: (selected: boolean) => void;
  onOpen: () => void;
  onDelete: () => void;
}) {
  return (
    <li className="flex items-center gap-1 pl-2">
      <Checkbox
        aria-label={`Select: ${item.summary}`}
        checked={selected}
        onCheckedChange={(next) => onSelect(next === true)}
      />
      <button
        type="button"
        className="flex min-w-0 flex-1 items-center gap-3 rounded-md px-2 py-2 text-left text-sm hover:bg-accent cursor-pointer"
        onClick={onOpen}
      >
        <span
          className="size-1.5 shrink-0 rounded-full data-unread:bg-primary"
          data-unread={item.unread ? "" : undefined}
          aria-hidden
        />
        <span className="w-11 shrink-0 text-xs whitespace-nowrap text-muted-foreground tabular-nums">
          {clockTime(item.time, new Date(item.time).getTime())}
        </span>
        <span className="flex w-40 shrink-0">
          <Badge variant={TONE[item.source] ?? "outline"}>{item.sourceLabel}</Badge>
        </span>
        <span
          className="min-w-0 flex-1 truncate data-unread:font-medium"
          data-unread={item.unread ? "" : undefined}
        >
          {item.summary}
        </span>
        {item.unread ? <span className="sr-only">New</span> : null}
        <ChevronRightIcon className="size-3.5 shrink-0 text-muted-foreground" />
      </button>
      <Button
        size="icon-sm"
        variant="ghost"
        aria-label={`${item.unread ? "Mark as read" : "Mark as unread"}: ${item.summary}`}
        onClick={() => void klaudiaInboxStore.mark(item.id, !item.unread)}
      >
        {item.unread ? <MailOpenIcon /> : <MailIcon />}
      </Button>
      <Button
        size="icon-sm"
        variant="ghost"
        aria-label={`Delete: ${item.summary}`}
        onClick={onDelete}
      >
        <Trash2Icon />
      </Button>
    </li>
  );
}

/** One notification in full: the page a row opens. */
function Detail({
  item,
  now,
  onBack,
  onDelete,
}: {
  item: KlaudiaNotification;
  now: number;
  onBack: () => void;
  onDelete: () => void;
}) {
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-4 pt-1 pb-4">
      <div className="flex items-center gap-2">
        <Button size="xs" variant="ghost" onClick={onBack}>
          <ArrowLeftIcon />
          Inbox
        </Button>
        <Badge variant={TONE[item.source] ?? "outline"}>{item.sourceLabel}</Badge>
        <span className="text-xs text-muted-foreground">
          {dayLabel(item.time, now)}, {clockTime(item.time, new Date(item.time).getTime())}
        </span>
        <div className="flex-1" />
        <Button size="xs" variant="ghost" onClick={onDelete}>
          <Trash2Icon />
          Delete
        </Button>
      </div>
      {item.report ? (
        <KlaudiaReport report={item.report} />
      ) : (
        <>
          <h3 className="text-base font-medium">{item.summary}</h3>
          <div className="flex flex-col gap-1.5 text-sm">
            {item.lines.map((line, index) => (
              // oxlint-disable-next-line react/no-array-index-key -- the lines of a message never reorder
              <Line key={index} line={line} />
            ))}
          </div>
        </>
      )}
    </div>
  );
}

/** A line for the overlay's header: how much is there and how much is new. */
export function useKlaudiaInboxSummary(): string | null {
  const state = useSyncExternalStore(klaudiaInboxStore.subscribe, klaudiaInboxStore.getSnapshot);
  if (state.status !== "ready") return null;
  return `${state.notifications.length} notifications · ${state.unread} new`;
}

export function KlaudiaInbox() {
  const state = useSyncExternalStore(klaudiaInboxStore.subscribe, klaudiaInboxStore.getSnapshot);
  const [source, setSource] = useState<string | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set());
  const [deleteMany, setDeleteMany] = useState(false);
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

  const doomed = notifications.find((item) => item.id === deleteId);
  const confirm = (
    <AlertDialog
      open={doomed !== undefined}
      onOpenChange={(next) => (next ? undefined : setDeleteId(null))}
    >
      <AlertDialogPopup>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete this notification?</AlertDialogTitle>
          <AlertDialogDescription>
            {doomed ? `${doomed.sourceLabel}: ${doomed.summary}` : null}
            {" It goes from this inbox for good. The Slack message stays."}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogClose render={<Button variant="outline" />}>Cancel</AlertDialogClose>
          <Button
            variant="destructive"
            onClick={() => {
              if (doomed === undefined) return;
              if (doomed.id === openId) setOpenId(null);
              setDeleteId(null);
              void klaudiaInboxStore.remove(doomed.id);
            }}
          >
            Delete
          </Button>
        </AlertDialogFooter>
      </AlertDialogPopup>
    </AlertDialog>
  );

  // Entries that have since gone from the list are no longer selected.
  const selected = notifications.filter((item) => picked.has(item.id)).map((item) => item.id);
  const confirmMany = (
    <AlertDialog
      open={deleteMany}
      onOpenChange={(next) => (next ? undefined : setDeleteMany(false))}
    >
      <AlertDialogPopup>
        <AlertDialogHeader>
          <AlertDialogTitle>
            {selected.length === 1
              ? "Delete the selected notification?"
              : `Delete ${selected.length} notifications?`}
          </AlertDialogTitle>
          <AlertDialogDescription>
            They go from this inbox for good. Any Slack message they came from stays.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogClose render={<Button variant="outline" />}>Cancel</AlertDialogClose>
          <Button
            variant="destructive"
            onClick={() => {
              setDeleteMany(false);
              setPicked(new Set());
              void klaudiaInboxStore.bulk(selected, "delete");
            }}
          >
            Delete
          </Button>
        </AlertDialogFooter>
      </AlertDialogPopup>
    </AlertDialog>
  );

  const open = notifications.find((item) => item.id === openId);
  if (open) {
    return (
      <>
        <Detail
          item={open}
          now={now}
          onBack={() => setOpenId(null)}
          onDelete={() => setDeleteId(open.id)}
        />
        {confirm}
      </>
    );
  }

  const sources = [...new Map(notifications.map((item) => [item.source, item.sourceLabel]))];
  // The open pull requests report is a picture of now, sent every three hours: among
  // everything only the newest one says anything. Its own filter still lists them all.
  const newestReport = notifications.find((item) => item.source === "open-prs")?.id;
  const shown = notifications.filter((item) =>
    source === null
      ? item.source !== "open-prs" || item.id === newestReport
      : item.source === source,
  );
  const days: { label: string; items: KlaudiaNotification[] }[] = [];
  for (const item of shown) {
    const label = dayLabel(item.time, now);
    const last = days.at(-1);
    if (last?.label === label) last.items.push(item);
    else days.push({ label, items: [item] });
  }

  const shownIds = shown.map((item) => item.id);
  const shownPicked = shownIds.filter((id) => picked.has(id)).length;
  const bulk = (action: "read" | "unread") => {
    setPicked(new Set());
    void klaudiaInboxStore.bulk(selected, action);
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-4 pt-1 pb-4">
      {/* One bar of fixed height: the filters, or, once rows are selected, what to do with them. */}
      <div
        className="flex h-11 shrink-0 items-center gap-1.5 rounded-lg pr-2"
        data-k3-selecting={selected.length > 0 ? "" : undefined}
      >
        <span className="flex pr-2 pl-2">
          <Checkbox
            aria-label="Select all shown"
            checked={shownIds.length > 0 && shownPicked === shownIds.length}
            indeterminate={shownPicked > 0 && shownPicked < shownIds.length}
            onCheckedChange={(next) => setPicked(new Set(next === true ? shownIds : []))}
          />
        </span>
        {selected.length > 0 ? (
          <>
            <span className="text-sm font-medium" role="status">
              {`${selected.length} selected`}
            </span>
            <div className="flex-1" />
            <Button size="xs" variant="outline" onClick={() => bulk("read")}>
              <MailOpenIcon />
              Mark read
            </Button>
            <Button size="xs" variant="outline" onClick={() => bulk("unread")}>
              <MailIcon />
              Mark unread
            </Button>
            <Button size="xs" variant="destructive-outline" onClick={() => setDeleteMany(true)}>
              <Trash2Icon />
              Delete
            </Button>
            <Button
              size="icon-xs"
              variant="ghost"
              aria-label="Clear selection"
              onClick={() => setPicked(new Set())}
            >
              <XIcon />
            </Button>
          </>
        ) : (
          <>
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
            <div className="flex-1" />
            <Button
              size="xs"
              variant="ghost"
              aria-pressed={state.sound}
              onClick={() => klaudiaInboxStore.setSound(!state.sound)}
            >
              {state.sound ? <BellRingIcon /> : <BellOffIcon />}
              {state.sound ? "Sound on" : "Sound off"}
            </Button>
            {state.unread > 0 ? (
              <Button
                size="xs"
                variant="ghost"
                onClick={() => void klaudiaInboxStore.markAllRead()}
              >
                <CheckCheckIcon />
                Mark all read
              </Button>
            ) : null}
          </>
        )}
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
        <section key={day.label} className="flex flex-col gap-1">
          <h3 className="px-2 text-xs font-medium text-muted-foreground">{day.label}</h3>
          <ul className="flex flex-col">
            {day.items.map((item) => (
              <Row
                key={item.id}
                item={item}
                selected={picked.has(item.id)}
                onSelect={(on) => {
                  const next = new Set(picked);
                  if (on) next.add(item.id);
                  else next.delete(item.id);
                  setPicked(next);
                }}
                onOpen={() => {
                  setOpenId(item.id);
                  void klaudiaInboxStore.mark(item.id, false);
                }}
                onDelete={() => setDeleteId(item.id)}
              />
            ))}
          </ul>
        </section>
      ))}
      {confirm}
      {confirmMany}
    </div>
  );
}
