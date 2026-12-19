import { Database, ArrowDownToLine } from "lucide-react";
export type Source = "Campus Sim" | "UCI Research" | "Meter CSV";
export function Scope({
  source,
  window,
  full = false,
}: {
  source: Source;
  window: string;
  full?: boolean;
}) {
  const Icon = full ? ArrowDownToLine : Database;
  return (
    <div className="scope-note">
      <Icon aria-hidden="true" />
      <strong>{source}</strong>
      <span>{window}</span>
    </div>
  );
}
export function ExportScope() {
  return (
    <div className="export-scope">
      <Scope
        full
        source="Campus Sim"
        window="All buildings · Lifetime energy and all tickets"
      />
      <Scope
        full
        source="UCI Research"
        window="UCI 374 test scores · Full test split"
      />
      <p>
        Reports use UTC timestamps and cover the full periods above, independent
        of filters and the 60-sample display. Meter CSV uploads stay separate.
      </p>
    </div>
  );
}
