"use client";

import { Star } from "lucide-react";
import { toggleStar, useToolPrefs } from "@/lib/tools/prefs";
import { cn } from "@/lib/cn";

/** Saves a tool to this browser's starred list (shown first in search, ⌘K). */
export function StarButton({ slug, name }: { slug: string; name: string }) {
  const on = useToolPrefs().starred.includes(slug);
  return (
    <button
      type="button"
      onClick={() => toggleStar(slug)}
      aria-pressed={on}
      aria-label={on ? `Remove ${name} from starred tools` : `Star ${name}`}
      title={on ? "Starred: it shows first when you search" : "Star this tool to find it faster"}
      className={cn(
        "fo-press flex h-[52px] w-[52px] shrink-0 items-center justify-center rounded-xl border border-line bg-surface transition-colors hover:border-line-strong hover:bg-raised",
        on ? "text-amber-300" : "text-fg-subtle hover:text-fg",
      )}
    >
      <Star className="h-5 w-5" fill={on ? "currentColor" : "none"} aria-hidden="true" />
    </button>
  );
}
