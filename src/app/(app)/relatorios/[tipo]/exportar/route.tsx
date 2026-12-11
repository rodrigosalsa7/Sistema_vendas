import { Text, View } from "@react-pdf/renderer";
import ExcelJS from "exceljs";
import { NextResponse } from "next/server";
import { registrarEvento } from "@/lib/auditoria";
import { contextoComEmpresa } from "@/lib/contexto";
import { hojeSP, pode } from "@/lib/dominio";
import { DocumentoPdf, FUNDO, LINHA, SUAVE, carregarEmpresaPdf, estilos, respostaPdf } from "@/lib/pdf/base";
import { gerarRelatorio } from "@/lib/relatorios";
import { type Celula, type Relatorio, type Secao, type TipoColuna, formatarCelula, lerPeriodo, relatorioValido } from "@/lib/relatorios-formato";

const direita = (t: TipoColuna) => t === "dinheiro" || t === "numero" || t === "pct";
/** Peso de cada coluna na largura da página: texto ocupa mais que número. */
const peso = (t: TipoColuna) => (t === "texto" ? 2 : t === "data" ? 1.1 : 1.3);

export async function GET(req: Request, { params }: { params: Promise<{ tipo: string }> }) {
  const { tipo } = await params;
  if (!relatorioValido(tipo)) return new NextResponse("Relatório não encontrado.", { status: 404 });
  const ctx = await contextoComEmpresa();
  if (!pode.verRelatorios(ctx) || (tipo === "margem" && !pode.verCusto(ctx))) return new NextResponse("Sem permissão.", { status: 403 });
  const url = new URL(req.url);
  const formato = url.searchParams.get("formato") === "xlsx" ? "xlsx" : "pdf";
  const { inicio, fim } = lerPeriodo({ inicio: url.searchParams.get("inicio") ?? undefined, fim: url.searchParams.get("fim") ?? undefined }, hojeSP());
  const filtros = tipo === "vendas" ? { vendedor: url.searchParams.get("vendedor") || undefined, forma: url.searchParams.get("forma") || undefined } : {};
  const relatorio = await gerarRelatorio(tipo, ctx.empresa.id, inicio, fim, { filtros, verCusto: pode.verCusto(ctx) });
  const nome = `${tipo}-${inicio}-a-${fim}`;

  await registrarEvento({ acao: "relatorio_exportado", usuarioId: ctx.usuario.id, empresaId: ctx.empresa.id, depois: { relatorio: tipo, formato, inicio, fim } });

  if (formato === "xlsx") {
    const buffer = await planilha(relatorio);
    return new NextResponse(buffer, {
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="${nome}.xlsx"`,
        "Cache-Control": "private, no-store",
      },
    });
  }

  const empresa = await carregarEmpresaPdf(ctx.empresa.id);
  if (!empresa) return new NextResponse("Empresa não encontrada.", { status: 404 });
  const paisagem = relatorio.secoes.some((s) => s.colunas.length > 6);
  const documento = (
    <DocumentoPdf titulo={relatorio.titulo} empresa={empresa} rodape={`${relatorio.titulo} · ${relatorio.periodo} · gerado em ${hojeSP().split("-").reverse().join("/")}`} paisagem={paisagem}>
      <Text style={estilos.titulo}>{relatorio.titulo}</Text>
      <Text style={estilos.subtitulo}>Período: {relatorio.periodo}</Text>

      <View style={[estilos.secao, { flexDirection: "row", gap: 8 }]} wrap={false}>
        {relatorio.resumo.map((r) => (
          <View key={r.rotulo} style={{ flex: 1, backgroundColor: FUNDO, borderRadius: 6, padding: 8 }}>
            <Text style={{ fontSize: 7.5, color: SUAVE }}>{r.rotulo}</Text>
            <Text style={[estilos.negrito, { fontSize: 11, marginTop: 2 }]}>{r.valor}</Text>
          </View>
        ))}
      </View>

      {relatorio.secoes.map((s, i) => (
        <TabelaPdf key={i} secao={s} />
      ))}
      {relatorio.nota && <Text style={{ marginTop: 10, fontSize: 7.5, color: SUAVE }}>{relatorio.nota}</Text>}
    </DocumentoPdf>
  );
  return respostaPdf(documento, `${nome}.pdf`);
}

function TabelaPdf({ secao }: { secao: Secao }) {
  const celula = (valor: Celula, j: number, negrito = false) => (
    <Text key={j} style={[{ flex: peso(secao.colunas[j].tipo), paddingHorizontal: 3 }, direita(secao.colunas[j].tipo) ? estilos.direita : {}, negrito ? estilos.negrito : {}]}>
      {valor === null ? "" : typeof valor === "string" && !(secao.colunas[j].tipo === "data" && /^\d{4}-\d{2}-\d{2}/.test(valor)) ? valor : formatarCelula(valor, secao.colunas[j].tipo)}
    </Text>
  );
  return (
    <View style={estilos.secao}>
      {secao.titulo && <Text style={estilos.secaoTitulo}>{secao.titulo}</Text>}
      {!secao.linhas.length ? (
        <Text style={estilos.suave}>{secao.vazio}</Text>
      ) : (
        <View style={{ fontSize: 8 }}>
          <View style={[estilos.linha, { borderBottomWidth: 0.8, borderBottomColor: SUAVE }]} fixed>
            {secao.colunas.map((c, j) => (
              <Text key={j} style={[{ flex: peso(c.tipo), paddingHorizontal: 3, color: SUAVE, fontSize: 7.5 }, direita(c.tipo) ? estilos.direita : {}]}>
                {c.rotulo}
              </Text>
            ))}
          </View>
          {secao.linhas.map((l, i) => (
            <View key={i} style={estilos.linha} wrap={false}>
              {l.map((v, j) => celula(v, j))}
            </View>
          ))}
          {secao.total && (
            <View style={[estilos.linha, { borderTopWidth: 0.8, borderTopColor: LINHA, backgroundColor: FUNDO }]} wrap={false}>
              {secao.total.map((v, j) => celula(v, j, true))}
            </View>
          )}
        </View>
      )}
    </View>
  );
}

/** Uma aba por seção; números como números, para o Excel somar e filtrar. */
async function planilha(relatorio: Relatorio) {
  const livro = new ExcelJS.Workbook();
  const usados = new Set<string>();
  relatorio.secoes.forEach((s, i) => {
    let nomeAba = (s.titulo ?? relatorio.titulo).replace(/[\\/?*[\]:]/g, " ").slice(0, 31);
    if (usados.has(nomeAba)) nomeAba = `${nomeAba.slice(0, 28)} ${i + 1}`;
    usados.add(nomeAba);
    const aba = livro.addWorksheet(nomeAba);
    aba.addRow([relatorio.titulo]).font = { bold: true, size: 13 };
    aba.addRow([`Período: ${relatorio.periodo}`]);
    aba.addRow([]);
    const cabecalho = aba.addRow(s.colunas.map((c) => c.rotulo));
    cabecalho.font = { bold: true };
    const converter = (v: Celula, t: TipoColuna) => {
      if (v === null) return null;
      if (typeof v === "string") return t === "data" && /^\d{4}-\d{2}-\d{2}$/.test(v) ? new Date(`${v}T12:00:00Z`) : v;
      if (t === "dinheiro") return v / 100;
      if (t === "pct") return v / 100;
      return v;
    };
    for (const l of s.linhas) aba.addRow(l.map((v, j) => converter(v, s.colunas[j].tipo)));
    if (s.total) aba.addRow(s.total.map((v, j) => (typeof v === "string" ? v : converter(v, s.colunas[j].tipo)))).font = { bold: true };
    s.colunas.forEach((c, j) => {
      const col = aba.getColumn(j + 1);
      col.width = c.tipo === "texto" ? 28 : 15;
      if (c.tipo === "dinheiro") col.numFmt = '"R$" #,##0.00';
      if (c.tipo === "pct") col.numFmt = "0.0%";
      if (c.tipo === "data") col.numFmt = "dd/mm/yyyy";
    });
    aba.views = [{ state: "frozen", ySplit: 4 }];
  });
  if (!relatorio.secoes.length) livro.addWorksheet("Relatório");
  return (await livro.xlsx.writeBuffer()) as ArrayBuffer;
}
