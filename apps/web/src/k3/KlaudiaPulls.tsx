/* oxlint-disable t3code/no-untranslated-copy -- K3 is English only. */
// K3: Faiq's open pull requests, one sentence each: what state it is in, who has it, and the
// one thing he can do about it in the row. The half-hourly check writes the list; this view
// only draws it, so nothing is sent to the inbox for a run.
import {
  BellRingIcon,
  BotIcon,
  CheckIcon,
  ClockIcon,
  ExternalLinkIcon,
  EyeIcon,
  GraduationCapIcon,
  LoaderIcon,
  MessageSquareIcon,
  PencilLineIcon,
  SplitIcon,
  CoinsIcon,
  GitBranchIcon,
  TicketIcon,
  TimerIcon,
  UserCheckIcon,
  XIcon,
  type LucideIcon,
} from "lucide-react";
import { useState, useSyncExternalStore } from "react";

import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "~/components/ui/empty";

import "./k3.css";
import { K3Button } from "./K3Button";
import { ADDRESS_REST_MS, klaudiaAddressStore } from "./klaudiaAddressStore";
import { sendNudge } from "./KlaudiaHome";
import { riskName, type KlaudiaRisk } from "./klaudiaPanel";
import { riskAsk, withFeedback } from "./klaudiaHome.logic";
import type { PullThread } from "./klaudiaPullDispatch";
import {
  inTab,
  PULL_TABS,
  pullLines,
  type PullIcon,
  type PullLine,
  type PullTab,
} from "./klaudiaPulls.logic";
import { klaudiaPullsStore } from "./klaudiaPullsStore";
import { clockTime } from "./klaudiaTime";
import { klaudiaWorktreesStore } from "./klaudiaWorktreesStore";
import type { AddressRequest } from "./useAddressNeed";
import { useSecondClick } from "./useSecondClick";

const ICONS: Readonly<Record<PullIcon, LucideIcon>> = {
  review: MessageSquareIcon,
  checks: XIcon,
  conflict: SplitIcon,
  quiz: GraduationCapIcon,
  recheck: EyeIcon,
  waiting: ClockIcon,
  ready: CheckIcon,
  running: LoaderIcon,
  draft: PencilLineIcon,
};

/** One line for the overlay's header: how many are open and how fresh the list is. */
export function useKlaudiaPullsSummary() {
  const { data } = useSyncExternalStore(klaudiaPullsStore.subscribe, klaudiaPullsStore.getSnapshot);
  if (!data?.report || !data.time) return "No list yet";
  const risks = data.risks?.length ?? 0;
  const risk = risks === 0 ? "" : ` · ${risks} agreement ${risks === 1 ? "risk" : "risks"}`;
  return `${data.report.title}${risk} · as of ${clockTime(data.time, Date.parse(data.time))}`;
}

type OnAddress = ((request: AddressRequest) => Promise<boolean>) | undefined;

function Action({ line, now, onAddress }: { line: PullLine; now: number; onAddress: OnAddress }) {
  const rests = useSyncExternalStore(
    klaudiaAddressStore.subscribe,
    klaudiaAddressStore.getSnapshot,
  );
  const action = line.action;
  const key = `pull:${line.pull.url}`;
  const wake = () => klaudiaAddressStore.wake(key);
  // A nudge is a Slack message and a thread is real work, so either takes a second click.
  const [armed, click] = useSecondClick(() => {
    if (action === null || action.kind === "link") return;
    klaudiaAddressStore.rest(key, now);
    const done =
      action.kind === "nudge"
        ? sendNudge(action.urls)
        : (onAddress?.({ title: action.title, prompt: action.prompt }) ?? Promise.resolve(false));
    void done.then((ok) => (ok ? undefined : wake()), wake);
  });
  if (action === null || (action.kind === "thread" && !onAddress)) return <span />;
  if (action.kind === "link") {
    return (
      <a data-k3-btn="action" href={action.href} target="_blank" rel="noreferrer noopener">
        <ExternalLinkIcon />
        {action.label}
      </a>
    );
  }
  // After it acted the button rests, so the same work is not started twice.
  const left = (rests[key] ?? 0) - now;
  return (
    <K3Button
      kind="action"
      data-k3-address
      armed={armed}
      aria-label={`${action.label}: ${line.pull.ref}`}
      disabled={left > 0}
      onClick={click}
    >
      {left > 0 ? <TimerIcon /> : action.kind === "nudge" ? <BellRingIcon /> : <BotIcon />}
      {left > 0
        ? `${Math.min(ADDRESS_REST_MS / 60_000, Math.ceil(left / 60_000))} min`
        : armed
          ? "Click again"
          : action.label}
    </K3Button>
  );
}

function Line({ line, now, onAddress }: { line: PullLine; now: number; onAddress: OnAddress }) {
  const Icon = ICONS[line.icon];
  return (
    <li data-k3-pull data-tone={line.tone}>
      <span data-k3-pull-icon>
        <Icon />
      </span>
      <a data-k3-ref href={line.pull.url} target="_blank" rel="noreferrer noopener">
        {line.pull.ref}
      </a>
      <span data-k3-pull-text className="flex min-w-0 flex-col">
        <span>
          <strong>{line.lead}</strong>
          <span>{line.rest}</span>
        </span>
        <small>{line.pull.title}</small>
      </span>
      <Action line={line} now={now} onAddress={onAddress} />
      <span data-k3-when>{line.age}</span>
    </li>
  );
}

/** One picture per agreement, so a row says which one it is before it is read. */
const RISK_ICONS: Readonly<Record<string, LucideIcon>> = {
  "Tasks pointed": CoinsIcon,
  "Quiz before merge": GraduationCapIcon,
  "Ticket in the PR": TicketIcon,
  "Reviewed by a person": UserCheckIcon,
  Output: GitBranchIcon,
};

function RiskIcon({ rule }: { rule: string }) {
  const Icon = RISK_ICONS[rule] ?? CoinsIcon;
  return <Icon />;
}

/** Starts a thread on one flagged item, on a second click, and rests afterwards. */
function RiskAction({
  risk,
  now,
  onAddress,
}: {
  risk: KlaudiaRisk;
  now: number;
  onAddress: OnAddress;
}) {
  const rests = useSyncExternalStore(
    klaudiaAddressStore.subscribe,
    klaudiaAddressStore.getSnapshot,
  );
  const key = `risk:${risk.url} ${risk.rule}`;
  const wake = () => klaudiaAddressStore.wake(key);
  const ask = riskAsk(risk);
  const [armed, click] = useSecondClick(() => {
    if (ask === null) return;
    klaudiaAddressStore.rest(key, now);
    const done =
      onAddress?.({
        title: `Agreement point: ${riskName(risk)}`,
        prompt: withFeedback(ask),
      }) ?? Promise.resolve(false);
    void done.then((ok) => (ok ? undefined : wake()), wake);
  });
  // An open quiz is Faiq's to take: the row leads to it, and nothing is started.
  if (risk.case === "quiz" && risk.link) {
    return (
      <a data-k3-btn="action" href={risk.link} target="_blank" rel="noreferrer noopener">
        <ExternalLinkIcon />
        Take the quiz
      </a>
    );
  }
  // Where no thread can help the row only says how things stand.
  if (!onAddress || ask === null) return <span />;
  const left = (rests[key] ?? 0) - now;
  return (
    <K3Button
      kind="action"
      data-k3-address
      armed={armed}
      aria-label={`Address the risk: ${riskName(risk)}`}
      disabled={left > 0}
      onClick={click}
    >
      {left > 0 ? <TimerIcon /> : <BotIcon />}
      {left > 0
        ? `${Math.min(ADDRESS_REST_MS / 60_000, Math.ceil(left / 60_000))} min`
        : armed
          ? "Click again"
          : "Address it"}
    </K3Button>
  );
}

const cost = (value: number) => `−${value.toFixed(2)}`;
const points = (value: number) => `−${Number(value.toFixed(2))} SP`;
/** What a row is worth: points of the rules score, or Sprint Points of output. */
const worth = (risk: KlaudiaRisk) =>
  risk.cost ? cost(risk.cost) : risk.points ? points(risk.points) : "";

/** The agreements half: what could cost a point, by agreement, with what each is worth. */
function Risks({
  risks,
  now,
  onAddress,
}: {
  risks: readonly KlaudiaRisk[];
  now: number;
  onAddress: OnAddress;
}) {
  const [chosen, setChosen] = useState<string | null>(null);
  const rules = [...new Set(risks.map((risk) => risk.rule))];
  const rule = chosen !== null && rules.includes(chosen) ? chosen : null;
  const shown = rule === null ? risks : risks.filter((risk) => risk.rule === rule);
  const total = risks.reduce((sum, risk) => sum + (risk.cost ?? 0), 0);
  const output = risks.reduce((sum, risk) => sum + (risk.points ?? 0), 0);
  return (
    <section data-k3-pull-pane aria-label="Agreements">
      <header>
        <h3 data-k3-pull-head>Agreements</h3>
        <div data-k3-pull-tabs role="tablist" aria-label="Agreements">
          <button
            type="button"
            role="tab"
            aria-selected={rule === null}
            onClick={() => setChosen(null)}
          >
            All <b>{risks.length}</b>
          </button>
          {rules.map((name) => (
            <button
              key={name}
              type="button"
              role="tab"
              aria-selected={rule === name}
              onClick={() => setChosen(name)}
            >
              {name} <b>{risks.filter((risk) => risk.rule === name).length}</b>
            </button>
          ))}
        </div>
        {total > 0 || output > 0 ? (
          <span data-k3-pull-head data-k3-risk-total>
            At risk{" "}
            <b>
              {[total > 0 ? `${cost(total)} rules` : "", output > 0 ? points(output) : ""]
                .filter(Boolean)
                .join(" · ")}
            </b>
          </span>
        ) : null}
      </header>
      {shown.length === 0 ? (
        <p className="text-sm text-muted-foreground">Nothing could cost an agreement point.</p>
      ) : (
        <ul>
          {shown.map((risk) => (
            <li key={`${risk.url} ${risk.rule} ${risk.text}`} data-k3-pull data-tone="wait">
              <span data-k3-pull-icon>
                <RiskIcon rule={risk.rule} />
              </span>
              <a data-k3-ref href={risk.url} target="_blank" rel="noreferrer noopener">
                {riskName(risk)}
              </a>
              <span data-k3-pull-text className="flex min-w-0 flex-col">
                <span>
                  <strong>{risk.rule}</strong>
                  <span>: {risk.text}</span>
                </span>
                {risk.kind === "ticket" ? <small>{risk.ref}</small> : null}
              </span>
              <RiskAction risk={risk} now={now} onAddress={onAddress} />
              <span data-k3-risk-cost>{worth(risk)}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export function KlaudiaPulls({
  threads,
  onAddress,
}: {
  readonly threads: readonly PullThread[];
  /** Starts a new thread on a pull request; without it only the nudge is offered. */
  readonly onAddress?: OnAddress;
}) {
  const { status, message, data } = useSyncExternalStore(
    klaudiaPullsStore.subscribe,
    klaudiaPullsStore.getSnapshot,
  );
  const worktrees = useSyncExternalStore(
    klaudiaWorktreesStore.subscribe,
    klaudiaWorktreesStore.getSnapshot,
  );
  const [chosen, setChosen] = useState<PullTab | null>(null);
  if (!data?.report) {
    return (
      <Empty>
        <EmptyHeader>
          <EmptyTitle>
            {status === "unreachable" ? "The Klaudia service is not answering" : "No list yet"}
          </EmptyTitle>
          <EmptyDescription>
            {status === "unreachable" ? message : "The open pull requests check runs every minute."}
          </EmptyDescription>
        </EmptyHeader>
      </Empty>
    );
  }
  // The worktree store's clock ticks every five seconds, which is what the rests count on.
  const now = worktrees.now;
  const lines = pullLines(data.pulls, threads, worktrees.data?.slots ?? null, data.time, now);
  const count = (tab: PullTab) => lines.filter((line) => inTab(line, tab)).length;
  // Until a tab is picked: what needs Faiq, or everything when nothing does.
  const tab = chosen ?? (count("me") > 0 ? "me" : "all");
  const shown = lines.filter((line) => inTab(line, tab));
  return (
    <div data-k3-pulls className="flex min-h-0 flex-1 flex-col gap-3 px-6 pb-6">
      <section data-k3-pull-pane aria-label="Pull requests">
        <header>
          <h3 data-k3-pull-head>Pull requests</h3>
          <div data-k3-pull-tabs role="tablist" aria-label="Pull requests">
            {PULL_TABS.map((entry) => (
              <button
                key={entry.tab}
                type="button"
                role="tab"
                aria-selected={tab === entry.tab}
                onClick={() => setChosen(entry.tab)}
              >
                {entry.label} <b>{count(entry.tab)}</b>
              </button>
            ))}
          </div>
        </header>
        {shown.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            {tab === "me" ? "Nothing needs you." : "None in this state."}
          </p>
        ) : (
          <ul>
            {shown.map((line) => (
              <Line key={line.pull.url} line={line} now={now} onAddress={onAddress} />
            ))}
          </ul>
        )}
      </section>
      <Risks risks={data.risks ?? []} now={now} onAddress={onAddress} />
    </div>
  );
}
