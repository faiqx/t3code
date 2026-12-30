import type { ScopedThreadRef } from "@t3tools/contracts/environment";
import { describe, expect, it, vi } from "vite-plus/test";
import { page } from "vite-plus/test/browser";

import "../index.css";

import { render, stubGlobal } from "../../test/render";
import { klaudiaChatStore } from "./klaudiaChatStore";
import { KlaudiaFloat } from "./KlaudiaFloat";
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

describe("KlaudiaFloat", () => {
  it("shows the short dashboard as a box in the corner and folds away", async () => {
    await page.viewport(900, 600);
    vi.setSystemTime(NOW);
    klaudiaChatStore.setThread({ environmentId: "env-1", threadId: "core" } as ScopedThreadRef);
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
    await using screen = await render(
      <KlaudiaFloat
        threads={threads}
        canPin
        onPin={() => undefined}
        onKlaudiaThread={false}
        onOpenThread={(found) => threadsOpened.push(found.id)}
      />,
    );
    using _clock = { [Symbol.dispose]: () => void vi.useRealTimers() };

    // The worktree slots are the dashboard's, so the degraded slot is not counted here.
    const box = screen.getByRole("region", { name: "Klaudia: 7 things need you" });
    await expect.element(box).toBeVisible();
    await expect
      .element(box.getByRole("heading", { name: "Seven things need you." }))
      .toBeVisible();
    await expect.element(box.getByText("something is wrong")).toBeVisible();
    await expect.element(box.getByText(/3 running · 1 waiting · 1 stopped/)).toBeVisible();
    // Four rows at most; the rest are behind "and 3 more", on the dashboard.
    const needs = box.getByRole("list", { name: "Needs you" });
    await expect.element(needs.getByRole("listitem")).toHaveLength(4);
    await expect.element(needs.getByText("Bug deadline at 16:26")).toBeVisible();
    if (import.meta.env.VITE_K3_SCREENSHOT) {
      await page.screenshot({ path: import.meta.env.VITE_K3_SCREENSHOT });
    }
    await needs.getByText("A session is waiting for your answer").click();
    expect(threadsOpened).toEqual(["setup"]);
    await box.getByRole("button", { name: "and 3 more" }).click();
    expect(klaudiaChatStore.getSnapshot()).toMatchObject({ open: true, view: "home" });
    await box.getByRole("button", { name: "Klaudia's inbox, 2 unread" }).click();
    expect(klaudiaChatStore.getSnapshot()).toMatchObject({ open: true, view: "inbox" });
    await box.getByRole("button", { name: "Chat", exact: true }).click();
    expect(klaudiaChatStore.getSnapshot()).toMatchObject({ open: true, view: "chat" });

    // Folded away it is her face and the count; a click brings the box back.
    await box.getByRole("button", { name: "Fold Klaudia away" }).click();
    await expect.element(box).not.toBeInTheDocument();
    await screen.getByRole("button", { name: "Klaudia: 7 things need you" }).click();
    await expect.element(box).toBeVisible();

    klaudiaChatStore.setThread(null);
  });
});
