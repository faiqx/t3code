import { describe, expect, it } from "vite-plus/test";

import type { KlaudiaPull, KlaudiaWorktree } from "./klaudiaPanel";
import { handOverMessage, pullOwner, toHandOver, type PullThread } from "./klaudiaPullDispatch";

const pull = (over: Partial<KlaudiaPull>): KlaudiaPull => ({
  group: "review",
  ref: "clinic-os#1",
  url: "https://github.com/noscai/clinic-os/pull/1",
  title: "t",
  since: "2026-12-30T10:00:00Z",
  reviewers: [],
  branch: "fix/one",
  checks: [],
  key: "clinic-os#1@abc:review:1",
  streak: 2,
  asked: null,
  ...over,
});

const thread = (over: Partial<PullThread>): PullThread => ({
  id: "t1",
  title: "One",
  updatedAt: "2026-12-30T10:00:00Z",
  archivedAt: null,
  deletedAt: null,
  ...over,
});

const slot = (over: Partial<KlaudiaWorktree>) =>
  ({ slug: "one", slot: 3, branch: "fix/one", thread_id: "agent-9", ...over }) as KlaudiaWorktree;

describe("handing a pull request to its thread", () => {
  it("waits for the second check, and hands a state over once", () => {
    const list = [
      pull({ ref: "a", streak: 1 }),
      pull({ ref: "b" }),
      pull({ ref: "c", asked: { thread: "t1", title: "One", time: "2026-12-30T10:00:00Z" } }),
      pull({ ref: "d", group: "recheck", key: null }),
      pull({ ref: "e", group: "conflict" }),
    ];
    expect(toHandOver(list).map((entry) => entry.ref)).toEqual(["b", "e"]);
  });

  it("finds the thread that linked it, then the one working on its branch", () => {
    const linked = thread({ id: "t2", pullUrls: ["https://github.com/noscai/clinic-os/pull/1/"] });
    const worker = thread({ id: "t3", agentIds: ["agent-9"] });
    expect(pullOwner(pull({}), [worker, linked], [slot({})])?.id).toBe("t2");
    expect(pullOwner(pull({}), [worker], [slot({})])?.id).toBe("t3");
    // The admin half of a pair is on the slot's second branch.
    expect(
      pullOwner(pull({ branch: "fe" }), [worker], [slot({ branch: "be", admin_branch: "fe" })])?.id,
    ).toBe("t3");
    expect(pullOwner(pull({}), [worker], [slot({ branch: "other" })])).toBeNull();
    // An archived thread owns nothing, whatever it linked.
    expect(pullOwner(pull({}), [{ ...linked, archivedAt: "2026-12-29T00:00:00Z" }], [])).toBeNull();
  });

  it("tells the thread what to do, and to stop when it is already on it", () => {
    const review = handOverMessage("review", [pull({ checks: ["Lint"] })], "20:30");
    expect(review).toContain("Your pull request has a review to address");
    expect(review).toContain("- clinic-os#1 (its checks are failing too: Lint)");
    expect(review).toContain("If you are already working on this, ignore this message.");
    expect(review).toContain("resolve every thread");
    const checks = handOverMessage(
      "checks",
      [
        pull({ group: "ci", checks: ["Lint", "Unit"] }),
        pull({ ref: "clinic-os#2", group: "conflict" }),
      ],
      "20:30",
    );
    expect(checks).toContain("Your pull requests have failing checks or a conflict");
    expect(checks).toContain("- clinic-os#1: Lint, Unit");
    expect(checks).toContain("- clinic-os#2: it conflicts with its base branch");
    expect(checks).toContain("re-run the failed jobs once");
  });
});
