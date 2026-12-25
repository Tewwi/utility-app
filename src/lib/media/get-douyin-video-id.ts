export function getDouyinVideoId(value: string): string | null {
  let url: URL;
  try {
    url = new URL(value.trim());
  } catch {
    return null;
  }

  if (
    url.protocol !== "https:" ||
    (url.hostname !== "www.douyin.com" && url.hostname !== "douyin.com") ||
    url.username || url.password || url.port
  ) {
    return null;
  }

  if (/^\/jingxuan\/?$/.test(url.pathname)) {
    const ids = url.searchParams.getAll("modal_id");
    return ids.length === 1 && /^\d{1,20}$/.test(ids[0]) ? ids[0] : null;
  }

  return /^\/video\/(\d{1,20})\/?$/.exec(url.pathname)?.[1] ?? null;
}
