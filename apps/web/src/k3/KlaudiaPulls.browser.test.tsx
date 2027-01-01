import { describe, expect, it, vi } from "vite-plus/test";
import { page } from "vite-plus/test/browser";

import "../index.css";

import { render, stubGlobal } from "../../test/render";
import { klaudiaAddressStore } from "./klaudiaAddressStore";
import type { KlaudiaPull } from "./klaudiaPanel";
import { KlaudiaPulls } from "./KlaudiaPulls";

// 21:40 local time.
const NOW = new Date(2026, 11, 30, 21, 40).getTime();
const ago = (minutes: number) => new Date(NOW - minutes * 60_000).toISOString();

const pull = (
  group: KlaudiaPull["group"],
  ref: string,
  title: string,
  overrides: Partial<KlaudiaPull>,
): KlaudiaPull => ({
  group,
  ref,
  url: `https://github.com/noscai/${ref.replace("#", "/pull/")}`,
  title,
  since: ago(300),
  reviewers: [],
  checks: [],
  streak: 3,
  requested: ["ramaardanaa"],
  ...overrides,
});

const BODIES: Record<string, unknown> = {
  "/api/pulls": {
    time: ago(10),
    report: { title: "9 open pull requests", groups: [] },
    risks: [
      {
        kind: "pull",
        ref: "clinic-os#11843",
        url: "https://github.com/noscai/clinic-os/pull/11843",
        rule: "Ticket in the PR",
        case: "ticket",
        text: "no ticket in the title or the branch name",
      },
      {
        kind: "ticket",
        ref: "Remove unused packages",
        url: "https://app.clickup.com/t/869bc8n4v",
        rule: "Tasks pointed",
        case: "points",
        text: "at work with no Sprint Points",
        cost: 0.12,
      },
      {
        kind: "ticket",
        ref: "RV-G-2",
        url: "https://app.clickup.com/t/1amx919un9b",
        rule: "Output",
        case: "assignees",
        people: 2,
        text: "2 assignees share its points evenly",
        points: 2.5,
      },
      {
        kind: "pull",
        ref: "manta#1093",
        url: "https://github.com/noscai/manta/pull/1093",
        rule: "Reviewed by a person",
        case: "person",
        text: "approved, but not by a person",
        cost: 0.09,
      },
    ],
    pulls: [
      pull("review", "clinic-os#11843", "Pro letter PDF keeps every part", { since: ago(1500) }),
      pull("conflict", "clinic-os-admin#12643", "tell the doctor when the letter PDF is refused", {
        asked: { thread: "t-pick", title: "Cherry-Picker", time: ago(35) },
      }),
      pull("ci", "clinic-os-admin#12709", "keep an uploaded email out of bug-report replays", {
        checks: ["Lint", "Lint & Build"],
        asked: { thread: "t-pick", title: "Cherry-Picker", time: ago(200) },
      }),
      pull("ci", "clinic-os-admin#12749", "restore a deleted record", {
        checks: ["Lint"],
        branch: "CU-1-restorable",
      }),
      pull("recheck", "clinic-os-admin#12707", "follow only this editor's own save", {
        reviewers: ["ramaardanaa"],
        back: [{ login: "ramaardanaa", how: "again" }],
      }),
      pull("recheck", "clinic-os-admin#12701", "keep the cursor where it was", {
        reviewers: ["ericjchang"],
        nudged: { time: ago(20), logins: ["ericjchang"], count: 1 },
      }),
      pull("waiting", "clinic-os#11916", "deleting a document takes its lab values", {
        requested: ["ramaardanaa", "ericjchang"],
        nudged: { time: ago(35), logins: ["ramaardanaa", "ericjchang"], count: 1 },
      }),
      pull("waiting", "clinic-os#11926", "keep the patient's name out of the export log", {
        nudged: { time: ago(200), logins: ["pragusga25"], count: 1 },
      }),
      pull("ready", "manta#1093", "the PDF breaks every page where the Pro editor does", {}),
      pull("quiz", "clinic-os#11950", "keep the last used printer per room", {
        quiz: "https://sentinel.nosc.ai/explainers/q1",
      }),
    ],
  },
  "/api/worktrees": {
    total: 20,
    used: 1,
    slots: [{ slug: "restorable", slot: 3, branch: "CU-1-restorable", thread_id: "t-hr" }],
  },
};

const threads = [
  {
    id: "t-hr",
    title: "Restorable HR",
    updatedAt: ago(5),
    archivedAt: null,
    deletedAt: null,
  },
];

describe("KlaudiaPulls", () => {
  it("says each pull request's state in a sentence and offers its one action", async () => {
    await page.viewport(1024, 900);
    vi.setSystemTime(NOW);
    klaudiaAddressStore.clear();
    const calls: { path: string; body: unknown }[] = [];
    using _fetch = stubGlobal("fetch", (input: RequestInfo | URL, init?: RequestInit) => {
      const path = new URL(String(input)).pathname;
      if (init?.method === "POST") {
        calls.push({ path, body: JSON.parse(String(init.body)) });
        return Promise.resolve(
          new Response(JSON.stringify({ sent: [{ name: "Taufik", refs: [] }], skipped: [] })),
        );
      }
      return Promise.resolve(
        new Response(JSON.stringify(BODIES[path] ?? {}), {
          status: path in BODIES ? 200 : 404,
          headers: { "Content-Type": "application/json" },
        }),
      );
    });
    const started: { title: string; prompt: string }[] = [];
    await using _screen = await render(
      <div className="flex h-dvh flex-col">
        <KlaudiaPulls
          threads={threads}
          onAddress={(request) => {
            started.push(request);
            return Promise.resolve(true);
          }}
        />
      </div>,
    );

    // What needs Faiq is shown first: unowned, asked long ago, re-check due, nudged long ago, ready.
    await expect.element(page.getByRole("tab", { name: "Needs me 6" })).toBeVisible();
    await expect
      .element(page.getByRole("tab", { name: "Needs me 6" }))
      .toHaveAttribute("aria-selected", "true");
    await expect.element(page.getByText("and no thread owns it")).toBeVisible();
    await expect
      .element(page.getByText(/asked 3 h 20 min ago and it has not changed/))
      .toBeVisible();
    await expect.element(page.getByText("Rama has not looked again")).toBeVisible();
    await expect.element(page.getByText(", Taufik was nudged 3 h 20 min ago")).toBeVisible();
    expect(document.querySelectorAll("[data-k3-pull]").length).toBe(10);
    // An open quiz is his own to do: the row links to where it is taken.
    await expect.element(page.getByText("Quiz to pass")).toBeVisible();
    await expect
      .element(page.getByRole("link", { name: "Take the quiz" }))
      .toHaveAttribute("href", "https://sentinel.nosc.ai/explainers/q1");

    // The click opens the list of where it can go; picking one sends it.
    await page.getByRole("button", { name: "Follow up: clinic-os#11843" }).click();
    expect(started).toHaveLength(0);
    await page
      .getByRole("dialog", { name: "Where to follow up: clinic-os#11843" })
      .getByRole("button", { name: "New thread" })
      .click();
    expect(started[0]?.title).toBe("clinic-os#11843: review to address");
    expect(started[0]?.prompt).toContain("https://github.com/noscai/clinic-os/pull/11843");
    // The button rests after a click.
    await expect
      .element(page.getByRole("button", { name: "Follow up: clinic-os#11843" }))
      .toBeDisabled();

    // A nudge is sent as it is, for a first review and for a re-check alike: no thread starts.
    await page.getByRole("button", { name: "Nudge: clinic-os#11926" }).click();
    await page.getByRole("button", { name: "Nudge: clinic-os#11926" }).click();
    await page.getByRole("button", { name: "Nudge: clinic-os-admin#12707" }).click();
    await page.getByRole("button", { name: "Nudge: clinic-os-admin#12707" }).click();
    expect(calls).toEqual([
      {
        path: "/api/pulls/nudge",
        body: { urls: ["https://github.com/noscai/clinic-os/pull/11926"] },
      },
      {
        path: "/api/pulls/nudge",
        body: { urls: ["https://github.com/noscai/clinic-os-admin/pull/12707"] },
      },
    ]);
    expect(started).toHaveLength(1);

    const risks = page.getByRole("region", { name: "Agreements" });
    await expect
      .element(risks.getByText(": no ticket in the title or the branch name"))
      .toBeVisible();
    await expect.element(risks.getByRole("link", { name: "869bc8n4v" })).toBeVisible();
    await expect.element(risks.getByText("−0.12").first()).toBeVisible();
    await expect.element(risks.getByText("−2.5 SP").first()).toBeVisible();
    await expect.element(risks.getByText("−0.21 rules · −2.5 SP")).toBeVisible();
    // A review by a person is a colleague's to give: the row says so and offers nothing.
    expect(document.querySelectorAll('[aria-label="Address the risk: manta#1093"]').length).toBe(0);
    await expect
      .element(risks.getByRole("button", { name: "Follow up: 869bc8n4v, Tasks pointed" }))
      .toBeVisible();
    await expect.element(risks.getByRole("tab", { name: "Tasks pointed 1" })).toBeVisible();
    if (import.meta.env.VITE_K3_SCREENSHOT) {
      // With a list open, so the picture shows the button and its list as one shape.
      await page.getByRole("button", { name: "Follow up: 869bc8n4v, Tasks pointed" }).click();
      await page.screenshot({ path: import.meta.env.VITE_K3_SCREENSHOT });
    }

    // Everything, with the ones a thread already has.
    await page.getByRole("tab", { name: "All 10" }).click();
    await expect.element(page.getByText(", Cherry-Picker was asked 35 min ago")).toBeVisible();
    await expect
      .element(page.getByText(", Restorable HR owns it and is asked after the next check"))
      .toBeVisible();
    await expect.element(page.getByText(", Rama and Eric were nudged 35 min ago")).toBeVisible();
    await expect
      .element(page.getByText("since it was addressed 5 h ago, nudged 20 min ago"))
      .toBeVisible();
    expect(document.querySelectorAll("[data-k3-pull]").length).toBe(14);
    expect(document.querySelectorAll("[data-k3-pull] [data-k3-address]").length).toBe(8);
    if (import.meta.env.VITE_K3_SCREENSHOT) {
      await page.screenshot({
        path: import.meta.env.VITE_K3_SCREENSHOT.replace(".png", "-all.png"),
      });
    }
  });
});
