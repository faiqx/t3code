import { describe, expect, it, vi } from "vite-plus/test";
import { page } from "vite-plus/test/browser";

import "../index.css";

import { render, stubGlobal } from "../../test/render";
import type { KlaudiaMention } from "./klaudiaPanel";
import { KlaudiaSlack } from "./KlaudiaSlack";

// 21:52 local time.
const NOW = new Date(2026, 11, 30, 21, 52).getTime();
const ago = (minutes: number) => new Date(NOW - minutes * 60_000).toISOString();

const mention = (id: string, overrides: Partial<KlaudiaMention>): KlaudiaMention => ({
  id,
  where: "DM",
  direct: true,
  thread: false,
  name: "Akram",
  first: "Akram",
  messages: [{ ts: "1.1", text: "Where are we with the letter PDF page breaks?" }],
  permalink: "https://noscai.slack.com/archives/D1/p1",
  time: ago(4),
  state: "ready",
  draft: "Hi Akram, Klaudia here. The fix is merged to dev.",
  found: "manta#1093 is open with one approval.",
  wants_thread: false,
  gen: 1,
  answered: null,
  ...overrides,
});

// As the panel serves them: oldest first.
const ITEMS: KlaudiaMention[] = [
  mention("C1-1.0", {
    where: "#customer-success",
    direct: false,
    thread: true,
    name: "Sabine",
    first: "Sabine",
    time: ago(21),
    messages: [{ ts: "1.0", text: "@Faiq dictation stops after 20 minutes. Is this known?" }],
    draft: "Hi @Sabine, Klaudia here. It is not a known issue yet.",
    found: "No open ticket matches.",
    wants_thread: true,
  }),
  mention("D1-1.1", {}),
  mention("C2-1.2", {
    where: "#210_engineering",
    direct: false,
    name: "Lutfi",
    first: "Lutfi",
    time: ago(2),
    state: "drafting",
    draft: null,
    found: null,
    messages: [{ ts: "1.2", text: "@Faiq can you join the release call tomorrow?" }],
  }),
  mention("D2-1.3", {
    name: "Willy",
    first: "Willy",
    state: "dismissed",
    auto: true,
    found: "A thanks, nothing to answer.",
    messages: [{ ts: "1.3", text: "gasss" }],
  }),
];

describe("KlaudiaSlack", () => {
  it("lists the messages oldest first with an editable draft and sends on the second click", async () => {
    await page.viewport(1024, 900);
    vi.setSystemTime(NOW);
    window.localStorage.removeItem("k3.slackEdits");
    const calls: { path: string; body: unknown }[] = [];
    using _fetch = stubGlobal("fetch", (input: RequestInfo | URL, init?: RequestInit) => {
      const path = new URL(String(input)).pathname;
      if (init?.method === "POST") calls.push({ path, body: JSON.parse(String(init.body)) });
      return Promise.resolve(
        new Response(JSON.stringify(path === "/api/slack" ? { items: ITEMS } : { ok: true }), {
          headers: { "Content-Type": "application/json" },
        }),
      );
    });
    const started: { title: string; prompt: string }[] = [];
    await using _screen = await render(
      <div className="flex h-dvh flex-col">
        <KlaudiaSlack
          onAddress={(request) => {
            started.push(request);
            return Promise.resolve(true);
          }}
        />
      </div>,
    );

    await expect.element(page.getByRole("tab", { name: "To answer 3" })).toBeVisible();
    await expect.element(page.getByRole("tab", { name: "Dismissed 1" })).toBeVisible();
    // Oldest first: the message that has waited longest is on top.
    const names = [...document.querySelectorAll("[data-k3-slack-head] strong")].map(
      (node) => node.textContent,
    );
    expect(names).toEqual(["Sabine", "Akram", "Lutfi"]);
    await expect.element(page.getByText("Klaudia is working on this")).toBeVisible();
    await expect
      .element(page.getByText("No open ticket matches. A thread is suggested."))
      .toBeVisible();

    // The draft is the text in the box: typing changes what is sent, with no edit step.
    const box = page.getByRole("textbox", { name: "Reply to Akram" });
    await expect.element(box).toHaveValue("Hi Akram, Klaudia here. The fix is merged to dev.");
    await box.fill("Hi Akram, Klaudia here. It is on staging by Friday.");
    const send = page.getByRole("button", { name: "Send" }).nth(1);
    await send.click();
    expect(calls).toHaveLength(0);
    await page.getByRole("button", { name: "Click again to send" }).click();
    expect(calls).toEqual([
      {
        path: "/api/slack/send",
        body: { id: "D1-1.1", text: "Hi Akram, Klaudia here. It is on staging by Friday." },
      },
    ]);

    // A message that needs real work goes to a new thread, with what was found.
    await page.getByRole("button", { name: "Follow up in a thread" }).first().click();
    await page.getByRole("button", { name: "Click again" }).click();
    expect(started[0]?.title).toBe("Slack: Sabine in #customer-success");
    expect(started[0]?.prompt).toContain("dictation stops after 20 minutes");
    expect(started[0]?.prompt).toContain("Do not answer the message yourself");

    if (import.meta.env.VITE_K3_SCREENSHOT) {
      await page.screenshot({ path: import.meta.env.VITE_K3_SCREENSHOT });
    }

    await page.getByRole("button", { name: "Dismiss" }).first().click();
    expect(calls).toHaveLength(1);
    await page.getByRole("button", { name: "Click again to dismiss" }).click();
    expect(calls[1]).toEqual({ path: "/api/slack/dismiss", body: { id: "C1-1.0" } });

    await page.getByRole("tab", { name: "Dismissed 1" }).click();
    await expect
      .element(page.getByText(/Klaudia put it aside, it needs no answer\. A thanks/))
      .toBeVisible();
    await page.getByRole("button", { name: "Bring back" }).click();
    expect(calls[2]).toEqual({ path: "/api/slack/restore", body: { id: "D2-1.3" } });
  });
});
