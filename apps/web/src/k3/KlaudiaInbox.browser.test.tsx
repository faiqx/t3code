import { useSyncExternalStore } from "react";
import { describe, expect, it, vi } from "vite-plus/test";
import { page } from "vite-plus/test/browser";

import "../index.css";

import { render, stubGlobal } from "../../test/render";
import { klaudiaChatStore } from "./klaudiaChatStore";
import { KlaudiaInbox, useKlaudiaInboxSummary } from "./KlaudiaInbox";
import { klaudiaInboxStore } from "./klaudiaInboxStore";
import type { KlaudiaNotification } from "./klaudiaPanel";

// A fixed moment, so "Today" and "Yesterday" do not depend on when the test runs.
const NOW = Date.parse("2026-12-29T14:37:00.000Z");
const at = (hours: number) => new Date(NOW + hours * 3_600_000).toISOString();

const json = (body: unknown) =>
  Promise.resolve(
    new Response(JSON.stringify(body), { headers: { "Content-Type": "application/json" } }),
  );
const text = (value: string) => ({
  bullet: false,
  indent: false,
  parts: [{ kind: "text", text: value }],
});

const notifications = [
  {
    id: "3.1",
    time: at(-1),
    source: "on-call",
    sourceLabel: "On-call",
    unread: true,
    summary: "You are on call today and no on-call summary is posted yet.",
    lines: [text("You are on call today and no on-call summary is posted yet.")],
  },
  {
    id: "2.1",
    time: at(-3),
    source: "review",
    sourceLabel: "Review sweep",
    unread: true,
    summary: "19:00 run: 9 approved",
    lines: [
      text("PR review run, 19:00 WIB: 9 PR(s)"),
      ...Array.from({ length: 9 }, (_, index) => ({
        bullet: true,
        indent: false,
        parts: [
          {
            kind: "link",
            text: `clinic-os#${11800 + index}`,
            href: `https://github.com/noscai/clinic-os/pull/${11800 + index}`,
          },
          { kind: "text", text: ": approved" },
        ],
      })),
    ],
  },
  {
    id: "1.1",
    time: at(-30),
    source: "bug-clock",
    sourceLabel: "Bug clock",
    unread: false,
    summary: "Archon analysis queued",
    lines: [text("Bug clock, 08:00 WIB"), text("Archon analysis queued")],
  },
] as KlaudiaNotification[];

// The bell as the corner widget shows it: the store's unread count, and a way into the inbox.
function Bell() {
  const { unread } = useSyncExternalStore(
    klaudiaInboxStore.subscribe,
    klaudiaInboxStore.getSnapshot,
  );
  return (
    <button
      type="button"
      aria-label={unread > 0 ? `Klaudia's inbox, ${unread} unread` : "Klaudia's inbox"}
      onClick={() => klaudiaChatStore.show("inbox")}
    >
      {"bell"}
    </button>
  );
}

function Harness() {
  return (
    <div className="flex h-dvh flex-col">
      <Bell />
      <p>{useKlaudiaInboxSummary()}</p>
      <KlaudiaInbox />
    </div>
  );
}

describe("KlaudiaInbox", () => {
  it("counts what is unread on the bell, lists by day, and reads an entry when it is opened", async () => {
    vi.setSystemTime(NOW);
    const posts: string[] = [];
    using _fetch = stubGlobal("fetch", (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (init?.method === "POST") {
        posts.push(url);
        return json({ ok: true });
      }
      // What the service would answer after the posts so far: deleted ones gone, opened ones read.
      const left = notifications
        .filter((item) => !posts.some((post) => post.endsWith(`/delete/${item.id}`)))
        .map((item) => ({
          ...item,
          unread:
            // The last word on an entry wins; reading all reads everything.
            (
              posts.findLast(
                (post) => post.endsWith(`/${item.id}`) && !post.includes("/delete/"),
              ) ?? (item.unread ? "/unread/" : "/read/")
            ).includes("/unread/") && !posts.some((post) => post.includes("/read-all/")),
        }));
      return json({
        notifications: left,
        unread: left.filter((item) => item.unread).length,
        error: null,
      });
    });
    await using screen = await render(<Harness />);
    using _clock = { [Symbol.dispose]: () => void vi.useRealTimers() };

    await expect.element(screen.getByText("3 notifications · 2 new")).toBeVisible();
    await expect
      .element(screen.getByRole("button", { name: "Klaudia's inbox, 2 unread" }))
      .toBeVisible();
    await expect.element(screen.getByText("Yesterday")).toBeVisible();
    // One line per notification; the whole message is behind the row.
    await expect
      .element(screen.getByText("PR review run, 19:00 WIB: 9 PR(s)"))
      .not.toBeInTheDocument();
    await screen.getByRole("button", { name: /Review sweep\s*19:00 run: 9 approved/ }).click();
    await expect
      .element(screen.getByRole("link", { name: "clinic-os#11808" }))
      .toHaveAttribute("href", "https://github.com/noscai/clinic-os/pull/11808");
    await screen.getByRole("button", { name: "Inbox" }).click();

    await screen.getByRole("button", { name: "On-call", exact: true }).click();
    await expect.element(screen.getByText("19:00 run: 9 approved")).not.toBeInTheDocument();
    await screen.getByRole("button", { name: "Everything" }).click();

    // Deleting asks first; cancelling keeps the row, confirming sends its id and drops it.
    await screen.getByRole("button", { name: "Delete: Archon analysis queued" }).click();
    await screen.getByRole("button", { name: "Cancel" }).click();
    await expect
      .element(screen.getByRole("checkbox", { name: "Select: Archon analysis queued" }))
      .toBeVisible();
    await screen.getByRole("button", { name: "Delete: Archon analysis queued" }).click();
    await screen.getByRole("button", { name: "Delete", exact: true }).click();
    await vi.waitFor(() => expect(posts.at(-1)).toMatch(/\/api\/notifications\/delete\/1\.1$/));

    // From the list: the read entry back to unread, and read again.
    await screen.getByRole("button", { name: "Mark as unread: 19:00 run: 9 approved" }).click();
    await expect
      .element(screen.getByRole("button", { name: "Klaudia's inbox, 2 unread" }))
      .toBeVisible();
    await screen.getByRole("button", { name: "Mark as read: 19:00 run: 9 approved" }).click();
    await vi.waitFor(() => expect(posts.at(-1)).toMatch(/\/api\/notifications\/read\/2\.1$/));

    // Opening an entry read it; opening the inbox reads nothing more.
    expect(posts.some((post) => post.endsWith("/api/notifications/read/2.1"))).toBe(true);
    await screen.getByRole("button", { name: "Klaudia's inbox, 1 unread" }).click();
    await expect
      .element(screen.getByRole("button", { name: "Klaudia's inbox, 1 unread" }))
      .toBeVisible();
    await screen.getByRole("button", { name: "Mark all read" }).click();
    await expect.element(screen.getByRole("button", { name: "Klaudia's inbox" })).toBeVisible();
    expect(posts.at(-1)).toMatch(/\/api\/notifications\/read-all\/3\.1$/);

    // Selecting rows brings the actions for many: here both entries left, unread again, then gone.
    await page.viewport(1024, 500);
    await screen.getByRole("checkbox", { name: "Select all shown" }).click();
    await expect.element(screen.getByText("2 selected")).toBeVisible();
    await screen.getByRole("button", { name: "Mark unread", exact: true }).click();
    await vi.waitFor(() =>
      expect(posts.some((post) => post.endsWith("/api/notifications/bulk/unread"))).toBe(true),
    );
    await expect.element(screen.getByText("2 selected")).not.toBeInTheDocument();
    await screen
      .getByRole("checkbox", {
        name: "Select: You are on call today and no on-call summary is posted yet.",
      })
      .click();
    await expect.element(screen.getByText("1 selected")).toBeVisible();
    if (import.meta.env.VITE_K3_SCREENSHOT) {
      await page.screenshot({ path: import.meta.env.VITE_K3_SCREENSHOT });
    }
    await screen.getByRole("button", { name: "Delete", exact: true }).click();
    await screen
      .getByRole("alertdialog")
      .getByRole("button", { name: "Delete", exact: true })
      .click();
    await vi.waitFor(() =>
      expect(posts.some((post) => post.endsWith("/api/notifications/bulk/delete"))).toBe(true),
    );

    klaudiaChatStore.close();
  });
});
