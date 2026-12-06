/**
 * Gemeinsame Anzeigeformate für Oberfläche und PDF-Exporte.
 *
 * Die Formatierung ist bewusst von der Fachlogik getrennt. Geldbeträge
 * werden ausschließlich über `formatEuro` aus der Domain formatiert.
 */
const dateFormatter = new Intl.DateTimeFormat("de-DE", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric"
});

/**
 * Parst reine Kalenderdaten (`YYYY-MM-DD`) bewusst als lokales Datum.
 *
 * `new Date("2026-12-05")` interpretiert die Zeichenkette als UTC-Mitternacht
 * und würde in Zeitzonen westlich von UTC den Vortag anzeigen. Spieltagsdaten
 * sind Kalendertage ohne Uhrzeit und dürfen nicht durch die Zeitzone wandern.
 */
function parseDate(value: string): Date {
  const dateOnly = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
  if (dateOnly) {
    return new Date(
      Number(dateOnly[1]),
      Number(dateOnly[2]) - 1,
      Number(dateOnly[3])
    );
  }
  return new Date(value);
}

/** Formatiert ein Datum als deutsches Datum (05.12.2026). */
export function formatGermanDate(
  value: string | Date | null | undefined
): string {
  if (value === null || value === undefined || value === "") {
    return "—";
  }
  const date = value instanceof Date ? value : parseDate(value);
  if (Number.isNaN(date.getTime())) {
    return typeof value === "string" ? value : "—";
  }
  return dateFormatter.format(date);
}

export function formatGermanDateTime(value: Date): string {
  return `${formatGermanDate(value)}, ${new Intl.DateTimeFormat("de-DE", {
    hour: "2-digit",
    minute: "2-digit"
  }).format(value)} Uhr`;
}
