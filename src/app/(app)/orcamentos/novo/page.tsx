import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { clienteDoBalcao, produtosDoBalcao } from "../../vender/dados";
import { Cabecalho } from "@/components/cabecalho";
import { Balcao } from "@/components/venda/balcao";
import { AJUSTES_VAZIOS } from "@/components/venda/tipos";
import { contextoComEmpresa } from "@/lib/contexto";
import { pode } from "@/lib/dominio";

export const metadata: Metadata = { title: "Novo orçamento" };

export default async function NovoOrcamento({ searchParams }: { searchParams: Promise<{ cliente?: string }> }) {
  const { cliente } = await searchParams;
  const ctx = await contextoComEmpresa();
  if (!pode.montarOrcamento(ctx)) redirect("/orcamentos?aviso=sem-permissao");
  const [produtos, clienteInicial] = await Promise.all([produtosDoBalcao(ctx.empresa.id), clienteDoBalcao(ctx.empresa.id, cliente)]);

  return (
    <div>
      <Cabecalho titulo="Novo orçamento" descricao="Toque nos produtos, ajuste desconto e frete e salve. Depois é só enviar." voltar={{ href: "/orcamentos", rotulo: "Orçamentos" }} />
      <Balcao
        modo="orcamento"
        empresaId={ctx.empresa.id}
        produtos={produtos}
        venderSemEstoque
        clienteInicial={clienteInicial}
        orcamento={{ id: null, linhas: [], ajustes: AJUSTES_VAZIOS, forma: null, parcelas: 1, validade: null, obsCliente: "", obsInternas: "" }}
        podeOrcar
        podeCadastrarCliente={pode.editarClientes(ctx)}
      />
    </div>
  );
}
