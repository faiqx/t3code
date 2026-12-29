import { describe, expect, it, vi } from "vite-plus/test";
import { page } from "vite-plus/test/browser";

import "../index.css";

import { render, stubGlobal } from "../../test/render";
import type { KlaudiaSchedule } from "./klaudiaPanel";
import { KlaudiaSchedules, useKlaudiaSchedulesSummary } from "./KlaudiaSchedules";

// A fixed moment, so "in 28 min" does not depend on when the test runs.
const NOW = Date.parse("2026-12-29T14:37:00.000Z");
const at = (minutes: number) => new Date(NOW + minutes * 60_000).toISOString();

const json = (body: unknown) =>
  Promise.resolve(
    new Response(JSON.stringify(body), { headers: { "Content-Type": "application/json" } }),
  );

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

function Harness() {
  return (
    <div className="flex h-dvh flex-col">
      <p>{useKlaudiaSchedulesSummary()}</p>
      <KlaudiaSchedules />
    </div>
  );
}

describe("KlaudiaSchedules", () => {
  it("lists the schedules, shows a log, and runs one only on the second click", async () => {
    const schedules: KlaudiaSchedule[] = [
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
    const actions: string[] = [];
    vi.setSystemTime(NOW);
    using _clock = { [Symbol.dispose]: () => void vi.useRealTimers() };
    // The panel service, answered here: the page only ever talks to it through fetch.
    using _fetch = stubGlobal("fetch", (url: string, init?: RequestInit) => {
      const path = new URL(url).pathname;
      if (init?.method === "POST") {
        const [, , , unit, action] = path.split("/");
        actions.push(`${action} ${decodeURIComponent(unit ?? "")}`);
        return json({ ok: true });
      }
      if (path.endsWith("/log")) {
        return json({
          file: "noscai-pr-review-2026-12-29.log",
          lines: ["=== sweep started", "POSTED clinic-os-admin#12567 | 1 blocker(s)"],
        });
      }
      return json({ now: "", schedules });
    });
    await page.viewport(1280, 720);
    await using screen = await render(<Harness />);

    await expect.element(screen.getByText("4 schedules · 1 running · 1 paused")).toBeVisible();
    await expect.element(screen.getByText("Last run failed")).toBeVisible();
    await expect.element(screen.getByText("Not scheduled")).toBeVisible();
    await expect.element(screen.getByText("running for 12 min")).toBeVisible();

    await screen.getByRole("button", { name: "Log" }).first().click();
    await expect.element(screen.getByText(/POSTED clinic-os-admin#12567/)).toBeVisible();

    const run = screen.getByRole("button", { name: "Run now" }).first();
    await run.click();
    expect(actions).toEqual([]);
    await screen.getByRole("button", { name: "Click again to run" }).click();
    await expect.poll(() => actions).toEqual(["run klaudia-pr-review.timer"]);

    await screen.getByRole("button", { name: "Resume" }).click();
    await expect.poll(() => actions.at(-1)).toBe("resume klaudia-standup.timer");

    if (import.meta.env.VITE_K3_SCREENSHOT) {
      await page.screenshot({ path: import.meta.env.VITE_K3_SCREENSHOT });
    }
  });
});
