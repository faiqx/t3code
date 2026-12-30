// K3: a state, said in one of five colours that mean the same on every page: bad (broken, or
// ours to fix), wait (held up, waiting on a person), run (at work now), good (fine and done)
// and idle (nothing to say). A label that names a category and not a state is always idle.
import type { ReactNode } from "react";

import "./k3.css";

export type K3Tone = "bad" | "wait" | "run" | "good" | "idle";

export function K3Tag({ tone = "idle", children }: { tone?: K3Tone; children: ReactNode }) {
  return <span data-k3-tag={tone}>{children}</span>;
}
