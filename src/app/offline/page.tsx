/* eslint-disable @next/next/no-html-link-for-pages -- sem conexão, a navegação precisa recarregar a página pelo service worker */
export const metadata = { title: "Sem internet" };

export default function Offline() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-4 px-6">
      <h1 className="text-2xl font-semibold">Sem internet</h1>
      <p className="text-muted-foreground">
        Esta página ainda não foi aberta neste aparelho. Produtos, clientes, vendas e orçamentos que você já visitou continuam disponíveis para consulta.
      </p>
      <div className="flex flex-wrap gap-2">
        <a href="/inicio" className="inline-flex h-11 items-center rounded-lg bg-primary px-4 font-medium text-primary-foreground">
          Início
        </a>
        <a href="/produtos" className="inline-flex h-11 items-center rounded-lg border border-border px-4 font-medium">
          Produtos
        </a>
        <a href="/vendas" className="inline-flex h-11 items-center rounded-lg border border-border px-4 font-medium">
          Vendas
        </a>
      </div>
    </main>
  );
}
