import { Building2 } from "lucide-react";
import { hostel } from "@/lib/public-hostel";

export function Brand({ consoleMode = false, name = hostel.name }: { name?: string; consoleMode?: boolean }) {
  return (
    <>
      <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-brand text-brand-ink">
        <Building2 size={21} strokeWidth={1.8} aria-hidden />
      </span>
      <span className={consoleMode ? "adm-nav-label" : ""}>
        <strong className="block text-sm font-semibold text-ink">{name}</strong>
        <span className="block text-caption text-muted">
          {consoleMode ? "Management console" : hostel.shortAddress}
        </span>
      </span>
    </>
  );
}
