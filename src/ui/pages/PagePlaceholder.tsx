interface PagePlaceholderProps {
  eyebrow?: string;
  title: string;
  description: string;
  emptyTitle: string;
  emptyHint: string;
}

export function PagePlaceholder({
  eyebrow = "Arbeitspaket 2 · Grundgerüst",
  title,
  description,
  emptyTitle,
  emptyHint
}: PagePlaceholderProps) {
  return (
    <section className="page" aria-labelledby="page-title">
      <header className="page__header">
        <p className="eyebrow">{eyebrow}</p>
        <h1 id="page-title">{title}</h1>
        <p className="muted">{description}</p>
      </header>

      <div className="empty-panel">
        <span className="empty-panel__mark" aria-hidden="true">
          ·
        </span>
        <h2>{emptyTitle}</h2>
        <p className="muted">{emptyHint}</p>
      </div>
    </section>
  );
}
