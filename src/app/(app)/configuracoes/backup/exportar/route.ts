import ExcelJS from "exceljs";
import { NextResponse } from "next/server";
import { registrarEvento } from "@/lib/auditoria";
import { contextoComEmpresa } from "@/lib/contexto";
import { hojeSP, pode } from "@/lib/dominio";
import { supabaseAdmin } from "@/lib/supabase/admin";

/** Tabelas da empresa, na ordem em que um restauro precisaria delas. */
const TABELAS = [
  "usuario_empresa",
  "numeracao",
  "cliente",
  "produto",
  "produto_custo",
  "movimento_estoque",
  "catalogo",
  "orcamento",
  "orcamento_item",
  "venda",
  "venda_item",
  "parcela_prevista",
  "pagamento",
  "recibo",
  "categoria_caixa",
  "lancamento_caixa",
  "caixa_fechamento",
  "log_auditoria",
] as const;

/** Colunas lidas por tabela (padrão: todas). O custo do item vendido fica fora da cópia. */
const COLUNAS: Partial<Record<(typeof TABELAS)[number], string>> = {
  venda_item: "id, empresa_id, venda_id, produto_id, codigo, descricao, quantidade, preco_unitario_centavos, brinde, ordem, criado_em, criado_por",
};
/** Chave de ordenação (numeracao não tem id; produto_custo usa o id do produto). */
const ORDEM: Partial<Record<(typeof TABELAS)[number], string | null>> = { numeracao: null, produto_custo: "produto_id" };

/**
 * Cópia completa da empresa em Excel (uma aba por tabela). Só administrador.
 * Usa a chave de servidor para ler também as colunas de custo, sempre filtrando pela empresa.
 */
export async function GET() {
  const ctx = await contextoComEmpresa();
  if (!pode.administrar(ctx)) return new NextResponse("Sem permissão.", { status: 403 });
  const banco = supabaseAdmin();
  const empresaId = ctx.empresa.id;
  const livro = new ExcelJS.Workbook();
  livro.creator = ctx.empresa.nome_fantasia;

  const { data: empresa, error: erroEmpresa } = await banco.from("empresa").select("*").eq("id", empresaId).single();
  if (erroEmpresa) return new NextResponse("Não foi possível ler a empresa.", { status: 500 });
  escreverAba(livro, "empresa", [empresa]);

  const contagem: Record<string, number> = {};
  for (const tabela of TABELAS) {
    const linhas: Record<string, unknown>[] = [];
    for (let de = 0; ; de += 1000) {
      const consulta = banco.from(tabela).select(COLUNAS[tabela] ?? "*").eq("empresa_id", empresaId);
      const ordem = tabela in ORDEM ? ORDEM[tabela] : "id";
      const { data, error } = await (ordem ? consulta.order(ordem) : consulta).range(de, de + 999);
      if (error) {
        console.error(`backup: falha ao ler ${tabela}:`, error.message);
        return new NextResponse(`Não foi possível ler ${tabela}.`, { status: 500 });
      }
      linhas.push(...((data ?? []) as unknown as Record<string, unknown>[]));
      if (!data || data.length < 1000) break;
    }
    contagem[tabela] = linhas.length;
    escreverAba(livro, tabela, linhas);
  }

  const leia = livro.addWorksheet("leia-me");
  [
    ["Cópia completa", ctx.empresa.nome_fantasia],
    ["Gerada em", new Date().toISOString()],
    ["Valores", "Em centavos (inteiros). Datas em AAAA-MM-DD; horários em UTC."],
    ["Arquivos", "Fotos, logos, comprovantes e assinaturas ficam no armazenamento e não vão nesta planilha."],
    [],
    ["Tabela", "Linhas"],
    ...Object.entries(contagem),
  ].forEach((l) => leia.addRow(l));
  leia.getColumn(1).width = 26;
  leia.getColumn(2).width = 70;

  await registrarEvento({ acao: "backup_exportado", usuarioId: ctx.usuario.id, empresaId, depois: contagem });
  const buffer = (await livro.xlsx.writeBuffer()) as ArrayBuffer;
  return new NextResponse(buffer, {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="backup-${hojeSP()}.xlsx"`,
      "Cache-Control": "private, no-store",
    },
  });
}

function escreverAba(livro: ExcelJS.Workbook, nome: string, linhas: Record<string, unknown>[]) {
  const aba = livro.addWorksheet(nome.slice(0, 31));
  const colunas = [...new Set(linhas.flatMap((l) => Object.keys(l)))];
  if (!colunas.length) {
    aba.addRow(["(vazia)"]);
    return;
  }
  aba.addRow(colunas).font = { bold: true };
  for (const l of linhas) aba.addRow(colunas.map((c) => (l[c] !== null && typeof l[c] === "object" ? JSON.stringify(l[c]) : (l[c] as ExcelJS.CellValue))));
  aba.views = [{ state: "frozen", ySplit: 1 }];
}
