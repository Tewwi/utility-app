"use client";

import { useMemo, useState } from "react";
import { Check, Copy, ExternalLink, Globe, RotateCcw } from "lucide-react";
import { formatViewSourceUrl } from "@/lib/media";

export function FacebookSourceViewer() {
  const [facebookUrl, setFacebookUrl] = useState("");
  const [copied, setCopied] = useState(false);

  // Chuẩn hóa link để mở trong tab mới (bỏ view-source: nếu có để trình duyệt không chặn)
  const cleanUrl = useMemo(() => {
    const trimmed = facebookUrl.trim();
    if (!trimmed) return "";
    return trimmed.replace(/^view-source:/i, "");
  }, [facebookUrl]);

  // Link có tiền tố view-source: dùng để sao chép
  const viewSourceUrl = useMemo(() => {
    return formatViewSourceUrl(cleanUrl);
  }, [cleanUrl]);

  async function handleCopyViewSource() {
    if (!viewSourceUrl) return;

    try {
      await navigator.clipboard.writeText(viewSourceUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // fallback
    }
  }

  return (
    <div className="flex flex-col gap-3 rounded-lg border border-border bg-card p-4 shadow-sm">
      <div className="flex flex-col justify-between gap-1 sm:flex-row sm:items-center">
        <div>
          <h2 className="font-heading text-sm font-semibold">
            Lấy nguồn Facebook (view-source:)
          </h2>
          <p className="text-xs text-muted-foreground">
            Dán link bài viết/video Facebook để chép link <code className="rounded bg-muted px-1 py-0.5 font-mono text-[11px]">view-source:</code> hoặc mở bài viết.
          </p>
        </div>
        {copied && (
          <span className="text-xs font-medium text-emerald-500">
            ✓ Đã chép link view-source! Dán vào thanh địa chỉ tab mới (Ctrl+T → Ctrl+V)
          </span>
        )}
      </div>

      {/* Dòng nhập link FB và 2 nút hành động */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3 text-muted-foreground">
            <Globe className="size-4" aria-hidden="true" />
          </div>
          <input
            type="url"
            value={facebookUrl}
            onChange={(e) => setFacebookUrl(e.target.value)}
            placeholder="Dán link Facebook tại đây (vd: https://www.facebook.com/share/v/...)"
            className="h-9 w-full rounded-md border border-input bg-background pl-9 pr-9 text-sm outline-none placeholder:text-muted-foreground focus:border-ring"
          />
          {facebookUrl && (
            <button
              type="button"
              onClick={() => setFacebookUrl("")}
              className="absolute inset-y-0 right-0 flex items-center pr-3 text-muted-foreground hover:text-foreground"
              title="Xóa"
            >
              <RotateCcw className="size-3.5" aria-hidden="true" />
            </button>
          )}
        </div>

        <div className="flex items-center gap-2">
          {/* Nút 1: Chép link view-source */}
          <button
            type="button"
            disabled={!viewSourceUrl}
            onClick={handleCopyViewSource}
            className="inline-flex h-9 items-center gap-1.5 rounded-md border border-border bg-background px-3 text-xs font-medium transition-colors hover:bg-accent disabled:cursor-not-allowed disabled:opacity-50"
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

          {/* Nút 2: Mở tab mới (mở URL bài viết Facebook trong tab mới) */}
          <a
            href={cleanUrl || "#"}
            target="_blank"
            rel="noopener noreferrer"
            className={`inline-flex h-9 items-center gap-1.5 rounded-md bg-primary px-3 text-xs font-medium text-primary-foreground transition-colors hover:bg-primary/90 ${
              !cleanUrl ? "pointer-events-none opacity-50" : ""
            }`}
            title="Mở bài viết Facebook trong tab mới (sau đó nhấn Ctrl+U để xem nguồn)"
          >
            <ExternalLink className="size-3.5" aria-hidden="true" />
            <span>Mở tab mới</span>
          </a>
        </div>
      </div>
    </div>
  );
}
