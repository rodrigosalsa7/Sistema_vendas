import type { Metadata } from "next";
import Link from "next/link";
import { FormularioEntrar } from "./formulario";

export const metadata: Metadata = { title: "Entrar" };

const AVISOS: Record<string, string> = {
  inatividade: "Você saiu por ficar 30 minutos sem usar o app. Entre de novo.",
  senha: "Senha alterada. Entre com a nova senha.",
  link: "Esse link não vale mais. Peça um novo.",
  cadastro: "Cadastro criado. Entre com o e-mail e a senha que você escolheu.",
};

export default async function Entrar({ searchParams }: { searchParams: Promise<{ volta?: string; motivo?: string; erro?: string }> }) {
  const { volta, motivo, erro } = await searchParams;
  const aviso = AVISOS[motivo ?? erro ?? ""];
  return (
    <div className="space-y-7">
      <div className="space-y-1.5">
        <h1 className="font-display text-4xl tracking-tight">Entrar</h1>
        <p className="text-muted-foreground">Use o e-mail do seu cadastro ou do convite.</p>
      </div>
      {aviso && <p className="rounded-lg border border-border bg-card px-3 py-2.5 text-sm">{aviso}</p>}
      <FormularioEntrar volta={volta} />
      <div className="border-t border-border pt-5 text-center text-sm text-muted-foreground">
        É novo na equipe?{" "}
        <Link href="/cadastro" className="font-medium text-foreground underline-offset-4 hover:underline">
          Criar cadastro
        </Link>
      </div>
    </div>
  );
}
