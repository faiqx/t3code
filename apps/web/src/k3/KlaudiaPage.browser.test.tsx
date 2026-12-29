import { describe, expect, it, vi } from "vite-plus/test";
import { page } from "vite-plus/test/browser";

import "../index.css";

import { render } from "../../test/render";
import type { KlaudiaSchedule } from "./klaudiaPanel";
import { KlaudiaPage } from "./KlaudiaPage";

const panel = vi.hoisted(() => ({
  schedules: [] as KlaudiaSchedule[],
  actions: [] as string[],
}));
vi.mock("./klaudiaPanel", () => ({
  fetchKlaudiaSchedules: async () => ({ now: "", schedules: panel.schedules }),
  fetchKlaudiaScheduleLog: async (unit: string) => ({
    file: "noscai-pr-review-2026-12-29.log",
    lines: [`first line of ${unit}`, "POSTED clinic-os-admin#12567 | 1 blocker(s)"],
  }),
  sendKlaudiaScheduleAction: async (unit: string, action: string) => {
    panel.actions.push(`${action} ${unit}`);
    return { ok: true };
  },
}));

const at = (minutes: number) => new Date(Date.now() + minutes * 60_000).toISOString();

function schedule(overrides: Partial<KlaudiaSchedule>): KlaudiaSchedule {
  return {
    unit: "klaudia-pr-review.timer",
    title: "Review sweep",
    state: "waiting",
    next: at(28),
    started: at(-150),
    finished: at(-52),
    failed: false,
    result: "success",
    lastLine: "=== done, 10 review(s), 12 of 35 handled",
    ...overrides,
  };
}

describe("KlaudiaPage", () => {
  it("lists the schedules, shows a log, and runs one only on the second click", async () => {
    panel.schedules = [
      schedule({}),
      schedule({
        unit: "klaudia-bug-clock@picks.timer",
        title: "Bug clock: picks",
        state: "running",
        started: at(-12),
        finished: null,
        lastLine: "check (picks): 31 open bug(s)",
      }),
      schedule({
        unit: "klaudia-standup.timer",
        title: "Standup",
        state: "paused",
        next: null,
      }),
      schedule({
        unit: "klaudia-open-prs.timer",
        title: "Open pull requests report",
        failed: true,
        result: "exit-code",
        lastLine: "gh: could not reach api.github.com",
      }),
    ];
    await page.viewport(1280, 720);
    await using screen = await render(<KlaudiaPage />);

    await expect.element(screen.getByText("4 schedules · 1 running · 1 paused")).toBeVisible();
    await expect.element(screen.getByText("Last run failed")).toBeVisible();
    await expect.element(screen.getByText("Not scheduled")).toBeVisible();
    await expect.element(screen.getByText("running for 12 min")).toBeVisible();

    await screen.getByRole("button", { name: "Log" }).first().click();
    await expect.element(screen.getByText(/POSTED clinic-os-admin#12567/)).toBeVisible();

    const run = screen.getByRole("button", { name: "Run now" }).first();
    await run.click();
    expect(panel.actions).toEqual([]);
    await screen.getByRole("button", { name: "Click again to run" }).click();
    await expect.poll(() => panel.actions).toEqual(["run klaudia-pr-review.timer"]);

    await screen.getByRole("button", { name: "Resume" }).click();
    await expect.poll(() => panel.actions.at(-1)).toBe("resume klaudia-standup.timer");

    if (import.meta.env.VITE_K3_SCREENSHOT) {
      await page.screenshot({ path: import.meta.env.VITE_K3_SCREENSHOT });
    }
  });
});
