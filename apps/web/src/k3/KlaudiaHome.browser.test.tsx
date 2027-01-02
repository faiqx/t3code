import { describe, expect, it, vi } from "vite-plus/test";
import { page } from "vite-plus/test/browser";

import "../index.css";

import { render, stubGlobal } from "../../test/render";
import { klaudiaAddressStore } from "./klaudiaAddressStore";
import type { KlaudiaView } from "./klaudiaChatStore";
import { KlaudiaHome } from "./KlaudiaHome";
import type { HomeThread } from "./klaudiaHome.logic";

// 10:58 local time on a Wednesday morning.
const NOW = new Date(2026, 11, 30, 10, 58).getTime();
const ago = (minutes: number) => new Date(NOW - minutes * 60_000).toISOString();

const thread = (id: string, title: string, overrides: Partial<HomeThread>): HomeThread => ({
  environmentId: "env-1",
  id,
  title,
  branch: null,
  worktreePath: null,
  updatedAt: ago(1),
  archivedAt: null,
  deletedAt: null,
  hasPendingApprovals: false,
  hasPendingUserInput: false,
  hasActionableProposedPlan: false,
  latestRun: null,
  runtime: null,
  ...overrides,
});
const run = (status: string, startedMinutesAgo: number, completedMinutesAgo: number | null) => ({
  status,
  requestedAt: ago(startedMinutesAgo),
  startedAt: ago(startedMinutesAgo),
  completedAt: completedMinutesAgo === null ? null : ago(completedMinutesAgo),
});
const working = { status: "running" };

const threads = [
  thread("core", "Klaudia-Kontrol", { latestRun: run("running", 1, null), runtime: working }),
  thread("favorites", "CU-1amx919wwp2 Letter favorites", {
    branch: "CU-1amx919wwp2-letter-favorites",
    latestRun: run("running", 41, null),
    runtime: working,
    runningSubagentCount: 2,
  }),
  thread("setup", "Setup Redesign", {
    hasPendingApprovals: true,
    latestRun: run("running", 12, null),
    runtime: working,
  }),
  // Its agents are out: the app reports it idle, and it still counts as at work.
  thread("picker", "Cherry-Picker", {
    latestRun: run("waiting", 30, null),
    runtime: { status: "idle" },
    holdsBackgroundWork: true,
    backgroundAgents: 3,
  }),
  thread("build", "#100133 build agent", {
    latestRun: run("failed", 120, 104),
    runtime: { status: "idle", lastErrorClass: "usage_limit" },
  }),
  thread("done", "Finished this morning", { latestRun: run("completed", 200, 180) }),
  thread("old", "Archived and running", {
    archivedAt: ago(5),
    latestRun: run("running", 3, null),
    runtime: working,
  }),
];

const text = (value: string) => ({
  bullet: false,
  indent: false,
  parts: [{ kind: "text", text: value }],
});
const pull = (label: string) => ({
  bullet: false,
  indent: true,
  parts: [{ kind: "link", text: label, href: "https://github.com/noscai/x/pull/1" }],
});
const note = (id: string, minutes: number, source: string, summary: string, lines: unknown[]) => ({
  id,
  time: ago(minutes),
  source,
  sourceLabel: source,
  summary,
  lines,
  unread: minutes < 60,
});
const BODIES: Record<string, unknown> = {
  "/api/notifications": {
    unread: 2,
    error: null,
    notifications: [
      note("4", 7, "open-prs", "3 open: approved, ready to merge, checks failing", [
        text("Open PRs, Wed 30 Dec, 10:51: you have 3 open."),
        text("Approved, ready to merge:"),
        pull("clinic-os#11857"),
        pull("clinic-os-admin#12537"),
        text("Checks failing:"),
        pull("clinic-os#11843"),
      ]),
      note(
        "3",
        40,
        "bug-clock",
        "No pick PR open yet, 5h28 left (due 16:26); the cron's attempt ended",
        [text("Bug clock, 10:18 WIB:")],
      ),
      note(
        "2",
        163,
        "on-call",
        "You are on call today (2026-12-30), and the morning pre-sweep is done.",
        [
          text(
            "Hi Faiq, Klaudia here. You are on call today (2026-12-30), and the morning pre-sweep is done.",
          ),
        ],
      ),
      note("1", 500, "bug-clock", "Picked into staging: clinic-os#11777", [text("Bug clock")]),
    ],
  },
  "/api/schedules": {
    now: new Date(NOW).toISOString(),
    schedules: [
      {
        unit: "klaudia-pr-review",
        title: "Review sweep",
        state: "running",
        next: null,
        started: ago(57),
        finished: null,
        failed: false,
        result: null,
        lastLine: null,
      },
      {
        unit: "klaudia-open-prs",
        title: "Open pull requests",
        state: "waiting",
        next: new Date(2026, 11, 30, 12, 0).toISOString(),
        started: null,
        finished: ago(7),
        failed: false,
        result: "success",
        lastLine: null,
      },
    ],
  },
  "/api/pulls": {
    time: new Date(NOW - 7 * 60_000).toISOString(),
    report: { title: "5 open pull requests", groups: [] },
    risks: [
      {
        kind: "ticket",
        ref: "Remove unused packages",
        url: "https://app.clickup.com/t/869bc8n4v",
        rule: "Tasks pointed",
        case: "points",
        text: "at work with no Sprint Points",
      },
    ],
    pulls: [
      {
        group: "ready",
        ref: "clinic-os#11857",
        url: "u",
        title: "t",
        since: new Date(NOW - 9 * 3_600_000).toISOString(),
        reviewers: ["ramaardanaa"],
      },
      {
        group: "ready",
        ref: "clinic-os-admin#12537",
        url: "u",
        title: "t",
        since: new Date(NOW - 9 * 3_600_000).toISOString(),
        reviewers: [],
      },
      {
        group: "ci",
        ref: "clinic-os#11843",
        url: "u",
        title: "t",
        since: new Date(NOW - 9 * 3_600_000).toISOString(),
        reviewers: [],
        branch: "fix/lab-copies",
        checks: ["Lint"],
        key: "clinic-os#11843@abc:ci",
        streak: 3,
        asked: null,
      },
      // Handed to its thread ten minutes ago, and one the check has seen only once: neither
      // is Faiq's yet.
      {
        group: "ci",
        ref: "clinic-os-admin#12709",
        url: "u2",
        title: "t",
        since: new Date(NOW - 9 * 3_600_000).toISOString(),
        reviewers: [],
        key: "clinic-os-admin#12709@abc:ci",
        streak: 2,
        asked: {
          thread: "t7",
          title: "Email replay",
          time: new Date(NOW - 10 * 60_000).toISOString(),
        },
      },
      {
        group: "review",
        ref: "clinic-os-admin#12701",
        url: "u3",
        title: "t",
        since: new Date(NOW - 9 * 3_600_000).toISOString(),
        reviewers: ["ramaardanaa"],
        key: "clinic-os-admin#12701@abc:review:1",
        streak: 1,
        asked: null,
      },
      // Nudged four hours ago and still unreviewed; the second was nudged an hour ago.
      {
        group: "waiting",
        ref: "clinic-os#11916",
        url: "https://github.com/noscai/clinic-os/pull/11916",
        title: "t",
        since: new Date(NOW - 8 * 3_600_000).toISOString(),
        reviewers: [],
        requested: ["ramaardanaa"],
        nudged: {
          time: new Date(NOW - 4 * 3_600_000).toISOString(),
          logins: ["ramaardanaa"],
          count: 1,
        },
      },
      {
        group: "waiting",
        ref: "clinic-os#11926",
        url: "https://github.com/noscai/clinic-os/pull/11926",
        title: "t",
        since: new Date(NOW - 5 * 3_600_000).toISOString(),
        reviewers: [],
        requested: ["ramaardanaa"],
        nudged: {
          time: new Date(NOW - 3_600_000).toISOString(),
          logins: ["ramaardanaa"],
          count: 1,
        },
      },
      // Addressed three hours ago and nobody came back; the other one only twenty minutes ago.
      {
        group: "recheck",
        ref: "clinic-os#11899",
        url: "u",
        title: "t",
        since: new Date(NOW - 3 * 3_600_000).toISOString(),
        reviewers: ["ramaardanaa"],
        back: [{ login: "ramaardanaa", how: "look" }],
      },
      {
        group: "recheck",
        ref: "clinic-os#11900",
        url: "u",
        title: "t",
        since: new Date(NOW - 20 * 60_000).toISOString(),
        reviewers: ["ericjchang"],
        back: [{ login: "ericjchang", how: "look" }],
      },
    ],
  },
  "/api/kpi": {
    time: "2027-01-01T17:49:33+07:00",
    month: "Jan 2027",
    sprints: [20],
    grade: "B",
    output: 143,
    rules: 89.2,
    agreements: [
      { key: "bug_clock", name: "Bugs in time", value: 76, loss: 6.2, tone: "bad" },
      { key: "clio", name: "Quiz before merge", value: 92, loss: 2.3, tone: "mid" },
      { key: "pointed", name: "Tasks pointed", value: 83, loss: 1.3, tone: "mid" },
      { key: "reviews_given", name: "Reviews given", value: 93, loss: 0.8, tone: "mid" },
      { key: "reviewed", name: "Reviewed by a person", value: 97, loss: 0.3, tone: "ok" },
      { key: "trace", name: "Ticket in the PR", value: 100, loss: 0, tone: "ok" },
      { key: "hubstaff", name: "Hubstaff", value: 100, loss: 0, tone: "ok" },
    ],
  },
  "/api/worktrees": {
    total: 20,
    used: 2,
    slots: [
      {
        slug: "letter-favorites",
        slot: 7,
        created: ago(600),
        exists: true,
        branch: "CU-1amx919wwp2-letter-favorites",
        ticket: "1amx919wwp2",
        containers_up: 3,
        containers_want: 3,
        be_port: 16074,
        fe_port: 16075,
        be_up: true,
        fe_up: true,
      },
      {
        slug: "p3320-rank",
        slot: 6,
        created: ago(900),
        exists: true,
        branch: "p3320",
        ticket: null,
        containers_up: 0,
        containers_want: 3,
        be_port: 16064,
        fe_port: 16065,
        be_up: false,
        fe_up: false,
      },
    ],
    memory: { total: 130 * 1024 ** 3, available: 67 * 1024 ** 3, swap_total: 0, swap_free: 0 },
    disk_free_gb: 293,
    min_free_gb: 35,
  },
};

describe("KlaudiaHome", () => {
  it("says what needs Faiq, lists the sessions in order and leads to each thing", async () => {
    await page.viewport(1024, 900);
    vi.setSystemTime(NOW);
    klaudiaAddressStore.clear();
    using _fetch = stubGlobal("fetch", (input: RequestInfo | URL) => {
      const path = new URL(String(input)).pathname;
      return Promise.resolve(
        new Response(JSON.stringify(BODIES[path] ?? {}), {
          status: path in BODIES ? 200 : 404,
          headers: { "Content-Type": "application/json" },
        }),
      );
    });
    const threadsOpened: string[] = [];
    const viewsOpened: KlaudiaView[] = [];
    const addressed: string[] = [];
    const titles: string[] = [];
    const told: { id: string; text: string }[] = [];
    await using screen = await render(
      <div className="flex h-dvh flex-col">
        <KlaudiaHome
          threads={threads}
          onOpenThread={(found) => threadsOpened.push(found.id)}
          onOpenView={(view) => viewsOpened.push(view)}
          onAddress={(request) => {
            addressed.push(request.prompt);
            titles.push(request.title);
            return Promise.resolve(true);
          }}
          onTell={(id, text) => {
            told.push({ id, text });
            return Promise.resolve(true);
          }}
        />
      </div>,
    );
    using _clock = { [Symbol.dispose]: () => void vi.useRealTimers() };

    // A failed session, a bug deadline: the worst thing decides her face.
    await expect
      .element(screen.getByRole("img", { name: "Klaudia: something is wrong" }))
      .toBeVisible();
    await expect
      .element(screen.getByRole("heading", { name: "Morning, Faiq. 10 things need you." }))
      .toBeVisible();
    await expect.element(screen.getByText("Everything else is moving on its own.")).toBeVisible();

    const needs = screen.getByRole("list", { name: "Needs you" });
    await expect.element(needs.getByText("A session is waiting for your answer")).toBeVisible();
    await expect.element(needs.getByText("Setup Redesign needs an approval")).toBeVisible();
    await expect.element(needs.getByText("#100133 build agent: usage limit")).toBeVisible();
    await expect.element(needs.getByText("Bug deadline at 16:26")).toBeVisible();
    await expect.element(needs.getByText("You are on call today")).toBeVisible();
    await expect.element(needs.getByText("clinic-os#11857 and 1 more · as of 10:51")).toBeVisible();
    await expect.element(needs.getByText("slot 6 p3320-rank")).toBeVisible();

    // Waiting first, then at work with the longest first, then the failed one; the finished
    // and the archived thread get no row.
    const sessions = screen.getByRole("region", { name: "Sessions" });
    const rows = sessions.getByRole("button").elements();
    expect(rows.map((row) => row.getAttribute("aria-label"))).toEqual([
      "Open Setup Redesign",
      "Open CU-1amx919wwp2 Letter favorites",
      "Open Cherry-Picker",
      "Open Klaudia-Kontrol",
      "Open #100133 build agent",
    ]);
    await expect.element(sessions.getByText("2 agents · slot 7")).toBeVisible();
    await expect.element(sessions.getByText("41 min")).toBeVisible();
    await expect.element(sessions.getByText("3 agents", { exact: true })).toBeVisible();

    await expect
      .element(screen.getByRole("region", { name: "Slot 6" }).getByText("Degraded · 15 h"))
      .toBeVisible();

    await needs.getByText("A session is waiting for your answer").click();
    await sessions.getByRole("button", { name: "Open Klaudia-Kontrol" }).click();
    await needs.getByText("Bug deadline at 16:26").click();
    // The schedules and the inbox have their own views; the dashboard no longer repeats them.
    expect(screen.container.querySelector('[aria-label="Automation"]')).toBeNull();
    expect(screen.container.querySelector('[aria-label="Inbox"]')).toBeNull();
    await expect.element(sessions.getByRole("term").filter({ hasText: /^running$/ })).toBeVisible();
    expect(threadsOpened).toEqual(["setup", "core"]);
    expect(viewsOpened).toEqual(["inbox"]);

    // What a new thread can deal with carries its own request; a waiting session does not.
    await expect.element(screen.getByRole("button", { name: /^Follow up:/ })).toHaveLength(6);
    const degraded = screen.getByRole("button", { name: "Follow up: A worktree is degraded" });
    // The click only opens the list of where it can go; picking one sends it.
    await degraded.click();
    expect(addressed).toHaveLength(0);
    const where = page.getByRole("dialog", { name: "Where to follow up: A worktree is degraded" });
    await expect.element(where.getByRole("button", { name: /Setup Redesign/ })).toBeDisabled();
    await where.getByRole("button", { name: "New thread" }).click();
    expect(addressed).toHaveLength(1);
    expect(titles).toEqual(["A worktree is degraded"]);
    expect(addressed[0]).toContain(
      "- slot 6 p3320-rank (stack 0 of 3 up): no thread is linked to it",
    );
    expect(addressed[0]).toContain("Tear nothing down without my go");
    // Every request ends by asking for what got in the way, sent to Klaudia-Kontrol.
    expect(addressed[0]).toContain("If nothing got in your way, send nothing.");
    // Then the button rests for ten minutes, so a second click starts nothing.
    await expect.element(degraded).toBeDisabled();
    await expect.element(degraded).toHaveTextContent("10 min");

    await expect.element(needs.getByText("clinic-os#11916 · 1 nudged")).toBeVisible();
    await expect
      .element(screen.getByRole("button", { name: "Nudge: Waiting for review" }))
      .toBeVisible();
    // Only the pull request no thread took is left; the one handed over and the one seen once are not.
    await expect.element(needs.getByText("clinic-os#11843 · 1 with no thread")).toBeVisible();
    await expect.element(needs.getByText(/Review.? to address/)).not.toBeInTheDocument();
    // Sent to a thread that exists instead, found by typing part of its name.
    await screen.getByRole("button", { name: "Follow up: Approved and ready to merge" }).click();
    const ready = page.getByRole("dialog", {
      name: "Where to follow up: Approved and ready to merge",
    });
    await ready.getByRole("textbox", { name: "Find a thread" }).fill("cherry");
    await expect
      .element(ready.getByRole("button", { name: /Klaudia-Kontrol/ }))
      .not.toBeInTheDocument();
    await ready.getByRole("button", { name: /Cherry-Picker/ }).click();
    expect(told).toHaveLength(1);
    expect(told[0]?.id).toBe("picker");
    expect(told[0]?.text).toContain("Nudge nobody");
    expect(addressed).toHaveLength(1);
    // Only the one that has waited more than two hours is chased, with its reviewer named.
    await expect.element(needs.getByText("Waiting for a re-check")).toBeVisible();
    await expect.element(needs.getByText("Failing CI to address")).toBeVisible();
    // The reviewers are asked back by the fixed nudge, not by a new thread.
    await expect
      .element(screen.getByRole("button", { name: "Nudge: Waiting for a re-check" }))
      .toBeVisible();

    await expect.element(needs.getByText("Agreement points at risk")).toBeVisible();
    await expect
      .element(screen.getByRole("button", { name: "Follow up: Agreement points at risk" }))
      .toBeVisible();
    await expect.element(needs.getByText("Tasks pointed: 869bc8n4v")).toBeVisible();
    const month = screen.getByRole("region", { name: "This month" });
    await expect.element(month.getByText("Jan 2027 · Sprint 20 · 17:49")).toBeVisible();
    await expect.element(month.getByText("Bugs in time")).toBeVisible();
    await expect.element(month.getByText("−6.2")).toBeVisible();
    if (import.meta.env.VITE_K3_SCREENSHOT) {
      await page.screenshot({ path: import.meta.env.VITE_K3_SCREENSHOT });
    }
  });
});
