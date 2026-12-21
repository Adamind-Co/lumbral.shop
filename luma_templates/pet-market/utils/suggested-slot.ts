/** Today as yyyy-mm-dd in the browser's local time (value for <input type="date" min>) */
export function todayInputValue(): string {
  const now = new Date();
  const mm = String(now.getMonth() + 1).padStart(2, "0");
  const dd = String(now.getDate()).padStart(2, "0");
  return `${now.getFullYear()}-${mm}-${dd}`;
}

/**
 * Human text for the customer's suggested slot, e.g. "lunes 22 de diciembre, en la tarde".
 * Returns null when nothing was chosen.
 */
export function formatSuggestedSlot(dateValue: string, windowLabel: string): string | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateValue);
  let dateText = "";
  if (match) {
    // Local noon avoids the previous-day shift UTC parsing causes in negative offsets
    const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]), 12);
    if (!Number.isNaN(date.getTime())) {
      dateText = date.toLocaleDateString("es-CO", {
        weekday: "long",
        day: "numeric",
        month: "long",
      });
    }
  }
  const parts = [dateText, windowLabel.trim()].filter(Boolean);
  if (parts.length === 0) return null;
  return parts.join(dateText && windowLabel ? ", " : "");
}
