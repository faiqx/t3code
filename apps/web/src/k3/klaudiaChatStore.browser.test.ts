import type { ScopedThreadRef } from "@t3tools/contracts/environment";
import { describe, expect, it } from "vite-plus/test";

import { klaudiaChatStore } from "./klaudiaChatStore";

const thread = { environmentId: "env-1", threadId: "thread-1" } as ScopedThreadRef;

describe("klaudiaChatStore", () => {
  it("opens only once a thread is chosen, keeps the choice, and closes when it changes", () => {
    klaudiaChatStore.setThread(null);
    klaudiaChatStore.setOpen(true);
    expect(klaudiaChatStore.getSnapshot()).toEqual({ thread: null, open: false, warm: false });

    klaudiaChatStore.setThread(thread);
    expect(JSON.parse(window.localStorage.getItem("k3.klaudiaThread") ?? "null")).toEqual(thread);
    klaudiaChatStore.toggle();
    expect(klaudiaChatStore.getSnapshot()).toEqual({ thread, open: true, warm: true });

    klaudiaChatStore.setThread(null);
    expect(klaudiaChatStore.getSnapshot()).toEqual({ thread: null, open: false, warm: false });
    expect(window.localStorage.getItem("k3.klaudiaThread")).toBeNull();
  });
});
