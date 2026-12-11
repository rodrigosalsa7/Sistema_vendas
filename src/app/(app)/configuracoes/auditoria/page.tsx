import { ChevronDown, SlidersHorizontal } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Cabecalho } from "@/components/cabecalho";
import { AvatarIniciais } from "@/components/marca";
import { Selecao } from "@/components/selecao";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { exigirAdministrador } from "@/lib/contexto";
import { formatarData } from "@/lib/formatacao";
import { supabaseServidor } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Auditoria" };

const POR_PAGINA = 50;

const TABELAS: Record<string, string> = {
  empresa: "Empresa",
  usuario_empresa: "Acessos",
  usuario: "Usuários",
  auth: "Login e segurança",
  cliente: "Clientes",
  produto: "Produtos",
  produto_custo: "Custos de produto",
  catalogo: "Catálogos",
  orcamento: "Orçamentos",
  venda: "Vendas",
  pagamento: "Pagamentos",
  recibo: "Recibos",
  solicitacao_acesso: "Cadastros",
  lancamento_caixa: "Caixa",
  caixa_fechamento: "Fechamento do caixa",
};

const VERBOS: Record<string, string> = {
  criar: "criou",
  editar: "alterou",
  arquivar: "arquivou",
  restaurar: "restaurou",
  excluir: "excluiu",
  login: "entrou no sistema",
  login_bloqueado: "teve o login bloqueado por tentativas erradas",
  senha_definida: "criou a senha",
  senha_alterada: "trocou a senha",
  convite_aceito: "aceitou o convite",
  link_por_email: "usou um link enviado por e-mail",
  convite_enviado: "convidou",
  convite_reenviado: "reenviou o convite de",
  acesso_liberado: "liberou acesso para",
  "2fa_cadastrado": "ativou a verificação em duas etapas",
  "2fa_confirmado": "confirmou o código de verificação",
  "2fa_removido": "desativou a verificação em duas etapas",
  "2fa_falhou": "errou o código de verificação",
  empresa_desativada: "desativou a empresa",
  empresa_reativada: "reativou a empresa",
  ver_dados_pessoais: "viu os dados pessoais de um cliente",
  exportar_dados_pessoais: "exportou os dados de um cliente (LGPD)",
  cliente_anonimizado: "anonimizou um cliente",
  orcamento_duplicado: "duplicou um orçamento",
  revisao_criada: "criou uma revisão de orçamento",
  recibo_assinado: "colheu a assinatura de um recibo",
  relatorio_exportado: "exportou um relatório",
  backup_exportado: "baixou a cópia de segurança",
  cadastro_solicitado: "se cadastrou pela tela de entrada",
  cadastro_aprovado: "aprovou o cadastro de",
  cadastro_recusado: "recusou o cadastro de",
};

const OBJETOS: Record<string, string> = {
  empresa: "os dados da empresa",
  usuario_empresa: "um acesso",
  usuario: "um usuário",
  cliente: "um cliente",
  produto: "um produto",
  produto_custo: "o custo de um produto",
  catalogo: "um catálogo",
  orcamento: "um orçamento",
  orcamento_item: "um item de orçamento",
  venda: "uma venda",
  parcela_prevista: "uma parcela",
  pagamento: "um pagamento",
  recibo: "um recibo",
  solicitacao_acesso: "um cadastro",
  categoria_caixa: "uma categoria do caixa",
  lancamento_caixa: "um lançamento do caixa",
  caixa_fechamento: "o fechamento do caixa",
};

const CAMPOS: Record<string, string> = {
  nome_fantasia: "Nome",
  razao_social: "Razão social",
  cnpj: "CNPJ",
  telefone: "Telefone",
  email: "E-mail",
  instagram: "Instagram",
  cep: "CEP",
  logradouro: "Rua",
  numero: "Número",
  complemento: "Complemento",
  bairro: "Bairro",
  cidade: "Cidade",
  uf: "UF",
  logo_path: "Logo",
  cor_primaria: "Cor",
  responsavel_nome: "Responsável",
  responsavel_cpf: "CPF do responsável",
  chave_pix: "Chave Pix",
  condicoes_orcamento: "Condições do orçamento",
  validade_orcamento_dias: "Validade (dias)",
  politica_troca: "Política de troca",
  dias_produto_parado: "Produto parado após (dias)",
  vender_sem_estoque: "Vender sem estoque",
  codigo: "Código",
  categoria: "Categoria",
  descricao: "Descrição",
  preco_centavos: "Preço",
  custo_centavos: "Custo",
  estoque_minimo: "Estoque mínimo",
  foto_path: "Foto",
  status: "Situação",
  observacoes: "Observações",
  ativa: "Ativa",
  ativo: "Ativo",
  perfil: "Perfil",
  nome: "Nome",
  super_admin: "Super administrador",
  arquivado_em: "Arquivado em",
  ultima_empresa_id: "Última empresa usada",
  ultimo_acesso_em: "Último acesso",
  motivo: "Motivo",
};
const IGNORAR = new Set(["atualizado_em", "atualizado_por", "criado_em", "criado_por", "concedido_em", "concedido_por", "id"]);

interface Registro {
  id: number;
  usuario_id: string | null;
  acao: string;
  tabela: string;
  registro_id: string | null;
  antes: Record<string, unknown> | null;
  depois: Record<string, unknown> | null;
  ip: string | null;
  criado_em: string;
}

function valorLegivel(v: unknown) {
  if (v === null || v === undefined || v === "") return "—";
  if (typeof v === "boolean") return v ? "sim" : "não";
  if (typeof v === "string" && /^\d{4}-\d{2}-\d{2}T/.test(v)) return formatarData(v, { hour: "2-digit", minute: "2-digit" });
  const texto = typeof v === "object" ? JSON.stringify(v) : String(v);
  return texto.length > 80 ? `${texto.slice(0, 80)}…` : texto;
}

function diferencas(r: Registro) {
  const antes = r.antes ?? {};
  const depois = r.depois ?? {};
  const chaves = new Set([...Object.keys(antes), ...Object.keys(depois)]);
  return [...chaves]
    .filter((k) => !IGNORAR.has(k) && JSON.stringify(antes[k] ?? null) !== JSON.stringify(depois[k] ?? null))
    .map((k) => ({ campo: CAMPOS[k] ?? k, antes: r.antes ? valorLegivel(antes[k]) : null, depois: valorLegivel(depois[k]) }));
}

type Filtros = { pessoa?: string; tipo?: string; de?: string; ate?: string; pagina?: string; sistema?: string };

export default async function Auditoria({ searchParams }: { searchParams: Promise<Filtros> }) {
  const filtros = await searchParams;
  const ctx = await exigirAdministrador();
  const supabase = await supabaseServidor();
  const pagina = Math.max(0, Number(filtros.pagina ?? 0) || 0);
  const incluirSistema = ctx.superAdmin && filtros.sistema === "1";

  let consulta = supabase
    .from("log_auditoria")
    .select("id, usuario_id, acao, tabela, registro_id, antes, depois, ip, criado_em")
    .order("criado_em", { ascending: false })
    .range(pagina * POR_PAGINA, pagina * POR_PAGINA + POR_PAGINA);
  consulta = incluirSistema ? consulta.or(`empresa_id.eq.${ctx.empresa.id},empresa_id.is.null`) : consulta.eq("empresa_id", ctx.empresa.id);
  if (filtros.pessoa && /^[0-9a-f-]{36}$/.test(filtros.pessoa)) consulta = consulta.eq("usuario_id", filtros.pessoa);
  if (filtros.tipo && TABELAS[filtros.tipo]) consulta = consulta.eq("tabela", filtros.tipo);
  if (filtros.de && /^\d{4}-\d{2}-\d{2}$/.test(filtros.de)) consulta = consulta.gte("criado_em", `${filtros.de}T00:00:00-03:00`);
  if (filtros.ate && /^\d{4}-\d{2}-\d{2}$/.test(filtros.ate)) consulta = consulta.lte("criado_em", `${filtros.ate}T23:59:59.999-03:00`);

  const [{ data: registros, error }, { data: pessoas }] = await Promise.all([
    consulta.returns<Registro[]>(),
    supabase.from("usuario").select("id, nome, email").order("nome"),
  ]);

  const nomes = new Map((pessoas ?? []).map((p) => [p.id, p.nome || p.email]));
  const lista = (registros ?? []).slice(0, POR_PAGINA);
  const temMais = (registros ?? []).length > POR_PAGINA;
  const filtrosAtivos = Boolean(filtros.pessoa || filtros.tipo || filtros.de || filtros.ate);

  const link = (mudanca: Partial<Filtros>) => {
    const p = new URLSearchParams(Object.entries({ ...filtros, ...mudanca }).filter(([, v]) => v) as [string, string][]);
    return `/configuracoes/auditoria?${p.toString()}`;
  };

  // Agrupa por dia para facilitar a leitura.
  const porDia = new Map<string, Registro[]>();
  for (const r of lista) {
    const dia = formatarData(r.criado_em, { weekday: "long", day: "2-digit", month: "long", year: "numeric" });
    porDia.set(dia, [...(porDia.get(dia) ?? []), r]);
  }

  return (
    <div className="max-w-4xl">
      <Cabecalho
        titulo="Auditoria"
        descricao="Tudo o que foi criado, alterado ou arquivado, por quem e quando. Os registros não podem ser editados nem apagados."
        voltar={{ href: "/configuracoes", rotulo: "Configurações" }}
      />

      <details className="group mb-6 rounded-xl border border-border bg-card" open={filtrosAtivos}>
        <summary className="flex h-12 cursor-pointer list-none items-center gap-2 px-4 text-sm font-medium [&::-webkit-details-marker]:hidden">
          <SlidersHorizontal className="size-4" /> Filtros
          {filtrosAtivos && <span className="rounded-full bg-marca-suave px-2 text-xs text-primary">ativos</span>}
          <ChevronDown className="ml-auto size-4 transition-transform group-open:rotate-180" />
        </summary>
        <form method="get" className="grid gap-3 border-t border-border p-4 sm:grid-cols-2 lg:grid-cols-4">
          <label className="grid gap-1.5 text-sm">
            <span className="font-medium">Pessoa</span>
            <Selecao name="pessoa" defaultValue={filtros.pessoa ?? ""}>
              <option value="">Todas</option>
              {(pessoas ?? []).map((p) => (
                <option key={p.id} value={p.id}>
                  {p.nome || p.email}
                </option>
              ))}
            </Selecao>
          </label>
          <label className="grid gap-1.5 text-sm">
            <span className="font-medium">Tipo de registro</span>
            <Selecao name="tipo" defaultValue={filtros.tipo ?? ""}>
              <option value="">Todos</option>
              {Object.entries(TABELAS).map(([valor, nome]) => (
                <option key={valor} value={valor}>
                  {nome}
                </option>
              ))}
            </Selecao>
          </label>
          <label className="grid gap-1.5 text-sm">
            <span className="font-medium">De</span>
            <Input type="date" name="de" defaultValue={filtros.de} />
          </label>
          <label className="grid gap-1.5 text-sm">
            <span className="font-medium">Até</span>
            <Input type="date" name="ate" defaultValue={filtros.ate} />
          </label>
          {ctx.superAdmin && (
            <label className="flex items-center gap-2 text-sm sm:col-span-2">
              <input type="checkbox" name="sistema" value="1" defaultChecked={incluirSistema} className="size-4 accent-[var(--marca)]" />
              Incluir registros de login e segurança (todas as empresas)
            </label>
          )}
          <div className="flex gap-2 sm:col-span-2 lg:col-span-4">
            <Button type="submit">Filtrar</Button>
            {filtrosAtivos && (
              <Button variant="ghost" render={<Link href="/configuracoes/auditoria" />}>
                Limpar
              </Button>
            )}
          </div>
        </form>
      </details>

      {error && <p className="rounded-lg bg-atraso-suave px-3 py-2.5 text-sm text-atraso">Não foi possível carregar a auditoria.</p>}

      {lista.length === 0 && !error ? (
        <div className="rounded-xl border border-dashed border-border px-6 py-12 text-center text-sm text-muted-foreground">Nenhum registro para esses filtros.</div>
      ) : (
        <div className="space-y-6">
          {[...porDia.entries()].map(([dia, itens]) => (
            <section key={dia} className="space-y-2">
              <h2 className="px-1 text-xs font-medium tracking-wider text-muted-foreground uppercase">{dia}</h2>
              <ol className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card">
                {itens.map((r) => {
                  const quem = r.usuario_id ? (nomes.get(r.usuario_id) ?? "Usuário") : "Sistema";
                  const verbo = VERBOS[r.acao] ?? r.acao;
                  const objeto = ["criar", "editar", "arquivar", "restaurar", "excluir"].includes(r.acao) ? OBJETOS[r.tabela] ?? r.tabela : "";
                  const alvo = r.acao.startsWith("convite") || r.acao === "acesso_liberado" ? String((r.depois as { email?: string } | null)?.email ?? nomes.get(r.registro_id ?? "") ?? "") : "";
                  const mudancas = r.acao === "editar" || r.acao === "criar" || r.acao.startsWith("empresa_") ? diferencas(r) : [];
                  const hora = formatarData(r.criado_em, { day: undefined, month: undefined, year: undefined, hour: "2-digit", minute: "2-digit" });
                  return (
                    <li key={r.id}>
                      <details className="group">
                        <summary className="flex cursor-pointer list-none items-start gap-3 px-4 py-3 hover:bg-muted/40 [&::-webkit-details-marker]:hidden">
                          <AvatarIniciais nome={quem} className="mt-0.5 size-8" />
                          <p className="min-w-0 flex-1 text-sm">
                            <span className="font-medium">{quem}</span> {verbo} {objeto} {alvo && <span className="font-medium">{alvo}</span>}
                            {mudancas.length > 0 && r.acao === "editar" && <span className="text-muted-foreground"> · {mudancas.map((m) => m.campo).slice(0, 3).join(", ")}{mudancas.length > 3 ? "…" : ""}</span>}
                          </p>
                          <time className="shrink-0 text-xs text-muted-foreground numeros" dateTime={r.criado_em}>
                            {hora}
                          </time>
                        </summary>
                        <div className="space-y-2 border-t border-dashed border-border bg-muted/30 px-4 py-3 pl-[3.75rem] text-sm">
                          {mudancas.length > 0 ? (
                            <dl className="grid gap-1.5">
                              {mudancas.map((m) => (
                                <div key={m.campo} className="grid gap-x-3 sm:grid-cols-[10rem_1fr]">
                                  <dt className="text-muted-foreground">{m.campo}</dt>
                                  <dd className="break-words">
                                    {m.antes !== null && <span className="text-muted-foreground line-through decoration-muted-foreground/50">{m.antes}</span>}
                                    {m.antes !== null && " → "}
                                    <span>{m.depois}</span>
                                  </dd>
                                </div>
                              ))}
                            </dl>
                          ) : (
                            <p className="text-muted-foreground">Sem detalhes de campos.</p>
                          )}
                          <p className="text-xs text-muted-foreground numeros">
                            {formatarData(r.criado_em, { hour: "2-digit", minute: "2-digit", second: "2-digit" })}
                            {r.ip && ` · IP ${r.ip}`} · #{r.id}
                          </p>
                        </div>
                      </details>
                    </li>
                  );
                })}
              </ol>
            </section>
          ))}
        </div>
      )}

      {(pagina > 0 || temMais) && (
        <nav className="mt-6 flex justify-between" aria-label="Páginas">
          {pagina > 0 ? (
            <Button variant="outline" render={<Link href={link({ pagina: String(pagina - 1) })} />}>
              Mais recentes
            </Button>
          ) : (
            <span />
          )}
          {temMais && (
            <Button variant="outline" render={<Link href={link({ pagina: String(pagina + 1) })} />}>
              Mais antigos
            </Button>
          )}
        </nav>
      )}
    </div>
  );
}
