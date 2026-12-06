"use client";

import { CalendarCheck } from "lucide-react";
import { useCancellationPolicy } from "@/hooks/use-time-slots";

/** The free cancellation perk on the sign-in panel, worded from the admin's settings (hidden until known). */
export default function CancellationHighlight({ className }: { className?: string }) {
  const { summary } = useCancellationPolicy();
  if (!summary) return null;
  return (
    <li className={className}>
      <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary/15 text-primary">
        <CalendarCheck className="size-4" aria-hidden />
      </span>
      {summary.replace(/\.$/, "")}
    </li>
  );
}
