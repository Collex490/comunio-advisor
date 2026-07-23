export function Loading() {
  return <div className="state-card">Daten werden geladen …</div>;
}

export function ErrorState({ message }: { message: string }) {
  return <div className="state-card state-card--error">API nicht verfügbar: {message}</div>;
}

export function PageIntro({ eyebrow, title, children }: {
  eyebrow: string;
  title: string;
  children?: React.ReactNode;
}) {
  return (
    <header className="page-intro">
      <span>{eyebrow}</span>
      <h1>{title}</h1>
      {children && <p>{children}</p>}
    </header>
  );
}
