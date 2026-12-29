// K3: the mark in the sidebar's corner. Klaudia's portrait and her name in the two colours of
// her banner; on the stage backdrop the name is white so it stays readable over the artwork.
import { cn } from "~/lib/utils";

import "./k3.css";
import avatarUrl from "./klaudia-avatar.jpg";

export function K3BrandMark({ onBackdrop }: { onBackdrop: boolean }) {
  return (
    <span className="inline-flex min-w-0 items-center gap-1.5 text-sm font-extrabold tracking-tight">
      <img
        alt=""
        src={avatarUrl}
        data-k3-avatar
        className="size-[1.125rem] shrink-0 rounded-full object-cover"
      />
      <span
        data-k3-wordmark={onBackdrop ? undefined : ""}
        className={cn("truncate", onBackdrop && "text-white")}
      >
        {"klaudia"}
      </span>
    </span>
  );
}
