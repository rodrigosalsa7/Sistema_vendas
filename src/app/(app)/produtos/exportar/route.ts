import ExcelJS from "exceljs";
import { NextResponse } from "next/server";
import { contextoComEmpresa } from "@/lib/contexto";
import { hojeSP, pode } from "@/lib/dominio";
import { disposicaoArquivo } from "@/lib/formatacao";
import { supabaseServidor } from "@/lib/supabase/server";

/** Planilha com todos os produtos, estoque e (para quem pode) custo e margem. */
export async function GET() {
  const ctx = await contextoComEmpresa();
  const supabase = await supabaseServidor();
  const verCusto = pode.verCusto(ctx);
  const [{ data: produtos }, custos] = await Promise.all([
    supabase.from("produto").select("id, codigo, nome, categoria, descricao, preco_centavos, estoque, estoque_minimo, ativo").eq("empresa_id", ctx.empresa.id).is("arquivado_em", null).order("codigo").limit(5000),
    verCusto ? supabase.from("produto_custo").select("produto_id, custo_centavos").eq("empresa_id", ctx.empresa.id) : Promise.resolve({ data: [] as { produto_id: string; custo_centavos: number }[] }),
  ]);
  if (!produtos) return new NextResponse("Não foi possível gerar a planilha.", { status: 500 });
  const custo = new Map((custos.data ?? []).map((c) => [c.produto_id, c.custo_centavos]));

  const livro = new ExcelJS.Workbook();
  livro.creator = ctx.empresa.nome_fantasia;
  const aba = livro.addWorksheet("Produtos", { views: [{ state: "frozen", ySplit: 1 }] });
  aba.columns = [
    { header: "Código", key: "codigo", width: 10 },
    { header: "Produto", key: "nome", width: 40 },
    { header: "Categoria", key: "categoria", width: 18 },
    { header: "Preço (R$)", key: "preco", width: 12, style: { numFmt: "#,##0.00" } },
    ...(verCusto
      ? [
          { header: "Custo (R$)", key: "custo", width: 12, style: { numFmt: "#,##0.00" } },
          { header: "Margem", key: "margem", width: 10, style: { numFmt: "0.0%" } },
        ]
      : []),
    { header: "Estoque", key: "estoque", width: 10 },
    { header: "Mínimo", key: "minimo", width: 10 },
    { header: "Situação", key: "situacao", width: 14 },
    { header: "Ativo", key: "ativo", width: 8 },
    { header: "Descrição", key: "descricao", width: 50 },
  ];
  aba.getRow(1).font = { bold: true };
  for (const p of produtos) {
    const c = custo.get(p.id) ?? 0;
    aba.addRow({
      codigo: p.codigo,
      nome: p.nome,
      categoria: p.categoria ?? "",
      preco: p.preco_centavos / 100,
      custo: c / 100,
      margem: verCusto && c && p.preco_centavos ? (p.preco_centavos - c) / p.preco_centavos : null,
      estoque: p.estoque,
      minimo: p.estoque_minimo,
      situacao: p.estoque <= 0 ? "Sem estoque" : p.estoque <= p.estoque_minimo ? "Estoque baixo" : "OK",
      ativo: p.ativo ? "Sim" : "Não",
      descricao: p.descricao ?? "",
    });
  }
  const buffer = (await livro.xlsx.writeBuffer()) as ArrayBuffer;
  return new NextResponse(buffer, {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": disposicaoArquivo(`Produtos ${ctx.empresa.nome_fantasia} ${hojeSP()}.xlsx`, true),
      "Cache-Control": "private, no-store",
    },
  });
}
