import { execFile } from "node:child_process";
import { createReadStream } from "node:fs";
import { copyFile, mkdtemp, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Readable } from "node:stream";
import { promisify } from "node:util";
import { getDouyinVideoId } from "@/lib/media/get-douyin-video-id";

export const runtime = "nodejs";

const runDownloader = promisify(execFile);
const maxBytes = 100 * 1024 * 1024;
let activeDownloads = 0;

export async function POST(request: Request) {
  const invalidLink = "Nhập link Douyin dạng /jingxuan?modal_id=… hoặc /video/….";
  if (request.headers.get("content-type")?.split(";")[0] !== "application/json") {
    return Response.json({ error: invalidLink }, { status: 400 });
  }
  const body = await request.json().catch(() => null);
  const id = typeof body?.url === "string" && body.url.length <= 2048
    ? getDouyinVideoId(body.url)
    : null;
  if (!id) return Response.json({ error: invalidLink }, { status: 400 });

  if (activeDownloads >= 2) {
    return Response.json({ error: "Máy chủ đang tải video khác. Hãy thử lại sau." }, { status: 429 });
  }
  activeDownloads++;

  let dir: string | undefined;
  let streaming = false;
  const cleanup = async () => {
    try {
      if (dir) await rm(dir, { recursive: true, force: true, maxRetries: 3 });
    } catch (error) {
      console.error("Không dọn được thư mục tải Douyin", error);
    } finally {
      activeDownloads--;
    }
  };

  try {
    dir = await mkdtemp(join(tmpdir(), "utility-douyin-"));
    const path = join(dir, "video.mp4");
    const cookiesFile = process.env.DOUYIN_COOKIES_FILE;
    const args = [
      "--ignore-config", "--no-plugin-dirs", "--use-extractors", "Douyin",
      "--no-playlist", "--no-progress", "--socket-timeout", "15", "--retries", "0",
      "--format", "best[ext=mp4][protocol=https]",
      "--max-filesize", String(maxBytes), "--output", path,
    ];
    if (cookiesFile) {
      const temporaryCookies = join(dir, "cookies.txt");
      try {
        await copyFile(cookiesFile, temporaryCookies);
      } catch {
        return Response.json({ error: "Máy chủ không đọc được tệp phiên Douyin đã cấu hình." }, { status: 503 });
      }
      args.push("--cookies", temporaryCookies);
    }

    try {
      await runDownloader(process.env.YT_DLP_PATH || "yt-dlp", [
        ...args, "--", `https://www.douyin.com/video/${id}`,
      ], { signal: request.signal, timeout: 120_000, windowsHide: true });
    } catch (error) {
      const failure = error as NodeJS.ErrnoException & { killed?: boolean };
      if (failure.code === "ENOENT") {
        return Response.json({ error: "Máy chủ chưa cài yt-dlp hoặc chưa cấu hình đúng YT_DLP_PATH." }, { status: 503 });
      }
      if (failure.killed && !request.signal.aborted) {
        return Response.json({ error: "Hết thời gian chờ tải video từ Douyin." }, { status: 504 });
      }
      return Response.json({
        error: "Không lấy được MP4 từ Douyin. Video có thể không khả dụng hoặc yêu cầu phiên truy cập hợp lệ. Hãy kiểm tra lại link.",
      }, { status: 502 });
    }

    const file = await stat(path).catch((error: NodeJS.ErrnoException) => {
      if (error.code !== "ENOENT") throw error;
      return null;
    });
    if (!file?.size || file.size > maxBytes) {
      return Response.json({ error: "Không có tệp MP4 tải được trong giới hạn 100 MiB." }, { status: 422 });
    }

    const stream = createReadStream(path, { signal: request.signal });
    stream.once("close", cleanup);
    streaming = true;
    return new Response(Readable.toWeb(stream) as ReadableStream<Uint8Array>, {
      headers: {
        "Content-Type": "video/mp4",
        "Content-Length": String(file.size),
        "Content-Disposition": `attachment; filename="douyin-${id}.mp4"`,
        "Cache-Control": "private, no-store",
      },
    });
  } finally {
    if (!streaming) await cleanup();
  }
}
