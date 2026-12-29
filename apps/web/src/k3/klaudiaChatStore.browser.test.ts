import type { ScopedThreadRef } from "@t3tools/contracts/environment";
import { describe, expect, it } from "vite-plus/test";

import { klaudiaChatStore } from "./klaudiaChatStore";

const thread = { environmentId: "env-1", threadId: "thread-1" } as ScopedThreadRef;

describe("klaudiaChatStore", () => {
  it("opens the chat only once a thread is chosen, keeps the choice, and closes when it changes", () => {
    klaudiaChatStore.setThread(null);
    klaudiaChatStore.show("chat");
    expect(klaudiaChatStore.getSnapshot().open).toBe(false);
    klaudiaChatStore.show("schedules");
    expect(klaudiaChatStore.getSnapshot()).toMatchObject({ open: true, view: "schedules" });

    klaudiaChatStore.setThread(thread);
    expect(klaudiaChatStore.getSnapshot().open).toBe(false);
    expect(JSON.parse(window.localStorage.getItem("k3.klaudiaThread") ?? "null")).toEqual(thread);
    klaudiaChatStore.toggle();
    expect(klaudiaChatStore.getSnapshot()).toMatchObject({ open: true, view: "chat", warm: true });

    klaudiaChatStore.setThread(null);
    expect(klaudiaChatStore.getSnapshot()).toMatchObject({
      thread: null,
      open: false,
      warm: false,
    });
    expect(window.localStorage.getItem("k3.klaudiaThread")).toBeNull();
  });
});
