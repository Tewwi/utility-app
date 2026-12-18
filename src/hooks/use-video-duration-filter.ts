"use client";

import { useCallback, useMemo, useState } from "react";

export function useVideoDurationFilter(
  rawLinks: string[],
  minDuration: number = 2,
  enabled: boolean = true,
) {
  const [durations, setDurations] = useState<Record<string, number>>({});
  const [failedLinks, setFailedLinks] = useState<Record<string, boolean>>({});

  const markAsFailed = useCallback((link: string) => {
    setFailedLinks((prev) => {
      if (prev[link]) return prev;
      return { ...prev, [link]: true };
    });
  }, []);

  const recordDuration = useCallback(
    (link: string, duration: number) => {
      if (!Number.isFinite(duration) || duration <= 0) {
        markAsFailed(link);
        return;
      }
      setDurations((prev) => {
        if (prev[link] === duration) return prev;
        return { ...prev, [link]: duration };
      });
    },
    [markAsFailed],
  );

  // Lọc bỏ tất cả video:
  // 1. Video gặp lỗi phát / link chết / 0s (failedLinks[link] === true)
  // 2. Video có độ dài dưới minDuration (dur < minDuration)
  const filteredLinks = useMemo(() => {
    if (!enabled) return rawLinks;

    return rawLinks.filter((link) => {
      if (failedLinks[link]) return false;
      const dur = durations[link];
      if (dur === undefined) return true;
      return dur >= minDuration;
    });
  }, [enabled, rawLinks, durations, failedLinks, minDuration]);

  const excludedCount = useMemo(() => {
    if (!enabled) return 0;

    return rawLinks.filter((link) => {
      if (failedLinks[link]) return false;
      const dur = durations[link];
      return dur !== undefined && dur < minDuration;
    }).length;
  }, [enabled, rawLinks, durations, failedLinks, minDuration]);

  const failedCount = useMemo(() => {
    if (!enabled) return 0;

    return rawLinks.filter((link) => failedLinks[link]).length;
  }, [enabled, rawLinks, failedLinks]);

  return {
    filteredLinks,
    durations,
    failedLinks,
    recordDuration,
    markAsFailed,
    excludedCount,
    failedCount,
    minDuration,
  };
}
