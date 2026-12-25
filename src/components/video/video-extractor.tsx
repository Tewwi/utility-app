"use client";

import { Copy, Clock, Filter, Link2, RotateCcw, Video } from "lucide-react";
import { Tabs } from "radix-ui";
import { useMemo, useState } from "react";
import { formatDuration, getVideoLinks } from "@/lib/media";
import { getFacebookVideoCdnUrl } from "@/lib/media/get-facebook-video-cdn-url";
import { useVideoDurationFilter } from "@/hooks/use-video-duration-filter";
import { DouyinVideoDownload } from "./douyin-video-download";
import { FacebookSourceViewer } from "./facebook-source-viewer";

type VideoExtractorProps = {
  utility: {
    title: string;
    description: string;
    category: string;
    accent: string;
  };
  details: readonly string[];
};

export function VideoExtractor({ utility, details }: VideoExtractorProps) {
  const [tab, setTab] = useState("source");
  const [sourceText, setSourceText] = useState("");
  const [filterEnabled, setFilterEnabled] = useState(true);
  const rawVideoLinks = useMemo(() => getVideoLinks(sourceText), [sourceText]);
  const {
    filteredLinks,
    durations,
    failedLinks,
    recordDuration,
    markAsFailed,
    excludedCount,
    failedCount,
  } = useVideoDurationFilter(rawVideoLinks, 2, filterEnabled);
  const outputText = filteredLinks.join("\n");

  async function copyLinks() {
    if (!outputText) return;

    await navigator.clipboard.writeText(outputText);
  }

  const tabClassName =
    "rounded-md px-3 py-2 text-sm font-medium text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring data-[state=active]:bg-background data-[state=active]:text-foreground data-[state=active]:shadow-sm";

  return (
    <Tabs.Root value={tab} onValueChange={setTab} className="mx-auto flex w-full max-w-7xl flex-col gap-6">
      <section className="flex flex-col justify-between gap-4 rounded-lg border border-border bg-card p-5 shadow-sm md:flex-row md:items-center">
        <div className="flex items-start gap-4">
          <div
            className={`flex size-11 items-center justify-center rounded-md ${utility.accent}`}
          >
            <Video className="size-5" aria-hidden="true" />
          </div>
          <div>
            <p className="text-sm font-medium text-muted-foreground">
              {utility.category}
            </p>
            <h1 className="font-heading text-2xl font-semibold leading-9 md:text-3xl">
              {utility.title}
            </h1>
            <p className="mt-1 max-w-2xl text-sm leading-6 text-muted-foreground">
              {utility.description}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-2" hidden={tab !== "source"}>
          <button
            type="button"
            className="inline-flex h-9 items-center gap-2 rounded-md border border-border bg-background px-3 text-sm font-medium transition-colors hover:bg-accent"
            onClick={() => setSourceText("")}
          >
            <RotateCcw className="size-4" aria-hidden="true" />
            Reset
          </button>
          <button
            type="button"
            className="inline-flex h-9 items-center gap-2 rounded-md bg-primary px-3 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-50"
            disabled={!outputText}
            onClick={copyLinks}
          >
            <Copy className="size-4" aria-hidden="true" />
            Copy links
          </button>
        </div>
      </section>

      <Tabs.List aria-label="Công cụ video" className="flex w-fit max-w-full gap-1 rounded-lg border border-border bg-muted p-1">
        <Tabs.Trigger value="source" className={tabClassName}>Trích link từ mã nguồn</Tabs.Trigger>
        <Tabs.Trigger value="douyin" className={tabClassName}>Tải từ Douyin</Tabs.Trigger>
      </Tabs.List>

      <Tabs.Content value="douyin" forceMount className="data-[state=inactive]:hidden">
        <DouyinVideoDownload />
      </Tabs.Content>

      <Tabs.Content value="source" forceMount className="flex flex-col gap-6 data-[state=inactive]:hidden">
      {/* Section nhập link Facebook và sao chép view-source: */}
      <FacebookSourceViewer />

      <section className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(380px,0.9fr)]">
        <div className="rounded-lg border border-border bg-card p-4 shadow-sm">
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-heading text-base font-semibold">
              Source input
            </h2>
            <span className="text-xs text-muted-foreground">
              {sourceText.length.toLocaleString()} chars
            </span>
          </div>
          <textarea
            value={sourceText}
            onChange={(event) => setSourceText(event.target.value)}
            placeholder={`Paste HTML, JSON, or a src value here.
              <video src="https://cdn.example.com/movie.mp4"></video>
              <source src="https:\\/\\/cdn.example.com\\/clip.webm">`}
            className="mt-4 min-h-96 w-full resize-y rounded-md border border-input bg-background p-4 font-mono text-sm leading-6 outline-none placeholder:text-muted-foreground focus:border-ring"
          />
        </div>

        <div className="rounded-lg border border-border bg-card p-4 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
            <h2 className="font-heading text-base font-semibold">
              Preview videos
            </h2>
            <div className="flex flex-wrap items-center gap-2 text-xs">
              {failedCount > 0 && (
                <span className="text-[11px] font-medium text-destructive">
                  Đã lọc {failedCount} video lỗi
                </span>
              )}
              {excludedCount > 0 && (
                <span className="text-[11px] font-medium text-amber-500">
                  Đã loại {excludedCount} video &lt; 2s
                </span>
              )}
              <span className="text-muted-foreground">
                {filteredLinks.length} found
              </span>
            </div>
          </div>

          <label className="mt-2 inline-flex min-h-8 cursor-pointer items-center gap-2 text-sm text-foreground">
            <input
              type="checkbox"
              checked={filterEnabled}
              onChange={(event) => setFilterEnabled(event.target.checked)}
              className="size-4 shrink-0 cursor-pointer accent-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            />
            Ẩn video lỗi hoặc dưới 2 giây
          </label>

          <div className="mt-2 min-h-96 space-y-4 rounded-md border border-dashed border-border bg-muted/40 p-3 max-h-75 overflow-auto">
            {filteredLinks.length > 0 ? (
              filteredLinks.map((link, index) => (
                <div
                  key={link}
                  className="overflow-hidden rounded-md border border-border bg-background"
                >
                  <div className="relative aspect-video bg-black">
                    {failedLinks[link] ? (
                      <p className="grid h-full place-items-center p-4 text-center text-sm text-white">
                        Không tải được bản xem trước. Bạn vẫn có thể mở link gốc bên dưới.
                      </p>
                    ) : (
                      <video
                        src={
                          getFacebookVideoCdnUrl(link)
                            ? `/api/facebook-video?url=${encodeURIComponent(link)}`
                            : link
                        }
                        controls
                        playsInline
                        preload="metadata"
                        className="h-full w-full"
                        onLoadedMetadata={(e) =>
                          recordDuration(link, e.currentTarget.duration)
                        }
                        onError={() => markAsFailed(link)}
                      />
                    )}
                    {durations[link] !== undefined && durations[link] > 0 && (
                      <div className="pointer-events-none absolute bottom-2 right-2 flex items-center gap-1 rounded bg-black/80 px-2 py-0.5 font-mono text-[11px] font-medium text-white shadow-sm backdrop-blur-xs">
                        <Clock className="size-3 text-muted-foreground" aria-hidden="true" />
                        {formatDuration(durations[link])}
                      </div>
                    )}
                  </div>
                  <div className="flex items-start gap-2 p-3">
                    <Video
                      className="mt-0.5 size-4 shrink-0 text-muted-foreground"
                      aria-hidden="true"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs font-medium text-muted-foreground">
                          Video {index + 1}
                        </p>
                        {durations[link] !== undefined && (
                          <span className="text-[11px] font-mono text-muted-foreground">
                            {durations[link].toFixed(1)}s
                          </span>
                        )}
                      </div>
                      <a
                        href={link}
                        target="_blank"
                        rel="noreferrer"
                        className="mt-1 block truncate font-mono text-xs text-primary hover:underline"
                      >
                        {link}
                      </a>
                    </div>
                    <Link2
                      className="mt-0.5 size-4 shrink-0 text-muted-foreground"
                      aria-hidden="true"
                    />
                  </div>
                </div>
              ))
            ) : rawVideoLinks.length > 0 && (excludedCount > 0 || failedCount > 0) ? (
              <div className="flex min-h-80 flex-col items-center justify-center gap-2 rounded-md border border-border bg-background px-4 text-center text-sm leading-6 text-muted-foreground">
                <Filter className="size-8 text-amber-500/80" aria-hidden="true" />
                <p className="font-medium text-foreground">
                  Đã tự động loại bỏ {excludedCount + failedCount} video không hợp lệ
                </p>
                <p className="max-w-sm text-xs">
                  {failedCount > 0 && `Đã loại ${failedCount} video bị lỗi phát / link chết. `}
                  {excludedCount > 0 && `Đã loại ${excludedCount} video có thời lượng dưới 2 giây.`}
                </p>
              </div>
            ) : (
              <div className="flex min-h-80 items-center justify-center rounded-md border border-border bg-background px-4 text-center text-sm leading-6 text-muted-foreground">
                Paste source text to extract and preview video links.
              </div>
            )}
          </div>
        </div>
      </section>

      <section className="grid gap-4 md:grid-cols-3">
        {details.map((detail) => (
          <div
            key={detail}
            className="rounded-lg border border-border bg-card p-4 text-sm leading-6 text-muted-foreground shadow-sm"
          >
            {detail}
          </div>
        ))}
      </section>
      </Tabs.Content>
    </Tabs.Root>
  );
}
