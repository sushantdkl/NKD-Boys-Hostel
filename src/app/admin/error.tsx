"use client";

export default function ErrorPage({ retry }: { retry: () => void }) {
  return (
    <section
      data-scope="admin"
      role="alert"
      className="mx-auto my-8 max-w-lg rounded-card border border-line bg-surface p-6 text-ink"
    >
      <h2 className="text-section font-semibold">Unable to load this view</h2>
      <p className="my-3 text-muted">
        Check your connection and try again. If you just saved changes, check the record before submitting again.
      </p>
      <button onClick={retry} className="rounded-lg bg-brand px-4 py-2 text-brand-ink">
        Try again
      </button>
    </section>
  );
}
