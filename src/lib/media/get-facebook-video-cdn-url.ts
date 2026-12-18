export function getFacebookVideoCdnUrl(value: string): URL | null {
  try {
    const url = new URL(value);
    if (
      url.protocol === "https:" &&
      !url.username &&
      !url.password &&
      !url.port &&
      /^(?:[a-z0-9-]+\.)+fbcdn\.net$/i.test(url.hostname) &&
      url.pathname.toLowerCase().endsWith(".mp4")
    ) {
      return url;
    }
  } catch {
    return null;
  }

  return null;
}
