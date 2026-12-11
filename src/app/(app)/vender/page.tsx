import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { clienteDoBalcao, produtosDoBalcao, venderSemEstoque } from "./dados";
import { Balcao } from "@/components/venda/balcao";
import { contextoComEmpresa } from "@/lib/contexto";
import { pode } from "@/lib/dominio";

export const metadata: Metadata = { title: "Vender" };

export default async function Vender({ searchParams }: { searchParams: Promise<{ cliente?: string }> }) {
  const { cliente } = await searchParams;
  const ctx = await contextoComEmpresa();
  if (!pode.vender(ctx)) redirect("/inicio?aviso=sem-permissao");
  const [produtos, clienteInicial, semEstoque] = await Promise.all([produtosDoBalcao(ctx.empresa.id), clienteDoBalcao(ctx.empresa.id, cliente), venderSemEstoque(ctx.empresa.id)]);

  return (
    <div>
      <h1 className="sr-only">Vender</h1>
      <Balcao
        key={clienteInicial?.id ?? "balcao"}
        modo="venda"
        empresaId={ctx.empresa.id}
        produtos={produtos}
        venderSemEstoque={semEstoque}
        clienteInicial={clienteInicial}
        podeOrcar={pode.montarOrcamento(ctx)}
        podeCadastrarCliente={pode.editarClientes(ctx)}
      />
    </div>
  );
}
