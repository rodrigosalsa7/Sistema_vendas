import Link from "next/link";

export default function NaoEncontrado() {
  return (
    <main className="grid min-h-[70dvh] place-items-center p-6 text-center">
      <div className="max-w-sm space-y-3">
        <p className="font-display text-5xl">Não encontrado</p>
        <p className="text-muted-foreground">Essa página não existe ou você não tem acesso a ela nesta empresa.</p>
        <Link href="/inicio" className="inline-flex h-11 items-center rounded-lg bg-primary px-4 font-medium text-primary-foreground">
          Ir para o início
        </Link>
      </div>
    </main>
  );
}
