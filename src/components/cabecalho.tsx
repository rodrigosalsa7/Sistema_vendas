import { ChevronLeft } from "lucide-react";
import Link from "next/link";

interface CabecalhoProps {
  titulo: string;
  descricao?: string;
  voltar?: { href: string; rotulo: string };
  acoes?: React.ReactNode;
}

export function Cabecalho({ titulo, descricao, voltar, acoes }: CabecalhoProps) {
  return (
    <header className="mb-6 space-y-3">
      {voltar && (
        <Link href={voltar.href} className="-ml-1 inline-flex h-9 items-center gap-1 rounded-md pr-2 text-sm text-muted-foreground hover:text-foreground">
          <ChevronLeft className="size-4" />
          {voltar.rotulo}
        </Link>
      )}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight text-balance md:text-[1.75rem]">{titulo}</h1>
          {descricao && <p className="max-w-prose text-sm text-muted-foreground">{descricao}</p>}
        </div>
        {acoes && <div className="flex shrink-0 gap-2">{acoes}</div>}
      </div>
    </header>
  );
}
