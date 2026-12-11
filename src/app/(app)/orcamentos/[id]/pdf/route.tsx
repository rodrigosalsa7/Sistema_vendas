import { Image, Text, View } from "@react-pdf/renderer";
import { urlFotoProduto } from "@/lib/arquivos";
import { dividirEmParcelas } from "@/lib/calculos";
import { contextoComEmpresa } from "@/lib/contexto";
import { FORMAS_VENDA, dataCurta, numeroComRevisao, pode, type FormaVenda } from "@/lib/dominio";
import { formatarCentavos, formatarCpf, formatarTelefone, nomeArquivoDocumento } from "@/lib/formatacao";
import { DocumentoPdf, LINHA, SUAVE, carregarEmpresaPdf, estilos, respostaPdf } from "@/lib/pdf/base";
import { supabaseServidor } from "@/lib/supabase/server";
import { um } from "@/lib/utils";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ctx = await contextoComEmpresa();
  if (!pode.verValores(ctx)) return new Response("Sem permissão", { status: 403 });
  const supabase = await supabaseServidor();

  const { data: o } = await supabase.from("orcamento").select("*, cliente:cliente_id(nome, cpf, telefone, email)").eq("id", id).eq("empresa_id", ctx.empresa.id).maybeSingle();
  if (!o) return new Response("Orçamento não encontrado", { status: 404 });

  const [empresa, { data: itens }] = await Promise.all([
    carregarEmpresaPdf(ctx.empresa.id),
    supabase.from("orcamento_item").select("id, codigo, descricao, quantidade, preco_unitario_centavos, brinde, produto:produto_id(foto_path)").eq("orcamento_id", id).is("arquivado_em", null).order("ordem"),
  ]);
  if (!empresa) return new Response("Empresa não encontrada", { status: 404 });

  const cliente = um(o.cliente as { nome: string; cpf: string | null; telefone: string | null; email: string | null } | null);
  const numero = numeroComRevisao(o.numero, o.revisao);
  const cor = empresa.cor_primaria || "#2754c5";
  const parcelas = o.forma_pagamento && o.parcelas > 1 ? dividirEmParcelas(o.valor_total_centavos, o.parcelas) : [];

  const documento = (
    <DocumentoPdf titulo={`Orçamento ${numero}`} empresa={empresa} rodape={`Orçamento ${numero}${o.validade ? ` · válido até ${dataCurta(o.validade)}` : ""}`}>
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "flex-end" }}>
        <View>
          <Text style={estilos.titulo}>Orçamento</Text>
          <Text style={estilos.subtitulo}>
            Nº {numero} · emitido em {dataCurta(o.criado_em)}
          </Text>
        </View>
        {o.validade && (
          <View style={{ backgroundColor: cor, color: "#fff", borderRadius: 4, paddingHorizontal: 8, paddingVertical: 4 }}>
            <Text style={{ fontSize: 8.5, fontFamily: "Helvetica-Bold" }}>Válido até {dataCurta(o.validade)}</Text>
          </View>
        )}
      </View>

      <View style={[estilos.secao, estilos.caixa, { flexDirection: "row", flexWrap: "wrap" }]}>
        <View style={{ width: "50%" }}>
          <Text style={{ fontSize: 7.5, color: SUAVE }}>Cliente</Text>
          <Text style={estilos.negrito}>{cliente?.nome ?? "Cliente"}</Text>
          {cliente?.cpf && <Text style={estilos.suave}>CPF {formatarCpf(cliente.cpf)}</Text>}
        </View>
        <View style={{ width: "50%" }}>
          <Text style={{ fontSize: 7.5, color: SUAVE }}>Contato</Text>
          <Text>{[formatarTelefone(cliente?.telefone), cliente?.email].filter(Boolean).join(" · ") || "-"}</Text>
        </View>
      </View>

      <View style={estilos.secao}>
        <Text style={estilos.secaoTitulo}>Itens</Text>
        <View style={[estilos.linha, { borderBottomColor: cor, borderBottomWidth: 1 }]}>
          <Text style={[estilos.negrito, { flex: 1 }]}>Produto</Text>
          <Text style={[estilos.negrito, { width: 40, textAlign: "center" }]}>Qtd</Text>
          <Text style={[estilos.negrito, estilos.direita, { width: 70 }]}>Unitário</Text>
          <Text style={[estilos.negrito, estilos.direita, { width: 80 }]}>Total</Text>
        </View>
        {(itens ?? []).map((i) => {
          const foto = urlFotoProduto(um(i.produto as unknown as { foto_path: string | null } | null)?.foto_path);
          return (
            <View key={i.id} style={[estilos.linha, { alignItems: "center" }]} wrap={false}>
              <View style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: 8 }}>
                {/* eslint-disable-next-line jsx-a11y/alt-text */}
                {foto ? <Image src={foto} style={{ width: 30, height: 30, objectFit: "cover", borderRadius: 3 }} /> : <View style={{ width: 30, height: 30, backgroundColor: LINHA, borderRadius: 3 }} />}
                <View style={{ flex: 1 }}>
                  <Text>{i.descricao}</Text>
                  {i.codigo && <Text style={{ fontSize: 7.5, color: SUAVE }}>Cód. {i.codigo}</Text>}
                </View>
              </View>
              <Text style={{ width: 40, textAlign: "center" }}>{i.quantidade}</Text>
              <Text style={[estilos.direita, { width: 70 }]}>{formatarCentavos(i.preco_unitario_centavos)}</Text>
              <Text style={[estilos.direita, { width: 80 }, i.brinde ? { color: "#1f8a4c", fontFamily: "Helvetica-Bold" } : {}]}>{i.brinde ? "BRINDE" : formatarCentavos(i.quantidade * i.preco_unitario_centavos)}</Text>
            </View>
          );
        })}
      </View>

      <View style={{ marginTop: 12, marginLeft: "auto", width: 230 }} wrap={false}>
        <Linha rotulo="Subtotal" valor={formatarCentavos(o.subtotal_centavos)} />
        {o.desconto_aplicado_centavos > 0 && <Linha rotulo={`Desconto${o.desconto_tipo === "pct" ? ` (${Number(o.desconto_pct).toLocaleString("pt-BR")}%)` : ""}`} valor={`- ${formatarCentavos(o.desconto_aplicado_centavos)}`} />}
        {(o.frete_centavos > 0 || o.frete_cortesia) && <Linha rotulo="Frete" valor={o.frete_cortesia ? "Cortesia" : formatarCentavos(o.frete_cobrado_centavos)} />}
        <View style={{ flexDirection: "row", justifyContent: "space-between", marginTop: 4, paddingTop: 6, borderTopWidth: 1.5, borderTopColor: cor }}>
          <Text style={[estilos.negrito, { fontSize: 12 }]}>Total</Text>
          <Text style={[estilos.negrito, { fontSize: 14, color: cor }]}>{formatarCentavos(o.valor_total_centavos)}</Text>
        </View>
        {o.forma_pagamento && (
          <Text style={[estilos.suave, estilos.direita, { marginTop: 3 }]}>
            {FORMAS_VENDA[o.forma_pagamento as FormaVenda]}
            {parcelas.length ? ` em ${o.parcelas}x de ${formatarCentavos(parcelas[0])}` : ""}
          </Text>
        )}
      </View>

      {(o.observacoes_cliente || empresa.condicoes_orcamento || empresa.chave_pix) && (
        <View style={[estilos.secao, { gap: 8 }]} wrap={false}>
          {o.observacoes_cliente && (
            <View>
              <Text style={estilos.secaoTitulo}>Observações</Text>
              <Text>{o.observacoes_cliente}</Text>
            </View>
          )}
          {empresa.condicoes_orcamento && (
            <View>
              <Text style={estilos.secaoTitulo}>Condições</Text>
              <Text style={estilos.suave}>{empresa.condicoes_orcamento}</Text>
            </View>
          )}
          {empresa.chave_pix && <Text style={estilos.suave}>Chave Pix: {empresa.chave_pix}</Text>}
        </View>
      )}

      <View style={{ marginTop: 40, flexDirection: "row", justifyContent: "center" }} wrap={false}>
        <View style={{ width: 260, borderTopWidth: 0.8, borderTopColor: SUAVE, paddingTop: 4, alignItems: "center" }}>
          <Text>De acordo: {cliente?.nome ?? ""}</Text>
          <Text style={{ fontSize: 7.5, color: SUAVE }}>Data: ____/____/______</Text>
        </View>
      </View>
    </DocumentoPdf>
  );

  return respostaPdf(documento, nomeArquivoDocumento("Orçamento", numero, cliente?.nome));
}

function Linha({ rotulo, valor }: { rotulo: string; valor: string }) {
  return (
    <View style={{ flexDirection: "row", justifyContent: "space-between", paddingVertical: 2 }}>
      <Text style={estilos.suave}>{rotulo}</Text>
      <Text>{valor}</Text>
    </View>
  );
}
