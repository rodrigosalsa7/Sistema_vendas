import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { BotaoEmitir } from "./emitir";
import { Cabecalho } from "@/components/cabecalho";
import { Vazio } from "@/components/comum/vazio";
import { contextoComEmpresa } from "@/lib/contexto";
import { FORMAS_PAGAMENTO, dataCurta, pode, type FormaPagamento } from "@/lib/dominio";
import { formatarCentavos } from "@/lib/formatacao";
import { supabaseServidor } from "@/lib/supabase/server";
import { um } from "@/lib/utils";

export const metadata: Metadata = { title: "Emitir recibo" };

export default async function NovoRecibo({ searchParams }: { searchParams: Promise<{ pagamento?: string }> }) {
  const { pagamento } = await searchParams;
  const ctx = await contextoComEmpresa();
  if (!pode.receber(ctx)) redirect("/inicio?aviso=sem-permissao");
  const supabase = await supabaseServidor();
  let consulta = supabase
    .from("pagamento")
    .select("id, data, valor_centavos, forma, pagador_nome, venda:venda_id(numero), recibo!left(id)")
    .eq("empresa_id", ctx.empresa.id)
    .eq("estornado", false)
    .is("recibo", null)
    .order("data", { ascending: false })
    .limit(200);
  if (pagamento) consulta = consulta.eq("id", pagamento);
  const { data } = await consulta;

  return (
    <div className="max-w-3xl">
      <Cabecalho titulo="Emitir recibo" descricao="Pagamentos registrados que ainda não têm recibo. Para um pagamento novo, registre-o na venda." voltar={{ href: "/recibos", rotulo: "Recibos" }} />
      {!data?.length ? (
        <Vazio titulo="Todos os pagamentos já têm recibo" descricao="Registre um pagamento numa venda para emitir um novo." />
      ) : (
        <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card">
          {data.map((p) => (
            <li key={p.id} className="flex min-h-16 items-center gap-3 px-4 py-2.5">
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium">{p.pagador_nome}</span>
                <span className="block truncate text-sm text-muted-foreground codigo">
                  {um(p.venda as unknown as { numero: string } | null)?.numero} · {dataCurta(p.data)} · {FORMAS_PAGAMENTO[p.forma as FormaPagamento]}
                </span>
              </span>
              <span className="font-medium codigo">{formatarCentavos(p.valor_centavos)}</span>
              <BotaoEmitir pagamentoId={p.id} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
