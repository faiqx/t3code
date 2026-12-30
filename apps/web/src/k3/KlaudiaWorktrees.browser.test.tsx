import { describe, expect, it } from "vite-plus/test";
import { page } from "vite-plus/test/browser";

import "../index.css";

import { render } from "../../test/render";
import type { KlaudiaWorktree, KlaudiaWorktrees } from "./klaudiaPanel";
import { KlaudiaRack, type WorktreeThread } from "./KlaudiaWorktrees";

const NOW = Date.parse("2026-12-29T14:37:00.000Z");

function slot(overrides: Partial<KlaudiaWorktree>): KlaudiaWorktree {
  return {
    slug: "letter-favorites",
    slot: 7,
    created: new Date(NOW - 3 * 3_600_000).toISOString(),
    exists: true,
    branch: "CU-1amx919wwp2-letter-favorites",
    ticket: "1amx919wwp2",
    containers_up: 3,
    containers_want: 3,
    be_port: 16074,
    fe_port: 16075,
    be_up: true,
    fe_up: true,
    ...overrides,
  };
}

const thread = (overrides: Partial<WorktreeThread>): WorktreeThread => ({
  environmentId: "env-1",
  id: "thread-1",
  title: "Some thread",
  branch: null,
  worktreePath: null,
  updatedAt: "2026-12-29T10:00:00.000Z",
  ...overrides,
});
// One thread names the running slot's ticket, an older one too; one sits on the parked
// slot's branch; nothing belongs to the degraded slot.
const threads = [
  thread({ id: "old", title: "CU-1amx919wwp2 first try", updatedAt: "2026-12-28T10:00:00.000Z" }),
  thread({ id: "favorites", title: "CU-1amx919wwp2 Letter favorites" }),
  thread({ id: "retry", title: "Bulk retry", branch: "CU-1amx919vc1v-bulk-retry" }),
  thread({ id: "runner", title: "Bug Runner", agentIds: ["agent-of-runner"] }),
];
const opened: string[] = [];
const asked: { title: string; prompt: string }[] = [];

const DATA: KlaudiaWorktrees = {
  total: 20,
  used: 5,
  slots: [
    slot({}),
    slot({
      slug: "bulk-stale-row-retry",
      slot: 4,
      branch: "CU-1amx919vc1v-bulk-retry",
      ticket: "1amx919vc1v",
      services_up: ["postgres", "timescaledb", "redis"],
      services_want: ["postgres", "timescaledb", "redis", "meilisearch"],
      be_up: false,
      fe_up: false,
    }),
    // No title, branch or folder names it: the thread whose agent made the worktree owns it.
    slot({
      slug: "ready-bugs-pick",
      slot: 9,
      branch: "cherry-pick/30-12-2026-main-ready-bugs",
      ticket: null,
      be_up: false,
      fe_up: false,
      thread_id: "agent-of-runner",
    }),
    slot({
      slug: "letter-lab-pick",
      slot: 10,
      branch: "cherry-pick/29-12-2026-staging-letter-lab",
      ticket: null,
      be_up: false,
      fe_up: false,
      started_by: "Bug clock",
    }),
    slot({
      slug: "p3320-rank",
      slot: 6,
      branch: "p3320",
      containers_up: 0,
      ticket: null,
      fe_up: false,
    }),
  ],
  memory: { total: 130 * 1024 ** 3, available: 67 * 1024 ** 3, swap_total: 8, swap_free: 0 },
  disk_free_gb: 20,
  min_free_gb: 35,
};

describe("KlaudiaRack", () => {
  it("shows each slot's state, and the picked slot's servers, links and thread", async () => {
    // As wide as the overlay, so the rack and the panel sit side by side.
    await page.viewport(1100, 800);
    await using screen = await render(
      <KlaudiaRack
        data={DATA}
        now={NOW}
        threads={threads}
        onOpenThread={(found) => opened.push(found.id)}
        onTeardown={async (request) => {
          asked.push(request);
          return true;
        }}
      />,
    );

    await expect.element(screen.getByText("swap 100%")).toBeVisible();
    await expect.element(screen.getByText("needs 35")).toBeVisible();
    await expect.element(screen.getByRole("term").filter({ hasText: /^Parked$/ })).toBeVisible();
    // The slot whose stack is short for three hours is the one that needs a look first.
    const detail = screen.getByRole("region", { name: "Slot 6" });
    await expect.element(detail.getByText("Degraded · 3 h")).toBeVisible();
    await expect.element(detail.getByText("0 of 3")).toBeVisible();
    await expect.element(detail.getByText("none linked")).toBeVisible();

    // Picking a slot shows it instead: its servers, its ticket, and the thread working in it,
    // the latest one naming the ticket.
    await screen.getByRole("button", { name: "Slot 7: letter-favorites, Running" }).click();
    const running = screen.getByRole("region", { name: "Slot 7" });
    await expect.element(running.getByText("both on")).toBeVisible();
    await expect
      .element(running.getByRole("link", { name: "Admin" }))
      .toHaveAttribute("href", "http://localhost:16075");
    await expect
      .element(running.getByRole("link", { name: "Ticket" }))
      .toHaveAttribute("href", "https://app.clickup.com/t/1amx919wwp2");
    await running.getByRole("button", { name: "Thread" }).click();

    // The parked one leads to the thread on its branch.
    await screen.getByRole("button", { name: "Slot 4: bulk-stale-row-retry, Parked" }).click();
    const parked = screen.getByRole("region", { name: "Slot 4" });
    await expect.element(parked.getByText("Bulk retry")).toBeVisible();
    await parked.getByRole("button", { name: "Thread" }).click();
    expect(opened).toEqual(["favorites", "retry"]);

    await screen.getByRole("button", { name: "Slot 9: ready-bugs-pick, Parked" }).click();
    await expect
      .element(screen.getByRole("region", { name: "Slot 9" }).getByText("Bug Runner"))
      .toBeVisible();
    await screen.getByRole("button", { name: "Slot 10: letter-lab-pick, Parked" }).click();
    await expect
      .element(
        screen.getByRole("region", { name: "Slot 10" }).getByText("none · started by Bug clock"),
      )
      .toBeVisible();

    if (import.meta.env.VITE_K3_SCREENSHOT) {
      await page.screenshot({ path: import.meta.env.VITE_K3_SCREENSHOT });
    }

    // The trash button removes nothing itself: after a confirmation it asks Klaudia, naming
    // the slot and what is known of its thread.
    await screen.getByRole("button", { name: "Tear down slot 10" }).click();
    await expect.element(screen.getByText("Tear down slot 10?")).toBeVisible();
    await screen.getByRole("button", { name: "Ask Klaudia" }).click();
    expect(asked.map((request) => request.title)).toEqual(["Tear down slot 10 (letter-lab-pick)"]);
    expect(asked[0]?.prompt).toContain("wt rm letter-lab-pick");
    expect(asked[0]?.prompt).toContain("it was started by Bug clock");
  });
});
