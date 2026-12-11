import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Assinatura } from "./assinatura";
import { CompartilharPdf } from "@/components/comum/compartilhar";
import { linkTemporario } from "@/lib/arquivos";
import { contextoComEmpresa } from "@/lib/contexto";
import { FORMAS_PAGAMENTO, dataCurta, diaSP, pode, type FormaPagamento } from "@/lib/dominio";
import { formatarCentavos, formatarCpf, nomeArquivoDocumento, primeiroNome } from "@/lib/formatacao";
import { valorPorExtenso } from "@/lib/calculos";
import { supabaseServidor } from "@/lib/supabase/server";
import { um } from "@/lib/utils";

export const metadata: Metadata = { title: "Recibo" };

export default async function PaginaRecibo({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ctx = await contextoComEmpresa();
  if (!pode.verValores(ctx)) redirect("/inicio?aviso=sem-permissao");
  const supabase = await supabaseServidor();
  const { data: r } = await supabase
    .from("recibo")
    .select("id, numero, pagador_nome, pagador_cpf, valor_centavos, valor_extenso, emitido_em, local_emissao, assinatura_path, arquivado_em, venda:venda_id(id, numero, criado_em, cliente_id), pagamento:pagamento_id(forma, parcelas_cartao, troco_centavos, data, estornado, motivo_estorno)")
    .eq("id", id)
    .eq("empresa_id", ctx.empresa.id)
    .maybeSingle();
  if (!r) notFound();
  const venda = um(r.venda as unknown as { id: string; numero: string; criado_em: string; cliente_id: string | null })!;
  const pagamento = um(r.pagamento as unknown as { forma: string; parcelas_cartao: number; troco_centavos: number; data: string; estornado: boolean; motivo_estorno: string | null })!;
  const [{ data: cliente }, assinatura] = await Promise.all([
    venda.cliente_id ? supabase.from("cliente").select("telefone, email").eq("id", venda.cliente_id).maybeSingle() : Promise.resolve({ data: null as { telefone: string | null; email: string | null } | null }),
    linkTemporario("assinaturas", r.assinatura_path),
  ]);
  const forma = `${FORMAS_PAGAMENTO[pagamento.forma as FormaPagamento]}${pagamento.forma === "credito" && pagamento.parcelas_cartao > 1 ? ` em ${pagamento.parcelas_cartao}x` : ""}`;

  return (
    <div className="max-w-2xl space-y-6">
      <Link href={`/vendas/${venda.id}`} className="-ml-1 inline-flex h-9 items-center text-sm text-muted-foreground hover:text-foreground">
        ‹ Venda {venda.numero}
      </Link>

      {r.arquivado_em && (
        <p className="rounded-lg bg-atraso-suave px-3 py-2 text-sm text-atraso">Este recibo não vale mais: o pagamento foi estornado{pagamento.motivo_estorno ? ` (${pagamento.motivo_estorno})` : ""}.</p>
      )}

      <article className="space-y-5 rounded-2xl border border-border bg-card p-5 shadow-sm md:p-8">
        <header className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs tracking-widest text-muted-foreground uppercase">Recibo</p>
            <h1 className="text-xl font-semibold codigo">{r.numero}</h1>
          </div>
          <p className="text-2xl font-semibold tracking-tight codigo">{formatarCentavos(r.valor_centavos)}</p>
        </header>
        <p className="leading-relaxed">
          Recebemos de <strong>{r.pagador_nome}</strong>
          {r.pagador_cpf && <span className="codigo">, CPF {formatarCpf(r.pagador_cpf)}</span>}, a importância de <strong className="codigo">{formatarCentavos(r.valor_centavos)}</strong> ({valorPorExtenso(r.valor_centavos)}), referente à compra {venda.numero} de {dataCurta(diaSP(venda.criado_em))}, pago via {forma.toLowerCase()} em {dataCurta(pagamento.data)}.
          {pagamento.troco_centavos > 0 && <span className="text-muted-foreground"> Troco de {formatarCentavos(pagamento.troco_centavos)}.</span>}
        </p>
        <p className="text-sm text-muted-foreground">
          {r.local_emissao ? `${r.local_emissao}, ` : ""}
          {dataCurta(diaSP(r.emitido_em))}
        </p>
        {assinatura && (
          <figure className="space-y-1 pt-2">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={assinatura} alt={`Assinatura de ${r.pagador_nome}`} className="h-24 w-auto" />
            <figcaption className="border-t border-border pt-1 text-xs text-muted-foreground">{r.pagador_nome}</figcaption>
          </figure>
        )}
      </article>

      {!r.arquivado_em && !r.assinatura_path && pode.receber(ctx) && (
        <section className="space-y-2">
          <h2 className="font-semibold">Assinatura do pagador</h2>
          <p className="text-sm text-muted-foreground">Passe o celular para {primeiroNome(r.pagador_nome)} assinar. Depois de confirmada, a assinatura não pode ser trocada.</p>
          <Assinatura reciboId={r.id} />
        </section>
      )}

      {!r.arquivado_em && (
        <section className="space-y-2">
          <h2 className="font-semibold">Enviar</h2>
          <CompartilharPdf
            url={`/recibos/${r.id}/pdf`}
            nomeArquivo={nomeArquivoDocumento("Recibo", r.numero, r.pagador_nome)}
            mensagem={`Olá, ${primeiroNome(r.pagador_nome)}! Segue o recibo ${r.numero} de ${formatarCentavos(r.valor_centavos)}. Obrigado pela compra!`}
            telefone={cliente?.telefone}
            email={cliente?.email}
          />
        </section>
      )}
    </div>
  );
}
