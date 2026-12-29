export default function Loading() {
  return (
    <div role="status" className="space-y-4">
      <span className="sr-only">Loading console data…</span>
      <div className="h-7 w-56 rounded bg-surface-3" />
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        {[1, 2, 3, 4].map((id) => (
          <div key={id} className="h-24 rounded-card bg-surface-3 motion-safe:animate-pulse" />
        ))}
      </div>
      <div className="h-64 rounded-card border border-line bg-surface" />
    </div>
  );
}
