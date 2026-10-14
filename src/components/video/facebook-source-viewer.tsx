"use client";

import { useState } from "react";
import {
  AlertCircle,
  Check,
  Copy,
  ExternalLink,
  Globe,
  Loader2,
  RotateCcw,
  Sparkles,
} from "lucide-react";
import { formatViewSourceUrl } from "@/lib/media";

type FacebookSourceViewerProps = {
  onApplySource?: (source: string) => void;
};

export function FacebookSourceViewer({
  onApplySource,
}: FacebookSourceViewerProps) {
  const [facebookUrl, setFacebookUrl] = useState("");
  const [copied, setCopied] = useState(false);
  const [isFetching, setIsFetching] = useState(false);
  const [fetchStatus, setFetchStatus] = useState<string | null>(null);

  const viewSourceUrl = formatViewSourceUrl(facebookUrl);

  async function handleCopyViewSource() {
    if (!viewSourceUrl) return;

    try {
      await navigator.clipboard.writeText(viewSourceUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setFetchStatus("Không thể sao chép vào clipboard");
    }
  }

  async function handleFetchSource() {
    if (!facebookUrl.trim()) return;

    setIsFetching(true);
    setFetchStatus(null);

    try {
      const res = await fetch("/api/fetch-source", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: facebookUrl }),
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || "Không thể tải mã nguồn");
      }

      if (data.html && onApplySource) {
        onApplySource(data.html);
        setFetchStatus("Đã tải và điền mã nguồn thành công vào ô Source input bên dưới!");
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Đã có lỗi xảy ra";
      setFetchStatus(`Lỗi: ${msg}`);
    } finally {
      setIsFetching(false);
    }
  }

  return (
    <div className="flex flex-col gap-4 rounded-lg border border-border bg-card p-5 shadow-sm">
      <div>
        <h2 className="font-heading text-base font-semibold">
          Lấy nguồn Facebook (view-source:)
        </h2>
        <p className="mt-1 text-xs text-muted-foreground">
          Nhập đường dẫn bài viết/video Facebook để hiển thị mã nguồn trang qua iframe view-source hoặc tự động trích xuất.
        </p>
      </div>

      {/* Dòng nhập link FB */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3 text-muted-foreground">
            <Globe className="size-4" aria-hidden="true" />
          </div>
          <input
            type="url"
            value={facebookUrl}
            onChange={(e) => {
              setFacebookUrl(e.target.value);
              setFetchStatus(null);
            }}
            placeholder="Dán link Facebook tại đây (vd: https://www.facebook.com/watch/?v=...)"
            className="h-10 w-full rounded-md border border-input bg-background pl-9 pr-9 text-sm outline-none placeholder:text-muted-foreground focus:border-ring"
          />
          {facebookUrl && (
            <button
              type="button"
              onClick={() => {
                setFacebookUrl("");
                setFetchStatus(null);
              }}
              className="absolute inset-y-0 right-0 flex items-center pr-3 text-muted-foreground hover:text-foreground"
              title="Xóa"
            >
              <RotateCcw className="size-3.5" aria-hidden="true" />
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={!viewSourceUrl}
            onClick={handleCopyViewSource}
            className="inline-flex h-10 items-center gap-1.5 rounded-md border border-border bg-background px-3 text-xs font-medium transition-colors hover:bg-accent disabled:cursor-not-allowed disabled:opacity-50"
            title="Sao chép link view-source:"
          >
            {copied ? (
              <>
                <Check className="size-3.5 text-emerald-500" aria-hidden="true" />
                <span className="text-emerald-500">Đã chép</span>
              </>
            ) : (
              <>
                <Copy className="size-3.5" aria-hidden="true" />
                <span>Chép link view-source</span>
              </>
            )}
          </button>

          <a
            href={viewSourceUrl || "#"}
            target="_blank"
            rel="noreferrer"
            className={`inline-flex h-10 items-center gap-1.5 rounded-md border border-border bg-background px-3 text-xs font-medium transition-colors hover:bg-accent ${
              !viewSourceUrl ? "pointer-events-none opacity-50" : ""
            }`}
            title="Mở tab mới với view-source:"
          >
            <ExternalLink className="size-3.5" aria-hidden="true" />
            <span>Mở tab mới</span>
          </a>

          {onApplySource && (
            <button
              type="button"
              disabled={!facebookUrl.trim() || isFetching}
              onClick={handleFetchSource}
              className="inline-flex h-10 items-center gap-1.5 rounded-md bg-primary px-3 text-xs font-medium text-primary-foreground transition-colors hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-50"
              title="Tải mã nguồn và tự động điền vào ô bên dưới"
            >
              {isFetching ? (
                <>
                  <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
                  <span>Đang tải...</span>
                </>
              ) : (
                <>
                  <Sparkles className="size-3.5" aria-hidden="true" />
                  <span>Tự động lấy HTML</span>
                </>
              )}
            </button>
          )}
        </div>
      </div>

      {fetchStatus && (
        <div
          className={`flex items-center gap-2 rounded-md p-3 text-xs ${
            fetchStatus.startsWith("Lỗi")
              ? "bg-destructive/10 text-destructive border border-destructive/20"
              : "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20"
          }`}
        >
          <AlertCircle className="size-4 shrink-0" aria-hidden="true" />
          <span>{fetchStatus}</span>
        </div>
      )}

      {/* Section gắn iframe view-source: */}
      <div className="flex flex-col gap-2 rounded-md border border-border bg-muted/20 p-3">
        <div className="flex items-center justify-between text-xs text-muted-foreground">
          <span className="font-mono">
            {viewSourceUrl ? (
              <span className="text-foreground font-semibold truncate max-w-xl inline-block align-bottom">
                {viewSourceUrl}
              </span>
            ) : (
              "iframe view-source: [chưa nhập link]"
            )}
          </span>
          <span className="text-[11px]">Trình xem iframe</span>
        </div>

        {viewSourceUrl ? (
          <div className="relative overflow-hidden rounded-md border border-border bg-background">
            <iframe
              key={viewSourceUrl}
              src={viewSourceUrl}
              title="Facebook Page Source Viewer"
              className="h-80 w-full bg-white dark:bg-zinc-950 font-mono text-xs"
            />
          </div>
        ) : (
          <div className="flex h-36 items-center justify-center rounded-md border border-dashed border-border bg-background/50 text-center text-xs text-muted-foreground">
            Nhập link Facebook ở trên để nhúng và xem mã nguồn qua iframe view-source:
          </div>
        )}

        <div className="flex items-start gap-2 rounded bg-muted/60 p-2.5 text-[11px] leading-5 text-muted-foreground">
          <AlertCircle className="mt-0.5 size-3.5 shrink-0 text-amber-500" aria-hidden="true" />
          <div>
            <strong>Lưu ý về trình duyệt:</strong> Một số trình duyệt (như Google Chrome, Microsoft Edge) có cơ chế bảo mật chặn tải giao thức <code className="rounded bg-muted px-1 py-0.5 font-mono text-[10px]">view-source:</code> trực tiếp bên trong iframe. Nếu iframe không hiển thị, bạn chỉ cần bấm nút <strong>Chép link view-source</strong> rồi dán vào thanh địa chỉ của tab mới (nhấn <kbd className="rounded border border-border bg-card px-1 py-0.5">Ctrl+A</kbd> và <kbd className="rounded border border-border bg-card px-1 py-0.5">Ctrl+C</kbd>), sau đó dán vào ô <strong>Source input</strong> bên dưới; hoặc bấm <strong>Tự động lấy HTML</strong>.
          </div>
        </div>
      </div>
    </div>
  );
}
