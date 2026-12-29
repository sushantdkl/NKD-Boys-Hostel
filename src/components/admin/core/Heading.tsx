import type { ReactNode } from "react";

type Heading = { title: ReactNode; subtitle?: ReactNode; children?: ReactNode };

export function PageHeader({ title, subtitle, meta, children }: Heading & { meta?: ReactNode }) {
  return (
    <header className="mb-4 flex flex-wrap items-center justify-between gap-3">
      <div>
        <h1 className="text-title font-semibold tracking-tight text-ink">{title}</h1>
        {subtitle && <p className="mt-1 max-w-3xl text-body text-muted">{subtitle}</p>}
        {meta && <div className="mt-2 flex flex-wrap gap-2 text-caption text-muted">{meta}</div>}
      </div>
      {children && <div className="flex flex-wrap gap-2">{children}</div>}
    </header>
  );
}

export function SectionTitle({ title, subtitle, children }: Heading) {
  return (
    <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
      <div>
        <h2 className="text-section font-semibold text-ink">{title}</h2>
        {subtitle && <p className="mt-1 text-caption text-muted">{subtitle}</p>}
      </div>
      {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
    </div>
  );
}
