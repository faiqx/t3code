import { describe, expect, it } from "vite-plus/test";
import { page } from "vite-plus/test/browser";

import "../index.css";

import { render } from "../../test/render";
import type { KlaudiaReport as Report } from "./klaudiaPanel";
import { KlaudiaReport } from "./KlaudiaReport";

const report: Report = {
  title: "3 open pull requests",
  note: "2 more waiting for the next sweep.",
  stats: [
    { label: "Ready to merge", value: "1", tone: "good" },
    { label: "Blocked", value: "2", tone: "bad" },
    { label: "Oldest", value: "17h" },
  ],
  groups: [
    {
      label: "Approved, ready to merge",
      tone: "good",
      rows: [
        {
          ref: "clinic-os#11857",
          url: "https://github.com/noscai/clinic-os/pull/11857",
          title: "pick the reorder-refusal row by plan position, not as the last medication",
          sub: "test(bmp) · CU-1amx919wm6x",
          pill: "approved, ready to merge",
          tone: "good",
          meta: "12h",
        },
      ],
    },
    {
      label: "Checks failing",
      tone: "bad",
      rows: [
        {
          ref: "clinic-os-admin#12670",
          url: "https://github.com/noscai/clinic-os-admin/pull/12670",
          title:
            "six fixes for documentation saves, prescriptions, emails, bug reports, lab values and letter pictures",
          sub: "cherry-pick(main) · CU-1amx919vc1v · CU-1amx919w7e3 · CU-1amx919wab0",
          pill: "2 checks failing",
          tone: "bad",
          meta: "10h",
        },
        {
          ref: "1amx919x3kk",
          url: "https://app.clickup.com/t/1amx919x3kk",
          title: 'The banner jumps back to the failed task when "Mark as done" fails',
          pill: "still open: draft cleanup on reopen is missing",
          tone: "wait",
          actionLabel: "Ticket",
          actionUrl: "https://app.clickup.com/t/1amx919x3kk",
        },
      ],
    },
  ],
};

describe("KlaudiaReport", () => {
  it("draws the counts, the groups and a linked row per item", async () => {
    await page.viewport(1024, 700);
    await using screen = await render(
      <div className="p-4">
        <KlaudiaReport report={report} />
      </div>,
    );

    await expect
      .element(screen.getByRole("heading", { name: "3 open pull requests" }))
      .toBeVisible();
    await expect.element(screen.getByText("Ready to merge", { exact: true })).toBeVisible();
    await expect.element(screen.getByText("2 more waiting for the next sweep.")).toBeVisible();
    const failing = screen.getByRole("region", { name: "Checks failing" });
    // The state is the tag; the sentence after the colon is read in full under the title.
    await expect.element(failing.getByText("still open", { exact: true })).toBeVisible();
    await expect.element(failing.getByText("draft cleanup on reopen is missing")).toBeVisible();
    await expect.element(failing.getByRole("listitem")).toHaveLength(2);
    await expect
      .element(failing.getByRole("link", { name: "clinic-os-admin#12670" }))
      .toHaveAttribute("href", "https://github.com/noscai/clinic-os-admin/pull/12670");
    await expect.element(failing.getByText("2 checks failing")).toBeVisible();
    await expect
      .element(failing.getByRole("link", { name: "Ticket" }))
      .toHaveAttribute("href", "https://app.clickup.com/t/1amx919x3kk");
    await expect.element(screen.getByText("12h")).toBeVisible();

    if (import.meta.env.VITE_K3_SCREENSHOT) {
      await page.screenshot({ path: import.meta.env.VITE_K3_SCREENSHOT });
    }
  });
});
