/** Placeholder with the tool's rough height while its code loads, so the page doesn't jump. */
export function ToolLoading() {
  return (
    <div className="card flex min-h-[420px] items-center justify-center" aria-busy="true">
      <span className="h-6 w-6 animate-spin rounded-full border-2 border-line-strong border-t-accent motion-reduce:animate-none" aria-hidden="true" />
      <span className="sr-only">Loading the tool…</span>
    </div>
  );
}
