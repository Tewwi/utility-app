import { isVideoLink } from "./is-video-link";

export function getFacebookProgressiveVideoLinks(text: string): string[] {
  if (!text.includes('progressive_url')) return [];

  const source = text.trim();
  const payloads = source.startsWith("{") || source.startsWith("[")
    ? [source]
    : Array.from(
        source.matchAll(
          /<script\b[^>]*\s+type\s*=\s*["']application\/json["'][^>]*>([\s\S]*?)<\/script\s*>/gi,
        ),
        (match) => match[1],
      );

  let rootVideoId: string | undefined;
  const videos: { id: unknown; links: string[] }[] = [];

  for (const payload of payloads) {
    if (
      !payload.includes('"progressive_urls"') &&
      !payload.includes('"root_video_id"')
    ) {
      continue;
    }

    let data: unknown;
    try {
      data = JSON.parse(payload);
    } catch {
      continue;
    }

    const pending: unknown[] = [data];
    while (pending.length > 0) {
      const value = pending.pop();
      if (typeof value !== "object" || value === null) continue;

      const node = value as Record<string, unknown>;
      if (rootVideoId === undefined && typeof node.root_video_id === "string") {
        rootVideoId = node.root_video_id;
      }

      const result = node.videoDeliveryResponseResult as
        | { progressive_urls?: { progressive_url?: unknown }[] }
        | undefined;
      if (Array.isArray(result?.progressive_urls)) {
        const links = result.progressive_urls
          .map((entry) => entry?.progressive_url)
          .filter(
            (link): link is string =>
              typeof link === "string" &&
              /^https?:\/\/[^\s"<>]+$/i.test(link) &&
              isVideoLink(link),
          );
        if (links.length > 0) videos.push({ id: node.id, links });
      }

      for (const child of Object.values(node).reverse()) {
        if (typeof child === "object" && child !== null) pending.push(child);
      }
    }
  }

  const rootLinks = videos
    .filter(({ id }) => rootVideoId !== undefined && id === rootVideoId)
    .flatMap(({ links }) => links);

  const links = [...rootLinks, ...videos.flatMap(({ links }) => links)];

  // Facebook can place delivery data outside application/json scripts. Read
  // progressive_url values from the source as a fallback for those layouts.
  for (const match of text.matchAll(
    /"progressive_url"\s*:\s*("(?:\\.|[^"\\])*")/g,
  )) {
    try {
      const link: unknown = JSON.parse(match[1]);
      if (
        typeof link === "string" &&
        /^https?:\/\/[^\s"<>]+$/i.test(link) &&
        isVideoLink(link)
      ) {
        links.push(link);
      }
    } catch {
      continue;
    }
  }

  return [...new Set(links)];
}
