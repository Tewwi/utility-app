"use client";

import { Download } from "lucide-react";
import { useState, type FormEvent } from "react";
import { getDouyinVideoId } from "@/lib/media/get-douyin-video-id";

export function DouyinVideoDownload() {
  const [url, setUrl] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");

  async function download(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setStatus("");
    const id = getDouyinVideoId(url);
    if (!id) {
      setError("Nhập link Douyin dạng /jingxuan?modal_id=… hoặc /video/….");
      return;
    }

    setError("");
    setPending(true);
    try {
      const response = await fetch("/api/douyin-video", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: url.trim() }),
      });
      if (!response.ok) {
        const result = await response.json();
        setError(typeof result.error === "string" ? result.error : "Máy chủ không trả về video.");
        return;
      }

      const objectUrl = URL.createObjectURL(await response.blob());
      const link = document.createElement("a");
      link.href = objectUrl;
      link.download = `douyin-${id}.mp4`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(objectUrl), 60_000);
      setStatus("Đã gửi tệp MP4 cho trình duyệt để lưu.");
    } catch {
      setError("Không nhận được video từ máy chủ. Hãy thử lại.");
    } finally {
      setPending(false);
    }
  }

  return (
    <section className="rounded-lg border border-border bg-card p-5 md:p-6">
      <h2 className="font-heading text-lg font-semibold">Tải từ Douyin</h2>
      <p className="mt-1 max-w-xl text-sm leading-6 text-muted-foreground">
        Dán link bài đăng hoặc link mở video trong Jingxuan để tải MP4.
        Chỉ tải video bạn có quyền lưu.
      </p>
      <form className="mt-5 max-w-3xl" onSubmit={download}>
        <label htmlFor="douyin-url" className="text-sm font-medium">Link video Douyin</label>
        <div className="mt-2 flex flex-col gap-2 sm:flex-row">
          <input
            id="douyin-url"
            type="text"
            inputMode="url"
            autoComplete="off"
            spellCheck={false}
            required
            maxLength={2048}
            value={url}
            disabled={pending}
            aria-describedby="douyin-url-hint"
            onChange={(event) => {
              setUrl(event.target.value);
              setError("");
              setStatus("");
            }}
            className="h-10 min-w-0 rounded-md border border-border bg-background px-3 text-sm focus-visible:outline-2 focus-visible:outline-ring disabled:opacity-60 sm:flex-1"
          />
          <button
            type="submit"
            disabled={pending}
            className="inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-wait disabled:opacity-60"
          >
            <Download className="size-4" aria-hidden="true" />
            {pending ? "Đang tải video…" : "Tải video"}
          </button>
        </div>
        <p id="douyin-url-hint" className="mt-2 text-sm wrap-anywhere text-muted-foreground">
          Ví dụ: https://www.douyin.com/jingxuan?modal_id=7711933967120878874
        </p>
        {error && <p role="alert" className="mt-3 text-sm text-destructive">{error}</p>}
        <p role="status" className="text-sm text-muted-foreground empty:hidden not-empty:mt-3">
          {pending ? "Đang lấy video từ Douyin. Hãy giữ trang này mở." : status}
        </p>
      </form>
    </section>
  );
}
