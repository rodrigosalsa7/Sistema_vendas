/** Aparece na hora do clique, enquanto a próxima tela carrega. */
export default function Carregando() {
  return (
    <div className="max-w-4xl animate-pulse space-y-6" role="status" aria-live="polite">
      <span className="sr-only">Carregando…</span>
      <div className="space-y-3">
        <div className="h-4 w-24 rounded bg-muted" />
        <div className="h-8 w-56 rounded-lg bg-muted" />
        <div className="h-4 w-72 max-w-full rounded bg-muted" />
      </div>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="h-20 rounded-xl bg-muted" />
        ))}
      </div>
      <div className="space-y-2 rounded-xl border border-border bg-card p-4">
        {[0, 1, 2, 3, 4].map((i) => (
          <div key={i} className="h-10 rounded-lg bg-muted/70" />
        ))}
      </div>
    </div>
  );
}
