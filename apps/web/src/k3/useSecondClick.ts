// K3: a button that acts only on a second click. The first click arms it for a second and a half,
// so a slip of the mouse sends nothing, as with running a schedule by hand.
import { useEffect, useState } from "react";

const CONFIRM_MS = 1_500;

/** Whether the button is armed, and the click handler that arms it and then runs `act`. */
export function useSecondClick(act: () => void): readonly [boolean, () => void] {
  const [armed, setArmed] = useState(false);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- a timer: the second click is only offered for a second and a half.
  useEffect(() => {
    if (!armed) return;
    const timer = window.setTimeout(() => setArmed(false), CONFIRM_MS);
    return () => window.clearTimeout(timer);
  }, [armed]);
  return [
    armed,
    () => {
      if (!armed) return setArmed(true);
      setArmed(false);
      act();
    },
  ];
}
