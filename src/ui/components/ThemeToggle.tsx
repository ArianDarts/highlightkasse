import { useTheme } from "../theme";

interface ThemeToggleProps {
  className?: string;
}

/**
 * Eindeutiger Umschalter zwischen Light Mode und Dark Mode.
 * Die Auswahl wird sofort gespeichert und beim nächsten Start wiederhergestellt.
 */
export function ThemeToggle({ className }: ThemeToggleProps) {
  const { theme, toggleTheme } = useTheme();
  const isDark = theme === "dark";
  const actionLabel = isDark ? "Light Mode aktivieren" : "Dark Mode aktivieren";

  return (
    <button
      type="button"
      className={className ? `theme-toggle ${className}` : "theme-toggle"}
      onClick={toggleTheme}
      aria-label={actionLabel}
      title={isDark ? "Zum Light Mode wechseln" : "Zum Dark Mode wechseln"}
    >
      <span className="theme-toggle__icon" aria-hidden="true">
        {isDark ? "☀" : "☾"}
      </span>
      <span className="theme-toggle__label">
        {isDark ? "Light Mode" : "Dark Mode"}
      </span>
    </button>
  );
}
