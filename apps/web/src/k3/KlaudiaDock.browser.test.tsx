import type { ScopedThreadRef } from "@t3tools/contracts/environment";
import { describe, expect, it } from "vite-plus/test";
import { page } from "vite-plus/test/browser";

import "../index.css";

import { render } from "../../test/render";
import { klaudiaChatStore } from "./klaudiaChatStore";
import { KlaudiaDock } from "./KlaudiaDock";

describe("KlaudiaDock", () => {
  it("opens her chat and her schedules from the sidebar", async () => {
    klaudiaChatStore.setThread({ environmentId: "env-1", threadId: "thread-1" } as ScopedThreadRef);
    await using screen = await render(
      <div className="w-60 bg-sidebar p-2">
        <KlaudiaDock />
      </div>,
    );

    await screen.getByRole("button", { name: "Klaudia's schedules" }).click();
    expect(klaudiaChatStore.getSnapshot()).toMatchObject({ open: true, view: "schedules" });
    await screen.getByRole("button", { name: "Talk to Klaudia" }).click();
    expect(klaudiaChatStore.getSnapshot()).toMatchObject({ open: true, view: "chat" });

    if (import.meta.env.VITE_K3_SCREENSHOT) {
      await page.screenshot({ path: import.meta.env.VITE_K3_SCREENSHOT });
    }
    klaudiaChatStore.setThread(null);
  });
});
