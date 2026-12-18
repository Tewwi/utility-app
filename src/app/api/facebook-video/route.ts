import type { NextRequest } from "next/server";
import { getFacebookVideoCdnUrl } from "@/lib/media/get-facebook-video-cdn-url";

export async function GET(request: NextRequest) {
  const url = getFacebookVideoCdnUrl(request.nextUrl.searchParams.get("url") ?? "");
  if (!url) return new Response(null, { status: 400 });

  const range = request.headers.get("range");
  if (range && !/^bytes=(?:\d+-\d*|-\d+)$/.test(range)) {
    return new Response(null, { status: 400 });
  }

  let upstream: Response;
  try {
    upstream = await fetch(url, {
      headers: range ? { Range: range } : undefined,
      redirect: "error",
      cache: "no-store",
      signal: request.signal,
    });
  } catch {
    return new Response(null, { status: 502 });
  }

  const headers = new Headers({ "Cache-Control": "private, no-store" });
  const contentRange = upstream.headers.get("content-range");
  if (contentRange) headers.set("Content-Range", contentRange);

  if (upstream.status === 416) {
    await upstream.body?.cancel();
    return new Response(null, { status: 416, headers });
  }

  if (
    !upstream.ok ||
    !upstream.body ||
    upstream.headers.get("content-type")?.split(";")[0] !== "video/mp4"
  ) {
    await upstream.body?.cancel();
    return new Response(null, { status: upstream.ok ? 502 : upstream.status });
  }

  headers.set("Content-Type", "video/mp4");
  for (const name of ["accept-ranges", "content-length"]) {
    const value = upstream.headers.get(name);
    if (value) headers.set(name, value);
  }

  return new Response(upstream.body, { status: upstream.status, headers });
}
