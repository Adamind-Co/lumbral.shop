"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import Clarity from "@microsoft/clarity";
import { isRecordablePath } from "@/lib/analytics/clarity-paths";

let started = false;

/**
 * Microsoft Clarity (heatmaps and session recordings). Screens with personal data
 * carry `data-clarity-mask="true"`, which hides their text and images in recordings.
 */
export function ClarityAnalytics({ projectId }: { projectId: string }) {
  const pathname = usePathname();
  useEffect(() => {
    if (started || !isRecordablePath(pathname)) return;
    started = true;
    Clarity.init(projectId);
  }, [projectId, pathname]);
  return null;
}
