import { describe, expect, it, vi } from "vite-plus/test";
import { page } from "vite-plus/test/browser";

import "../index.css";

import { render, stubGlobal } from "../../test/render";
import type { KlaudiaWorktree } from "./klaudiaPanel";
import {
  KlaudiaWorktrees,
  useKlaudiaWorktreesSummary,
  type WorktreeThread,
} from "./KlaudiaWorktrees";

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
];
const opened: string[] = [];

function Harness() {
  return (
    <div className="flex h-dvh flex-col">
      <p>{useKlaudiaWorktreesSummary()}</p>
      <KlaudiaWorktrees threads={threads} onOpenThread={(found) => opened.push(found.id)} />
    </div>
  );
}

describe("KlaudiaWorktrees", () => {
  it("shows each slot's state, its links, and what is left of the machine", async () => {
    // As wide as the overlay, so the rack and the panel sit side by side.
    await page.viewport(1100, 800);
    vi.setSystemTime(NOW);
    using _fetch = stubGlobal("fetch", () =>
      Promise.resolve(
        new Response(
          JSON.stringify({
            total: 20,
            used: 3,
            slots: [
              slot({}),
              slot({
                slug: "bulk-stale-row-retry",
                slot: 4,
                branch: "CU-1amx919vc1v-bulk-retry",
                ticket: "1amx919vc1v",
                be_up: false,
                fe_up: false,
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
            memory: {
              total: 130 * 1024 ** 3,
              available: 67 * 1024 ** 3,
              swap_total: 8,
              swap_free: 0,
            },
            disk_free_gb: 20,
            min_free_gb: 35,
          }),
          { headers: { "Content-Type": "application/json" } },
        ),
      ),
    );
    await using screen = await render(<Harness />);
    using _clock = { [Symbol.dispose]: () => void vi.useRealTimers() };

    await expect
      .element(
        screen.getByText(
          "3 of 20 slots taken · memory 67 of 130 GB free · swap 100% used · disk 20 GB free",
        ),
      )
      .toBeVisible();
    // The slot whose stack is short for three hours is the one that needs a look first.
    const detail = screen.getByRole("region", { name: "Slot 6" });
    await expect.element(detail.getByText("Degraded · 3 h")).toBeVisible();
    await expect.element(detail.getByText("0 of 3")).toBeVisible();
    await expect.element(detail.getByText("none linked")).toBeVisible();
    await expect.element(screen.getByText("Swap is 100% used.")).toBeVisible();
    await expect.element(screen.getByText("Only 20 GB of disk is free.")).toBeVisible();

    // Picking a slot shows it instead: its servers, its ticket, and the thread working in it,
    // the latest one naming the ticket.
    await screen.getByRole("button", { name: "Slot 7: letter-favorites, Running" }).click();
    const running = screen.getByRole("region", { name: "Slot 7" });
    await expect.element(running.getByText("on · 16075")).toBeVisible();
    await expect
      .element(running.getByRole("link", { name: "Admin" }))
      .toHaveAttribute("href", "http://localhost:16075");
    await expect
      .element(running.getByRole("link", { name: "Ticket" }))
      .toHaveAttribute("href", "https://app.clickup.com/t/1amx919wwp2");
    await running.getByRole("button", { name: "Open thread" }).click();

    // The parked one leads to the thread on its branch.
    await screen.getByRole("button", { name: "Slot 4: bulk-stale-row-retry, Parked" }).click();
    const parked = screen.getByRole("region", { name: "Slot 4" });
    await expect.element(parked.getByText("Bulk retry")).toBeVisible();
    await parked.getByRole("button", { name: "Open thread" }).click();
    expect(opened).toEqual(["favorites", "retry"]);

    if (import.meta.env.VITE_K3_SCREENSHOT) {
      await page.screenshot({ path: import.meta.env.VITE_K3_SCREENSHOT });
    }
  });
});
