import { Plus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Cabecalho } from "@/components/cabecalho";
import { Busca } from "@/components/comum/busca";
import { Selo } from "@/components/comum/selo";
import { Vazio } from "@/components/comum/vazio";
import { Button } from "@/components/ui/button";
import { contextoComEmpresa } from "@/lib/contexto";
import { dataCurta, diaSP, pode } from "@/lib/dominio";
import { termoBusca } from "@/lib/erros-banco";
import { formatarCentavos } from "@/lib/formatacao";
import { supabaseServidor } from "@/lib/supabase/server";
import { cn, um } from "@/lib/utils";

export const metadata: Metadata = { title: "Recibos" };

export default async function Recibos({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { q } = await searchParams;
  const ctx = await contextoComEmpresa();
  if (!pode.verValores(ctx)) redirect("/inicio?aviso=sem-permissao");
  const supabase = await supabaseServidor();
  const termo = termoBusca(q);

  let consulta = supabase
    .from("recibo")
    .select("id, numero, pagador_nome, valor_centavos, emitido_em, assinatura_path, arquivado_em, venda:venda_id(numero)")
    .eq("empresa_id", ctx.empresa.id)
    .order("emitido_em", { ascending: false })
    .limit(300);
  if (termo) consulta = consulta.or(`numero.ilike.%${termo}%,pagador_nome.ilike.%${termo}%`);
  const [{ data }, { count: semRecibo }] = await Promise.all([
    consulta,
    supabase.from("pagamento").select("id, recibo!left(id)", { count: "exact", head: true }).eq("empresa_id", ctx.empresa.id).eq("estornado", false).is("recibo", null),
  ]);

  return (
    <div className="max-w-4xl">
      <Cabecalho
        titulo="Recibos"
        descricao={semRecibo ? `${semRecibo} pagamento(s) ainda sem recibo.` : "Cada pagamento gera um recibo numerado, que pode ser assinado na tela."}
        acoes={
          pode.receber(ctx) && (
            <Button render={<Link href="/recibos/novo" />}>
              <Plus /> Emitir recibo
            </Button>
          )
        }
      />
      <div className="mb-4">
        <Busca placeholder="Número do recibo ou nome do pagador" />
      </div>
      {!data?.length ? (
        <Vazio titulo={termo ? "Nenhum recibo encontrado" : "Nenhum recibo ainda"} descricao={termo ? undefined : "Ao finalizar uma venda ou registrar um pagamento, o recibo sai junto."} />
      ) : (
        <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card">
          {data.map((r) => (
            <li key={r.id}>
              <Link href={`/recibos/${r.id}`} className={cn("flex min-h-16 items-center gap-3 px-4 py-2.5 hover:bg-muted/40", r.arquivado_em && "opacity-60")}>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{r.pagador_nome}</span>
                  <span className="block truncate text-sm text-muted-foreground codigo">
                    {r.numero} · {dataCurta(diaSP(r.emitido_em))} · {um(r.venda as unknown as { numero: string } | null)?.numero}
                  </span>
                </span>
                <span className="flex flex-col items-end gap-1">
                  <span className="font-medium codigo">{formatarCentavos(r.valor_centavos)}</span>
                  {r.arquivado_em ? <Selo tom="neutro">Sem validade</Selo> : r.assinatura_path ? <Selo tom="ok">Assinado</Selo> : <Selo tom="rascunho">Sem assinatura</Selo>}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
