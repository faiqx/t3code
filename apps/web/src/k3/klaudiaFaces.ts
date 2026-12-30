// K3: Klaudia's five faces, one per mood, and what each mood is called.
import type { HomeMood } from "./klaudiaHome.logic";
import nightUrl from "./klaudia-night.jpg";
import quietUrl from "./klaudia-quiet.jpg";
import troubleUrl from "./klaudia-trouble.jpg";
import waitingUrl from "./klaudia-waiting.jpg";
import workingUrl from "./klaudia-working.jpg";

export const FACES: readonly (readonly [HomeMood, string])[] = [
  ["quiet", quietUrl],
  ["working", workingUrl],
  ["waiting", waitingUrl],
  ["trouble", troubleUrl],
  ["night", nightUrl],
];

export const MOODS: Record<HomeMood, string> = {
  quiet: "all quiet",
  working: "working",
  waiting: "waiting for you",
  trouble: "something is wrong",
  night: "night watch",
};
