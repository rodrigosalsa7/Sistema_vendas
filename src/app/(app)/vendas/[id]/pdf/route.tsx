import { Text, View } from "@react-pdf/renderer";
import { contextoComEmpresa } from "@/lib/contexto";
import { FORMAS_PAGAMENTO, FORMAS_VENDA, dataCurta, pode, type FormaPagamento, type FormaVenda } from "@/lib/dominio";
import { formatarCentavos, formatarCpf, formatarDataHora, formatarTelefone, nomeArquivoDocumento } from "@/lib/formatacao";
import { DocumentoPdf, SUAVE, carregarEmpresaPdf, estilos, respostaPdf } from "@/lib/pdf/base";
import { supabaseServidor } from "@/lib/supabase/server";

/** Comprovante da compra (não fiscal): itens, totais, pagamentos e parcelas em aberto. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ctx = await contextoComEmpresa();
  if (!pode.verValores(ctx)) return new Response("Sem permissão", { status: 403 });
  const supabase = await supabaseServidor();

  const { data: v } = await supabase.from("venda_v").select("*").eq("id", id).eq("empresa_id", ctx.empresa.id).maybeSingle();
  if (!v) return new Response("Venda não encontrada", { status: 404 });

  const [empresa, { data: itens }, { data: pagamentos }, { data: parcelas }] = await Promise.all([
    carregarEmpresaPdf(ctx.empresa.id),
    supabase.from("venda_item").select("id, codigo, descricao, quantidade, preco_unitario_centavos, brinde").eq("venda_id", id).order("ordem"),
    supabase.from("pagamento").select("id, data, valor_centavos, forma, parcelas_cartao, troco_centavos").eq("venda_id", id).eq("estornado", false).order("data"),
    supabase.from("parcela_prevista").select("numero, vencimento, valor_centavos").eq("venda_id", id).is("arquivado_em", null).order("numero"),
  ]);
  if (!empresa) return new Response("Empresa não encontrada", { status: 404 });

  const cor = empresa.cor_primaria || "#2754c5";
  const cancelada = v.status === "cancelada";
  let acumulado = 0;
  const emAberto = (parcelas ?? []).filter((p) => {
    acumulado += p.valor_centavos;
    return acumulado > v.valor_pago_centavos;
  });

  const documento = (
    <DocumentoPdf titulo={`Compra ${v.numero}`} empresa={empresa} rodape={`Compra ${v.numero} · documento sem valor fiscal`} carimbo={cancelada ? "CANCELADA" : undefined}>
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "flex-end" }}>
        <View>
          <Text style={estilos.titulo}>Comprovante de compra</Text>
          <Text style={estilos.subtitulo}>
            Nº {v.numero} · {formatarDataHora(v.criado_em)}
            {v.vendedor_nome ? ` · atendido por ${v.vendedor_nome}` : ""}
          </Text>
        </View>
        <View style={{ backgroundColor: v.saldo_centavos > 0 && !cancelada ? "#b7791f" : cor, color: "#fff", borderRadius: 4, paddingHorizontal: 8, paddingVertical: 4 }}>
          <Text style={{ fontSize: 8.5, fontFamily: "Helvetica-Bold" }}>{cancelada ? "CANCELADA" : v.saldo_centavos > 0 ? `SALDO ${formatarCentavos(v.saldo_centavos)}` : "PAGO"}</Text>
        </View>
      </View>

      {v.cliente_nome && (
        <View style={[estilos.secao, estilos.caixa]}>
          <Text style={{ fontSize: 7.5, color: SUAVE }}>Cliente</Text>
          <Text style={estilos.negrito}>{v.cliente_nome}</Text>
          <Text style={estilos.suave}>{[v.cliente_cpf && `CPF ${formatarCpf(v.cliente_cpf)}`, formatarTelefone(v.cliente_telefone)].filter(Boolean).join(" · ")}</Text>
        </View>
      )}

      <View style={estilos.secao}>
        <View style={[estilos.linha, { borderBottomColor: cor, borderBottomWidth: 1 }]}>
          <Text style={[estilos.negrito, { flex: 1 }]}>Produto</Text>
          <Text style={[estilos.negrito, { width: 40, textAlign: "center" }]}>Qtd</Text>
          <Text style={[estilos.negrito, estilos.direita, { width: 70 }]}>Unitário</Text>
          <Text style={[estilos.negrito, estilos.direita, { width: 80 }]}>Total</Text>
        </View>
        {(itens ?? []).map((i) => (
          <View key={i.id} style={estilos.linha} wrap={false}>
            <Text style={{ flex: 1 }}>
              {i.descricao}
              {i.codigo ? <Text style={{ color: SUAVE, fontSize: 7.5 }}> · {i.codigo}</Text> : null}
            </Text>
            <Text style={{ width: 40, textAlign: "center" }}>{i.quantidade}</Text>
            <Text style={[estilos.direita, { width: 70 }]}>{formatarCentavos(i.preco_unitario_centavos)}</Text>
            <Text style={[estilos.direita, { width: 80 }, i.brinde ? { color: "#1f8a4c", fontFamily: "Helvetica-Bold" } : {}]}>{i.brinde ? "BRINDE" : formatarCentavos(i.quantidade * i.preco_unitario_centavos)}</Text>
          </View>
        ))}
      </View>

      <View style={{ marginTop: 12, marginLeft: "auto", width: 230 }} wrap={false}>
        <Linha rotulo="Subtotal" valor={formatarCentavos(v.subtotal_centavos)} />
        {v.desconto_aplicado_centavos > 0 && <Linha rotulo="Desconto" valor={`- ${formatarCentavos(v.desconto_aplicado_centavos)}`} />}
        {(v.frete_centavos > 0 || v.frete_cortesia) && <Linha rotulo="Frete" valor={v.frete_cortesia ? "Cortesia" : formatarCentavos(v.frete_centavos)} />}
        <View style={{ flexDirection: "row", justifyContent: "space-between", marginTop: 4, paddingTop: 6, borderTopWidth: 1.5, borderTopColor: cor }}>
          <Text style={[estilos.negrito, { fontSize: 12 }]}>Total</Text>
          <Text style={[estilos.negrito, { fontSize: 14, color: cor }]}>{formatarCentavos(v.valor_total_centavos)}</Text>
        </View>
        {v.forma_pagamento && (
          <Text style={[estilos.suave, estilos.direita, { marginTop: 3 }]}>
            {FORMAS_VENDA[v.forma_pagamento as FormaVenda]}
            {v.parcelas > 1 ? ` em ${v.parcelas}x` : ""}
          </Text>
        )}
      </View>

      {(pagamentos?.length ?? 0) > 0 && (
        <View style={estilos.secao} wrap={false}>
          <Text style={estilos.secaoTitulo}>Pagamentos</Text>
          {pagamentos!.map((p) => (
            <View key={p.id} style={estilos.linha}>
              <Text style={{ flex: 1 }}>
                {dataCurta(p.data)} · {FORMAS_PAGAMENTO[p.forma as FormaPagamento] ?? p.forma}
                {p.parcelas_cartao > 1 ? ` ${p.parcelas_cartao}x` : ""}
                {p.troco_centavos > 0 ? ` · troco ${formatarCentavos(p.troco_centavos)}` : ""}
              </Text>
              <Text>{formatarCentavos(p.valor_centavos)}</Text>
            </View>
          ))}
        </View>
      )}

      {!cancelada && emAberto.length > 0 && (
        <View style={estilos.secao} wrap={false}>
          <Text style={estilos.secaoTitulo}>Parcelas a pagar</Text>
          {emAberto.map((p) => (
            <View key={p.numero} style={estilos.linha}>
              <Text style={{ flex: 1 }}>
                {p.numero}ª parcela · vence em {dataCurta(p.vencimento)}
              </Text>
              <Text>{formatarCentavos(p.valor_centavos)}</Text>
            </View>
          ))}
          {empresa.chave_pix && <Text style={[estilos.suave, { marginTop: 4 }]}>Pague pelo Pix: {empresa.chave_pix}</Text>}
        </View>
      )}

      {empresa.politica_troca && (
        <View style={[estilos.secao, estilos.caixa]} wrap={false}>
          <Text style={estilos.secaoTitulo}>Trocas e devoluções</Text>
          <Text style={[estilos.suave, { fontSize: 8 }]}>{empresa.politica_troca}</Text>
        </View>
      )}

      <Text style={{ marginTop: 18, textAlign: "center", color: cor, fontFamily: "Helvetica-Bold" }}>Obrigado pela preferência!</Text>
    </DocumentoPdf>
  );

  return respostaPdf(documento, nomeArquivoDocumento("Compra", v.numero, v.cliente_nome));
}

function Linha({ rotulo, valor }: { rotulo: string; valor: string }) {
  return (
    <View style={{ flexDirection: "row", justifyContent: "space-between", paddingVertical: 2 }}>
      <Text style={estilos.suave}>{rotulo}</Text>
      <Text>{valor}</Text>
    </View>
  );
}
