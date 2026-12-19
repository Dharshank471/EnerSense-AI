import type { KeyboardEvent } from "react";
export function moveRow(e: KeyboardEvent<HTMLTableSectionElement>) {
  if (
    !["ArrowDown", "ArrowUp", "Home", "End"].includes(e.key) ||
    e.altKey ||
    e.ctrlKey ||
    e.metaKey ||
    e.shiftKey
  )
    return;
  const current = (e.target as HTMLElement).closest("tr");
  if (!current) return;
  const rows = Array.from(e.currentTarget.rows),
    index = rows.indexOf(current);
  const target =
    e.key === "Home"
      ? 0
      : e.key === "End"
        ? rows.length - 1
        : index + (e.key === "ArrowDown" ? 1 : -1);
  if (rows[target]) {
    e.preventDefault();
    rows[target].focus();
  }
}
export function TriageHelp() {
  return (
    <p className="keys">
      Focus a row, then use <kbd>↑</kbd> <kbd>↓</kbd> to scan and <kbd>Tab</kbd>{" "}
      to reach actions.
    </p>
  );
}
