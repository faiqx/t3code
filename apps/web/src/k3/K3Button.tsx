// K3: every button on Klaudia's pages, one shape in four kinds: primary (the one thing in a
// card that goes out to other people), action (starts work or sends a fixed message), quiet
// (everything else) and icon (a quiet square; give it an aria-label). The look lives in
// k3.css under [data-k3-btn], so a link can wear it too.
import type { ButtonHTMLAttributes } from "react";

import "./k3.css";

export type K3ButtonKind = "primary" | "action" | "quiet" | "icon";

export function K3Button({
  kind = "quiet",
  armed = false,
  danger = false,
  pressed,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  readonly kind?: K3ButtonKind;
  /** A first click was made and the second one acts: filled pink, whatever the kind. */
  readonly armed?: boolean;
  /** It deletes something. */
  readonly danger?: boolean;
  /** For a toggle or the chosen one of a set: whether it is on. */
  readonly pressed?: boolean;
}) {
  return (
    <button
      type="button"
      data-k3-btn={kind}
      data-armed={armed ? "" : undefined}
      data-danger={danger ? "" : undefined}
      aria-pressed={pressed}
      {...props}
    />
  );
}
