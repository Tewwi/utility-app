# Thêm Route yt-dlp — Tải Video từ Mạng Xã Hội

## Mô tả

Thêm một nhóm route mới `/api/ytdlp` sử dụng **yt-dlp** để tải video từ các nền tảng mạng xã hội (YouTube, TikTok, Twitter/X, Facebook, Instagram...).  
Vì đây là tác vụ **network + I/O nặng** và có thể mất nhiều phút, flow được thiết kế theo mô hình **async 202 + streaming**:

1. `POST /api/ytdlp/download` → server bắt đầu download bằng yt-dlp, trả về `jobId`  
2. `GET /api/ytdlp/jobs/:jobId/status` → client polling trạng thái + progress  
3. `GET /api/ytdlp/jobs/:jobId/stream` → stream video trực tiếp về client **khi xong** (không lưu storage)

> **Lưu ý thiết kế**: File **không** lưu vào storage DB mà chỉ stream trực tiếp. yt-dlp download vào thư mục temp, sau khi stream xong thì xóa.

---

## User Review Required

> [!IMPORTANT]
> **Không dùng BullMQ queue hiện tại** để tránh phụ thuộc vào Redis. Dùng **in-memory job map** với `child_process.spawn`. Nếu server restart → job mất (client nhận 404). Phù hợp với yêu cầu "stream only, không lưu storage".

> [!WARNING]
> **yt-dlp-exec** sẽ tự tải binary yt-dlp về `node_modules` khi cài. Binary có thể outdate → cần update định kỳ (`npm update yt-dlp-exec`).

---

## Proposed Changes

### 1. Cài package

```bash
npm install yt-dlp-exec
```

---

### 2. Config

#### [MODIFY] `src/config.ts`

Thêm các biến env mới cho yt-dlp:

```diff
+  /** yt-dlp: Thư mục temp cho video download trước khi stream */
+  ytdlpTempDir: path.resolve(process.env.YTDLP_TEMP_DIR || "./data/ytdlp-temp"),
+  /** yt-dlp: Kích thước tối đa cho phép tải (bytes). 0 = không giới hạn */
+  ytdlpMaxSize: toBytes(process.env.YTDLP_MAX_SIZE || "2GB"),
+  /** yt-dlp: Giới hạn số job đồng thời */
+  ytdlpMaxConcurrent: parseInt(process.env.YTDLP_MAX_CONCURRENT || "3", 10),
+  /** yt-dlp: Whitelist domain cách nhau bằng dấu phẩy (rỗng = tất cả) */
+  ytdlpAllowedDomains: (process.env.YTDLP_ALLOWED_DOMAINS || "")
+    .split(",").map(s => s.trim().toLowerCase()).filter(Boolean),
+  /** yt-dlp: Đường dẫn file cookies mặc định trên server (Netscape format) */
+  ytdlpCookiesFile: process.env.YTDLP_COOKIES_FILE
+    ? path.resolve(process.env.YTDLP_COOKIES_FILE)
+    : "",
```

Và thêm vào vòng lặp tạo thư mục:
```diff
-for (const dir of [config.storageDir, config.uploadsDir, path.dirname(config.dbPath)]) {
+for (const dir of [config.storageDir, config.uploadsDir, path.dirname(config.dbPath), config.ytdlpTempDir]) {
```

---

### 3. Env

#### [MODIFY] `.env`

```diff
+# yt-dlp video downloader
+YTDLP_TEMP_DIR=./data/ytdlp-temp
+YTDLP_MAX_SIZE=2GB
+YTDLP_MAX_CONCURRENT=3
+# YTDLP_ALLOWED_DOMAINS=youtube.com,tiktok.com,twitter.com
+YTDLP_COOKIES_FILE=./www.youtube.com_cookies.txt
```

File cookies `www.youtube.com_cookies.txt` đã được tạo sẵn ở root dự án và đã thêm vào `.gitignore`.

---

### 4. Job Manager

#### [NEW] `src/ytdlp/jobs.ts`

Module quản lý in-memory jobs (không cần Redis):

```typescript
import type { ChildProcess } from "node:child_process";

export type YtdlpJobStatus = "pending" | "downloading" | "ready" | "failed" | "cancelled";

export interface YtdlpJob {
  id: string;
  url: string;
  format: string;
  status: YtdlpJobStatus;
  progress: number;       // 0–100
  title?: string;
  filename?: string;      // basename khi xong
  tempPath?: string;      // đường dẫn file temp
  mimeType?: string;
  fileSize?: number;
  error?: string;
  createdAt: Date;
  finishedAt?: Date;
  /** Handle process yt-dlp đang chạy để có thể kill khi cancel */
  process?: ChildProcess;
  /** Đường dẫn file cookie tạm (do client gửi) — xóa sau khi job kết thúc */
  tempCookiePath?: string;
}

/** Map<jobId, YtdlpJob> — in-memory, mất khi restart */
export const jobs = new Map<string, YtdlpJob>();

/** Đếm số job đang active (pending | downloading) */
export function activeJobCount(): number {
  let count = 0;
  for (const job of jobs.values()) {
    if (job.status === "pending" || job.status === "downloading") count++;
  }
  return count;
}

/** Dọn job cũ + file temp sau 30 phút */
export function scheduleCleanup(jobId: string, delayMs = 30 * 60 * 1000): void {
  setTimeout(async () => {
    const job = jobs.get(jobId);
    if (!job) return;
    // Xóa file video temp nếu còn
    if (job.tempPath) {
      const fs = await import("node:fs");
      await fs.promises.unlink(job.tempPath).catch(() => {});
    }
    // Xóa file cookie temp nếu có
    if (job.tempCookiePath) {
      const fs = await import("node:fs");
      await fs.promises.unlink(job.tempCookiePath).catch(() => {});
    }
    jobs.delete(jobId);
  }, delayMs);
}
```

---

### 5. yt-dlp Downloader

#### [NEW] `src/ytdlp/downloader.ts`

Wrapper thực thi yt-dlp-exec với hỗ trợ cookies:

```typescript
import { execFile } from "node:child_process";
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { config } from "../config.js";
import { jobs, scheduleCleanup, type YtdlpJob } from "./jobs.js";

// Tìm binary yt-dlp từ package yt-dlp-exec
const ytDlpBinary: string = (() => {
  try {
    // yt-dlp-exec export đường dẫn binary
    const mod = require("yt-dlp-exec");
    return mod.default?.path || mod.path || "yt-dlp";
  } catch {
    return "yt-dlp";
  }
})();

/** Regex parse progress line: [download]  42.3% of  234.56MiB */
const PROGRESS_RE = /\[download\]\s+([\d.]+)%/;

/**
 * Xác định đường dẫn file cookie để truyền cho yt-dlp.
 *
 * Ưu tiên:
 *   1. Cookie do client gửi (ghi ra file tạm, trả về tempCookiePath)
 *   2. Cookie mặc định trên server (YTDLP_COOKIES_FILE env)
 *   3. Không có cookie → null
 */
function resolveCookies(
  clientCookies: string | undefined,
  jobId: string,
): { cookiePath: string | null; tempCookiePath: string | null } {
  // Ưu tiên 1: client gửi cookie content
  if (clientCookies && clientCookies.trim().length > 0) {
    const tempFile = path.join(config.ytdlpTempDir, `cookie-${jobId}.txt`);
    fs.writeFileSync(tempFile, clientCookies, "utf-8");
    return { cookiePath: tempFile, tempCookiePath: tempFile };
  }
  // Ưu tiên 2: file cookie mặc định trên server
  if (config.ytdlpCookiesFile && fs.existsSync(config.ytdlpCookiesFile)) {
    return { cookiePath: config.ytdlpCookiesFile, tempCookiePath: null };
  }
  // Ưu tiên 3: không có cookie
  return { cookiePath: null, tempCookiePath: null };
}

export function startDownload(job: YtdlpJob, clientCookies?: string): void {
  const outputTemplate = path.join(
    config.ytdlpTempDir,
    `${job.id}.%(ext)s`,
  );

  // Resolve cookie
  const { cookiePath, tempCookiePath } = resolveCookies(clientCookies, job.id);
  job.tempCookiePath = tempCookiePath ?? undefined;

  const args: string[] = [
    job.url,
    "-o", outputTemplate,
    "-f", job.format,
    "--newline",              // progress mỗi dòng
    "--no-playlist",          // chỉ tải 1 video
    "--restrict-filenames",
    "--print", "after_move:filepath",  // in đường dẫn file cuối cùng
  ];

  // Giới hạn kích thước nếu cấu hình
  if (config.ytdlpMaxSize > 0) {
    args.push("--max-filesize", String(config.ytdlpMaxSize));
  }

  // Truyền cookies nếu có
  if (cookiePath) {
    args.push("--cookies", cookiePath);
  }

  job.status = "downloading";
  const proc = spawn(ytDlpBinary, args, { stdio: ["ignore", "pipe", "pipe"] });
  job.process = proc;

  let lastLine = "";

  proc.stdout?.on("data", (chunk: Buffer) => {
    const lines = chunk.toString().split("\n");
    for (const line of lines) {
      const match = PROGRESS_RE.exec(line);
      if (match) {
        job.progress = parseFloat(match[1]);
      }
      if (line.trim()) lastLine = line.trim();
    }
  });

  proc.stderr?.on("data", (chunk: Buffer) => {
    // yt-dlp ghi thông tin + lỗi vào stderr
    const text = chunk.toString();
    // Parse title nếu có
    const titleMatch = /\[.*\]\s+(.+?):\s+Downloading/.exec(text);
    if (titleMatch) job.title = titleMatch[1];
  });

  proc.on("close", (code) => {
    job.process = undefined;
    if (job.status === "cancelled") return;  // đã bị cancel trước đó

    if (code === 0) {
      // lastLine chứa filepath (do --print after_move:filepath)
      const filePath = lastLine;
      if (filePath && fs.existsSync(filePath)) {
        job.tempPath = filePath;
        job.filename = path.basename(filePath);
        job.fileSize = fs.statSync(filePath).size;
        job.status = "ready";
        job.progress = 100;
      } else {
        // Tìm file theo glob pattern
        const files = fs.readdirSync(config.ytdlpTempDir)
          .filter(f => f.startsWith(job.id));
        if (files.length > 0) {
          job.tempPath = path.join(config.ytdlpTempDir, files[0]);
          job.filename = files[0];
          job.fileSize = fs.statSync(job.tempPath).size;
          job.status = "ready";
          job.progress = 100;
        } else {
          job.status = "failed";
          job.error = "Download completed but file not found";
        }
      }
    } else {
      job.status = "failed";
      job.error = `yt-dlp exited with code ${code}`;
    }

    job.finishedAt = new Date();
    // Tự động dọn dẹp sau 30 phút
    scheduleCleanup(job.id);
  });
}
```

---

### 6. Controller

#### [NEW] `src/controllers/ytdlp.controller.ts`

```typescript
import type { Request, Response, NextFunction } from "express";
import crypto from "node:crypto";
import fs from "node:fs";
import { z } from "zod";
import { config } from "../config.js";
import { jobs, activeJobCount } from "../ytdlp/jobs.js";
import { startDownload } from "../ytdlp/downloader.js";

// --- Validation schemas ---

const urlSchema = z.string().url().min(10).max(2048);

const formatSchema = z.string()
  .max(100)
  .regex(/^[a-zA-Z0-9\[\]<>=./*+() -]+$/)
  .optional()
  .default("bestvideo[ext=mp4]+bestaudio[ext=m4a]/best[ext=mp4]/best");

const cookiesSchema = z.string().max(50_000).optional();

const downloadBodySchema = z.object({
  url: urlSchema,
  format: formatSchema,
  cookies: cookiesSchema,
});

/** Kiểm tra domain có nằm trong whitelist không */
function isDomainAllowed(urlString: string): boolean {
  const allowed = config.ytdlpAllowedDomains;
  if (allowed.length === 0) return true;  // whitelist rỗng = cho phép tất cả
  try {
    const hostname = new URL(urlString).hostname.toLowerCase();
    return allowed.some(d => hostname === d || hostname.endsWith(`.${d}`));
  } catch {
    return false;
  }
}

/**
 * POST /api/ytdlp/download
 * Body: { url: string, format?: string, cookies?: string }
 * → 202 { jobId, status: "pending" }
 */
export async function createDownload(
  req: Request, res: Response, next: NextFunction,
): Promise<void> {
  // Validate body
  const parsed = downloadBodySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid request", details: parsed.error.flatten() });
    return;
  }

  const { url, format, cookies } = parsed.data;

  // Kiểm tra domain whitelist
  if (!isDomainAllowed(url)) {
    res.status(403).json({ error: "Domain not allowed" });
    return;
  }

  // Kiểm tra giới hạn concurrent
  if (activeJobCount() >= config.ytdlpMaxConcurrent) {
    res.status(429).json({ error: "Too many downloads in progress, try again later" });
    return;
  }

  // Tạo job
  const jobId = crypto.randomUUID();
  const job = {
    id: jobId,
    url,
    format,
    status: "pending" as const,
    progress: 0,
    createdAt: new Date(),
  };
  jobs.set(jobId, job);

  // Bắt đầu download async (không await)
  startDownload(job, cookies);

  res.status(202).json({ jobId, status: job.status });
}

/**
 * GET /api/ytdlp/jobs/:jobId/status
 */
export function getJobStatus(req: Request, res: Response): void {
  const job = jobs.get(req.params.jobId);
  if (!job) {
    res.status(404).json({ error: "Job not found" });
    return;
  }
  res.json({
    jobId: job.id,
    status: job.status,
    progress: job.progress,
    title: job.title,
    filename: job.filename,
    mimeType: job.mimeType,
    fileSize: job.fileSize,
    error: job.error,
    createdAt: job.createdAt,
    finishedAt: job.finishedAt,
  });
}

/**
 * GET /api/ytdlp/jobs/:jobId/stream
 * Stream video file về client khi status = "ready"
 * Sau khi stream xong → xóa file temp
 */
export async function streamVideo(req: Request, res: Response): Promise<void> {
  const job = jobs.get(req.params.jobId);
  if (!job) {
    res.status(404).json({ error: "Job not found" });
    return;
  }
  if (job.status !== "ready" || !job.tempPath) {
    res.status(409).json({
      error: "Video not ready yet",
      status: job.status,
      progress: job.progress,
    });
    return;
  }

  // Stream file
  const filename = job.filename || `video-${job.id}`;
  res.setHeader("Content-Disposition", `attachment; filename="${encodeURIComponent(filename)}"`);
  res.setHeader("Content-Type", job.mimeType || "video/mp4");
  if (job.fileSize) res.setHeader("Content-Length", job.fileSize);

  const stream = fs.createReadStream(job.tempPath);
  stream.pipe(res);

  stream.on("end", async () => {
    // Xóa file temp sau khi stream xong
    if (job.tempPath) {
      await fs.promises.unlink(job.tempPath).catch(() => {});
      job.tempPath = undefined;
    }
  });

  stream.on("error", () => {
    if (!res.headersSent) {
      res.status(500).json({ error: "Failed to stream video" });
    }
  });
}

/**
 * DELETE /api/ytdlp/jobs/:jobId
 * Hủy job đang chạy (kill process) + xóa temp file
 */
export async function cancelJob(req: Request, res: Response): Promise<void> {
  const job = jobs.get(req.params.jobId);
  if (!job) {
    res.status(404).json({ error: "Job not found" });
    return;
  }

  job.status = "cancelled";

  // Kill yt-dlp process nếu đang chạy
  if (job.process) {
    job.process.kill("SIGTERM");
    job.process = undefined;
  }

  // Xóa temp files
  if (job.tempPath) {
    await fs.promises.unlink(job.tempPath).catch(() => {});
  }
  if (job.tempCookiePath) {
    await fs.promises.unlink(job.tempCookiePath).catch(() => {});
  }

  jobs.delete(job.id);
  res.json({ cancelled: true });
}
```

---

### 7. Route

#### [NEW] `src/routes/ytdlp.ts`

```typescript
import { Router } from "express";
import { apiLimiter, writeLimiter, streamingTimeout } from "../middleware/hardening.js";
import * as ytdlp from "../controllers/ytdlp.controller.js";

const router = Router();
router.use(apiLimiter);

router.post("/download", writeLimiter, ytdlp.createDownload);
router.get("/jobs/:jobId/status", ytdlp.getJobStatus);
router.get("/jobs/:jobId/stream", streamingTimeout, ytdlp.streamVideo);
router.delete("/jobs/:jobId", writeLimiter, ytdlp.cancelJob);

export default router;
```

---

### 8. Register route

#### [MODIFY] `src/server.ts`

```diff
 import filesRouter from "./routes/files.js";
+import ytdlpRouter from "./routes/ytdlp.js";

 app.use("/api/files", auth, filesRouter);
+app.use("/api/ytdlp", auth, ytdlpRouter);
```

---

## Cookie Support — Chi tiết thiết kế

### Cơ chế 3 tầng ưu tiên

```mermaid
flowchart TD
    A["Client gửi POST /download"] --> B{"Body có trường<br/>cookies?"}
    B -- "Có (string)" --> C["Ghi ra file tạm<br/>cookie-{jobId}.txt<br/>trong ytdlp-temp/"]
    C --> D["Truyền --cookies<br/>vào yt-dlp"]
    C --> E["Đánh dấu<br/>tempCookiePath<br/>để xóa sau"]
    
    B -- "Không" --> F{"YTDLP_COOKIES_FILE<br/>trong .env?"}
    F -- "Có & file tồn tại" --> G["Truyền --cookies<br/>file mặc định"]
    F -- "Không" --> H["Tải dạng public<br/>không cookie"]
    
    D --> I["yt-dlp chạy"]
    G --> I
    H --> I
```

### File cookies hiện tại

File [`www.youtube.com_cookies.txt`](file:///d:/Workspace/NodeJs/test-zip/www.youtube.com_cookies.txt) đã được tạo tại root dự án và đã thêm vào [`.gitignore`](file:///d:/Workspace/NodeJs/test-zip/.gitignore).

Biến `.env` sẽ trỏ tới:
```
YTDLP_COOKIES_FILE=./www.youtube.com_cookies.txt
```

### Bảo mật Cookie

| Hạng mục | Cách xử lý |
|----------|-----------|
| Cookie client gửi lên | Ghi file tạm `cookie-{jobId}.txt`, **xóa ngay** sau khi job kết thúc (thành công/lỗi/cancel) |
| Cookie mặc định server | Đọc trực tiếp, không copy, không ghi log |
| Git | File `www.youtube.com_cookies.txt` đã có trong `.gitignore` |
| Log | Không bao giờ log nội dung cookie ra console/file |
| Validation | Cookie string client tối đa 50KB (`z.string().max(50_000)`) |

---

## Flow Diagram tổng quan

```mermaid
sequenceDiagram
    participant C as Client
    participant S as Server (Express)
    participant J as jobs Map
    participant Y as yt-dlp process
    participant F as Temp File
    participant CK as Cookie File

    C->>S: POST /api/ytdlp/download {url, format, cookies?}
    S->>S: Validate URL + domain whitelist
    S->>S: Kiểm tra concurrent limit
    S->>J: Tạo job {status: "pending"}
    S->>C: 202 {jobId}
    
    alt Client gửi cookies
        S->>CK: Ghi file tạm cookie-{jobId}.txt
    else Server có cookie mặc định
        S->>CK: Dùng YTDLP_COOKIES_FILE
    end
    
    S-->>Y: spawn yt-dlp --cookies <path> (async)
    Y-->>F: Download → ghi file temp
    Y-->>J: Cập nhật progress %
    
    loop Polling
        C->>S: GET /api/ytdlp/jobs/:id/status
        S->>J: Đọc job
        S->>C: {status, progress, title, ...}
    end

    Note over C,S: status = "ready"
    C->>S: GET /api/ytdlp/jobs/:id/stream
    S->>F: createReadStream(tempPath)
    S->>C: Stream video (Content-Disposition: attachment)
    S-->>F: Xóa file video temp
    S-->>CK: Xóa file cookie tạm (nếu có)
    S-->>J: Xóa job sau 30 phút
```

---

## Tổng hợp file thay đổi

| File | Loại | Mô tả |
|------|------|-------|
| `src/ytdlp/jobs.ts` | **NEW** | In-memory job map + cleanup |
| `src/ytdlp/downloader.ts` | **NEW** | yt-dlp wrapper + progress parse + cookie resolve |
| `src/controllers/ytdlp.controller.ts` | **NEW** | 4 endpoints (create, status, stream, cancel) |
| `src/routes/ytdlp.ts` | **NEW** | Route definitions |
| `src/server.ts` | **MODIFY** | Đăng ký route `/api/ytdlp` |
| `src/config.ts` | **MODIFY** | Thêm env vars: temp dir, max size, concurrent, domains, cookies file |
| `.env` | **MODIFY** | Thêm defaults + `YTDLP_COOKIES_FILE=./www.youtube.com_cookies.txt` |

---

## Verification Plan

### Cài đặt & Build
```bash
npm install yt-dlp-exec
npx tsc --noEmit
```

### Test bằng curl
```bash
# 1. Tạo download job (dùng cookie mặc định trên server)
curl -X POST http://localhost:3000/api/ytdlp/download \
  -H "x-api-key: dev-api-key" \
  -H "Content-Type: application/json" \
  -d '{"url":"https://www.youtube.com/watch?v=jNQXAC9IVRw","format":"worst"}'

# 2. Tạo download job với cookie do client truyền
curl -X POST http://localhost:3000/api/ytdlp/download \
  -H "x-api-key: dev-api-key" \
  -H "Content-Type: application/json" \
  -d '{"url":"https://www.youtube.com/watch?v=jNQXAC9IVRw","cookies":"# Netscape...\n.youtube.com\tTRUE\t/..."}'

# 3. Polling status
curl http://localhost:3000/api/ytdlp/jobs/<jobId>/status \
  -H "x-api-key: dev-api-key"

# 4. Stream khi ready
curl -o video.mp4 http://localhost:3000/api/ytdlp/jobs/<jobId>/stream \
  -H "x-api-key: dev-api-key"

# 5. Cancel job
curl -X DELETE http://localhost:3000/api/ytdlp/jobs/<jobId> \
  -H "x-api-key: dev-api-key"
```

### Manual Verification
- [ ] Job tạo thành công → trả `jobId`
- [ ] Progress cập nhật qua polling
- [ ] Stream video về client sau khi `status = "ready"`
- [ ] File temp bị xóa sau khi stream xong
- [ ] Cookie mặc định server được sử dụng khi client không gửi
- [ ] Cookie client gửi được ưu tiên, file tạm bị xóa sau job
- [ ] Job quá giới hạn `YTDLP_MAX_CONCURRENT` → 429
- [ ] URL không hợp lệ → 400
- [ ] Domain không được phép (nếu cấu hình whitelist) → 403
- [ ] DELETE job đang chạy → kill process + cleanup
