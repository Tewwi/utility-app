export function formatViewSourceUrl(url: string): string {
  const trimmed = url.trim();
  if (!trimmed) return "";
  if (trimmed.startsWith("view-source:")) {
    return trimmed;
  }
  return `view-source:${trimmed}`;
}
