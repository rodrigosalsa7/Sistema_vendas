import type { Metadata } from "next";
import { MinhaConta } from "./minha-conta";
import { Cabecalho } from "@/components/cabecalho";
import { obterContexto } from "@/lib/contexto";

export const metadata: Metadata = { title: "Minha conta" };

export default async function Conta() {
  const ctx = await obterContexto();

  return (
    <div className="max-w-2xl">
      <Cabecalho titulo="Minha conta" voltar={{ href: "/configuracoes", rotulo: "Configurações" }} />
      <MinhaConta
        nome={ctx.usuario.nome}
        email={ctx.usuario.email}
        telefone={ctx.usuario.telefone}
      />
    </div>
  );
}
