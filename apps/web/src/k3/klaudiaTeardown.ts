/* oxlint-disable t3code/no-untranslated-copy -- K3 is English only. */
// K3: what the slot panel's trash button asks of Klaudia-Kontrol. She checks that nothing
// still needs the worktree and only then tears it down; the button itself removes nothing.
import type { KlaudiaWorktree } from "./klaudiaPanel";

/** Klaudia-Kontrol, the thread that keeps the worktrees. */
export const KLAUDIA_KONTROL = "74780ed5-fc85-44cc-b561-dd662b8f5a04";

export interface TeardownRequest {
  readonly title: string;
  readonly prompt: string;
}

export function teardownRequest(
  slot: KlaudiaWorktree,
  thread: { readonly title: string; readonly id: string } | null,
): TeardownRequest {
  const name = `slot ${slot.slot} (${slot.slug})`;
  const linked = thread
    ? `Linked thread: ${thread.title} (${thread.id}).`
    : slot.started_by
      ? `No thread is linked to it; it was started by ${slot.started_by}.`
      : "No thread is linked to it.";
  const prompt = [
    `Tear down worktree ${name}, if it is safe to.`,
    "",
    `Branches: backend ${slot.branch ?? "none"}, admin ${slot.admin_branch ?? "none"}. Ticket: ${slot.ticket ?? "none"}.`,
    linked,
    "",
    "1. If a thread is linked, read it first (t3_thread_read) and decide whether it still uses this worktree. It does if it is running a turn or waiting for an answer or an approval, or if its latest messages show work on this slot that is not finished: a pull request still open or being watched, review comments to address, a fix or a verification still planned.",
    "   - It still uses the worktree: stop here. Tear nothing down and tell me which thread holds it and what it is doing.",
    `   - You cannot tell: ask the thread with t3_thread_send whether it still needs ${name}, and to answer in one line to this thread (${KLAUDIA_KONTROL}). Tell me you asked, and stop. When its answer arrives: if it is done with the slot, go on with step 2; if it still needs it, tell me and tear nothing down.`,
    "   - It has clearly finished with the slot, or no thread is linked: go on.",
    "",
    "2. Check that it is safe. All of these must hold:",
    "   - Every pull request opened from these branches is merged or closed.",
    "   - Neither checkout has uncommitted changes or commits that are not on the remote.",
    '   - The ticket has moved past "in progress" (testing or later, or Closed). A slot with no ticket skips this check.',
    `   - No process is running under ~/clinicos-claude/worktrees/${slot.slug} other than the slot's own servers.`,
    "",
    `3. If every check passes, tear it down with \`wt rm ${slot.slug}\`, without asking me. Then confirm by process and by container that nothing of the slot is left, and that the slot reads free.`,
    "",
    "4. If any check in step 2 fails, tear nothing down. Tell me in one line per failed check what blocks it, and what would unblock it.",
    "",
    "Never touch ~/clinicos-claude/quizzes. Do not stop or restart anything that belongs to another slot.",
    "",
    "Report in two lines: torn down or not, and the disk space freed.",
  ].join("\n");
  return { title: `Tear down ${name}`, prompt };
}
