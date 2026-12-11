import { Image, Text, View } from "@react-pdf/renderer";
import { linkTemporario } from "@/lib/arquivos";
import { valorPorExtenso } from "@/lib/calculos";
import { contextoComEmpresa } from "@/lib/contexto";
import { FORMAS_PAGAMENTO, dataCurta, diaSP, pode, type FormaPagamento } from "@/lib/dominio";
import { formatarCentavos, formatarCnpj, formatarCpf, nomeArquivoDocumento } from "@/lib/formatacao";
import { DocumentoPdf, LINHA, SUAVE, carregarEmpresaPdf, estilos, respostaPdf } from "@/lib/pdf/base";
import { supabaseServidor } from "@/lib/supabase/server";
import { um } from "@/lib/utils";

const ITENS_NO_RECIBO = 8;

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ctx = await contextoComEmpresa();
  if (!pode.verValores(ctx)) return new Response("Sem permissão", { status: 403 });
  const supabase = await supabaseServidor();
  const { data: r } = await supabase
    .from("recibo")
    .select("id, numero, pagador_nome, pagador_cpf, valor_centavos, valor_extenso, emitido_em, local_emissao, assinatura_path, arquivado_em, venda:venda_id(id, numero, criado_em, orcamento_numero, valor_total_centavos), pagamento:pagamento_id(forma, parcelas_cartao, troco_centavos, data, criado_em)")
    .eq("id", id)
    .eq("empresa_id", ctx.empresa.id)
    .maybeSingle();
  if (!r) return new Response("Recibo não encontrado", { status: 404 });
  if (r.arquivado_em) return new Response("Recibo sem validade (pagamento estornado)", { status: 410 });
  const venda = um(r.venda as unknown as { id: string; numero: string; criado_em: string; orcamento_numero: string | null; valor_total_centavos: number })!;
  const pg = um(r.pagamento as unknown as { forma: string; parcelas_cartao: number; troco_centavos: number; data: string; criado_em: string })!;

  const [empresa, assinatura, { data: itens }, { data: pagos }] = await Promise.all([
    carregarEmpresaPdf(ctx.empresa.id),
    linkTemporario("assinaturas", r.assinatura_path, 120),
    supabase.from("venda_item").select("codigo, descricao, quantidade, preco_unitario_centavos, brinde").eq("venda_id", venda.id).order("ordem"),
    supabase.from("pagamento").select("valor_centavos, data, criado_em").eq("venda_id", venda.id).eq("estornado", false),
  ]);
  if (!empresa) return new Response("Empresa não encontrada", { status: 404 });

  // Resumo até este pagamento: pagos (não estornados) até a data/hora dele.
  const pagoAte = (pagos ?? []).filter((x) => x.data < pg.data || (x.data === pg.data && x.criado_em <= pg.criado_em)).reduce((t, x) => t + x.valor_centavos, 0);
  const saldo = Math.max(0, venda.valor_total_centavos - pagoAte);
  const forma = `${FORMAS_PAGAMENTO[pg.forma as FormaPagamento]}${pg.forma === "credito" && pg.parcelas_cartao > 1 ? ` em ${pg.parcelas_cartao}x` : ""}`.toLowerCase();
  const lista = itens ?? [];
  const mostrados = lista.slice(0, ITENS_NO_RECIBO);
  const cor = empresa.cor_primaria || undefined;

  const documento = (
    <DocumentoPdf titulo={`Recibo ${r.numero}`} empresa={empresa} rodape={`Recibo ${r.numero} · venda ${venda.numero}`}>
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "flex-end", marginTop: 4 }}>
        <View>
          <Text style={estilos.titulo}>Recibo</Text>
          <Text style={estilos.subtitulo}>Nº {r.numero}</Text>
        </View>
        <Text style={{ fontFamily: "Helvetica-Bold", fontSize: 18, color: cor }}>{formatarCentavos(r.valor_centavos)}</Text>
      </View>

      <View style={[estilos.secao, estilos.caixa, { padding: 16 }]}>
        <Text style={{ fontSize: 11, lineHeight: 1.7 }}>
          Recebemos de <Text style={estilos.negrito}>{r.pagador_nome}</Text>
          {r.pagador_cpf ? `, CPF ${formatarCpf(r.pagador_cpf)}` : ""}, a importância de <Text style={estilos.negrito}>{formatarCentavos(r.valor_centavos)}</Text> ({r.valor_extenso || valorPorExtenso(r.valor_centavos)}), referente à compra {venda.numero} de {dataCurta(diaSP(venda.criado_em))}
          {venda.orcamento_numero ? ` (orçamento ${venda.orcamento_numero})` : ""}, pago via {forma} em {dataCurta(pg.data)}.
        </Text>
        {pg.troco_centavos > 0 && <Text style={{ marginTop: 6, fontSize: 9, color: SUAVE }}>Recebido em dinheiro {formatarCentavos(r.valor_centavos + pg.troco_centavos)} · troco {formatarCentavos(pg.troco_centavos)}.</Text>}
        <Text style={{ marginTop: 10, fontSize: 11 }}>Para clareza, firmamos o presente.</Text>
      </View>

      {mostrados.length > 0 && (
        <View style={estilos.secao} wrap={false}>
          <Text style={estilos.secaoTitulo}>Itens da compra</Text>
          {mostrados.map((i, n) => (
            <View key={n} style={estilos.linha}>
              <Text style={{ width: 44, color: SUAVE }}>{i.codigo ?? ""}</Text>
              <Text style={{ flex: 1 }}>
                {i.quantidade}× {i.descricao}
                {i.brinde ? " (brinde)" : ""}
              </Text>
              <Text style={[estilos.direita, { width: 80 }]}>{i.brinde ? "—" : formatarCentavos(i.quantidade * i.preco_unitario_centavos)}</Text>
            </View>
          ))}
          {lista.length > mostrados.length && <Text style={{ marginTop: 4, fontSize: 8, color: SUAVE }}>+ {lista.length - mostrados.length} outro(s) item(ns) na venda {venda.numero}.</Text>}
        </View>
      )}

      <View style={[estilos.secao, { flexDirection: "row", gap: 10 }]} wrap={false}>
        {[
          ["Total da compra", formatarCentavos(venda.valor_total_centavos)],
          ["Pago até esta data", formatarCentavos(pagoAte)],
          ["Saldo", saldo === 0 ? "QUITADO" : formatarCentavos(saldo)],
        ].map(([rotulo, valor]) => (
          <View key={rotulo} style={{ flex: 1, borderWidth: 0.8, borderColor: LINHA, borderRadius: 6, padding: 8 }}>
            <Text style={{ fontSize: 7.5, color: SUAVE }}>{rotulo}</Text>
            <Text style={[estilos.negrito, { fontSize: 11, marginTop: 2 }]}>{valor}</Text>
          </View>
        ))}
      </View>

      <Text style={[estilos.secao, { textAlign: "right" }]}>
        {r.local_emissao ? `${r.local_emissao}, ` : ""}
        {dataCurta(diaSP(r.emitido_em))}
      </Text>

      <View style={{ flexDirection: "row", gap: 30, marginTop: 40 }} wrap={false}>
        <View style={{ flex: 1, alignItems: "center" }}>
          <View style={{ height: 60, justifyContent: "flex-end" }} />
          <View style={{ borderTopWidth: 0.8, borderTopColor: LINHA, alignSelf: "stretch", paddingTop: 4, alignItems: "center" }}>
            <Text style={estilos.negrito}>{empresa.responsavel_nome || empresa.nome_fantasia}</Text>
            <Text style={{ fontSize: 8, color: SUAVE }}>
              {empresa.responsavel_cpf ? `CPF ${formatarCpf(empresa.responsavel_cpf)} · ` : ""}
              {empresa.razao_social}
              {empresa.cnpj ? ` · CNPJ ${formatarCnpj(empresa.cnpj)}` : ""}
            </Text>
          </View>
        </View>
        <View style={{ flex: 1, alignItems: "center" }}>
          <View style={{ height: 60, justifyContent: "flex-end", alignItems: "center" }}>
            {/* eslint-disable-next-line jsx-a11y/alt-text */}
            {assinatura && <Image src={assinatura} style={{ height: 56, objectFit: "contain" }} />}
          </View>
          <View style={{ borderTopWidth: 0.8, borderTopColor: LINHA, alignSelf: "stretch", paddingTop: 4, alignItems: "center" }}>
            <Text style={estilos.negrito}>{r.pagador_nome}</Text>
            <Text style={{ fontSize: 8, color: SUAVE }}>
              {r.pagador_cpf ? `CPF ${formatarCpf(r.pagador_cpf)} · ` : ""}Pagador{assinatura ? " · assinado na tela" : ""}
            </Text>
          </View>
        </View>
      </View>

      {empresa.politica_troca && (
        <View style={{ marginTop: 24 }} wrap={false}>
          <Text style={[estilos.secaoTitulo, { marginBottom: 3 }]}>Trocas e devoluções</Text>
          <Text style={{ fontSize: 7.5, color: SUAVE, lineHeight: 1.5 }}>{empresa.politica_troca}</Text>
        </View>
      )}
    </DocumentoPdf>
  );

  return respostaPdf(documento, nomeArquivoDocumento("Recibo", r.numero, r.pagador_nome));
}
