"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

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

  // Tự động kiểm tra tính hợp lệ và thời lượng các link video trong nền
  useEffect(() => {
    if (!enabled || typeof window === "undefined" || rawLinks.length === 0) return;

    const cleanupFns: Array<() => void> = [];

    rawLinks.forEach((link) => {
      if (durations[link] !== undefined || failedLinks[link]) return;

      const video = document.createElement("video");
      video.preload = "metadata";
      video.muted = true;
      video.playsInline = true;

      let timer: ReturnType<typeof setTimeout> | null = null;

      const cleanup = () => {
        if (timer) clearTimeout(timer);
        video.removeEventListener("loadedmetadata", onLoaded);
        video.removeEventListener("error", onError);
        video.removeAttribute("src");
        video.load();
      };

      const onLoaded = () => {
        if (!Number.isFinite(video.duration) || video.duration <= 0) {
          markAsFailed(link);
        } else {
          recordDuration(link, video.duration);
        }
        cleanup();
      };

      const onError = () => {
        markAsFailed(link);
        cleanup();
      };

      // Tự động đánh dấu lỗi nếu video không thể tải metadata sau 4 giây (link chết/treo)
      timer = setTimeout(() => {
        markAsFailed(link);
        cleanup();
      }, 4000);

      cleanupFns.push(cleanup);
      video.addEventListener("loadedmetadata", onLoaded, { once: true });
      video.addEventListener("error", onError, { once: true });
      video.src = link;
    });

    return () => {
      cleanupFns.forEach((fn) => fn());
    };
  }, [enabled, rawLinks, durations, failedLinks, recordDuration, markAsFailed]);

  // Lọc bỏ tất cả video:
  // 1. Video gặp lỗi phát / link chết / 0s (failedLinks[link] === true)
  // 2. Video có độ dài dưới minDuration (dur < minDuration)
  const filteredLinks = useMemo(() => {
    if (!enabled) return rawLinks;

    return rawLinks.filter((link) => {
      if (failedLinks[link]) return false;
      const dur = durations[link];
      if (dur === undefined) return true; // Trong lúc chờ probe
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
    recordDuration,
    markAsFailed,
    excludedCount,
    failedCount,
    minDuration,
  };
}
