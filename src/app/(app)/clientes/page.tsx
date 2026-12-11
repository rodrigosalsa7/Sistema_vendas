import { Cake, Plus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Cabecalho } from "@/components/cabecalho";
import { Busca, Filtros } from "@/components/comum/busca";
import { ContatoRapido } from "@/components/comum/contato";
import { Vazio } from "@/components/comum/vazio";
import { AvatarIniciais } from "@/components/marca";
import { Button } from "@/components/ui/button";
import { contextoComEmpresa } from "@/lib/contexto";
import { dataCurta, diaSP, hojeSP, pode } from "@/lib/dominio";
import { termoBusca } from "@/lib/erros-banco";
import { formatarCentavos, formatarTelefone, primeiroNome } from "@/lib/formatacao";
import { supabaseServidor } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Clientes" };

const LIMITE = 200;

export default async function Clientes({ searchParams }: { searchParams: Promise<{ q?: string; ver?: string }> }) {
  const { q, ver = "" } = await searchParams;
  const ctx = await contextoComEmpresa();
  if (!pode.verClientes(ctx)) redirect("/inicio?aviso=sem-permissao");
  const supabase = await supabaseServidor();
  const termo = termoBusca(q);
  const arquivados = ver === "arquivados";
  const aniversariantes = ver === "aniversario";
  const hoje = hojeSP();
  const mesAtual = hoje.slice(5, 7);

  let consulta = supabase
    .from("cliente")
    .select("id, nome, telefone, email, cidade, uf, data_nascimento, anonimizado_em")
    .eq("empresa_id", ctx.empresa.id)
    .order("nome")
    .limit(aniversariantes ? 2000 : LIMITE);
  consulta = arquivados ? consulta.not("arquivado_em", "is", null) : consulta.is("arquivado_em", null);
  if (aniversariantes) consulta = consulta.not("data_nascimento", "is", null);
  if (termo) {
    const d = termo.replace(/\D/g, "");
    consulta = consulta.or([`nome.ilike.%${termo}%`, d.length >= 3 && `cpf.like.%${d}%`, d.length >= 3 && `telefone.like.%${d}%`].filter(Boolean).join(","));
  }
  const { data: clientes } = await consulta;
  let lista = clientes ?? [];
  if (aniversariantes) {
    lista = lista.filter((c) => c.data_nascimento?.slice(5, 7) === mesAtual).sort((a, b) => a.data_nascimento!.slice(8, 10).localeCompare(b.data_nascimento!.slice(8, 10)));
  }

  // Resumo de compras de cada cliente da lista (última compra e total comprado).
  const resumo = new Map<string, { total: number; ultima: string; compras: number }>();
  if (lista.length) {
    const { data: vendas } = await supabase
      .from("venda")
      .select("cliente_id, valor_total_centavos, criado_em")
      .eq("empresa_id", ctx.empresa.id)
      .eq("status", "concluida")
      .is("arquivado_em", null)
      .in("cliente_id", lista.map((c) => c.id))
      .order("criado_em", { ascending: false });
    for (const v of vendas ?? []) {
      if (!v.cliente_id) continue;
      const r = resumo.get(v.cliente_id) ?? { total: 0, ultima: v.criado_em, compras: 0 };
      r.total += v.valor_total_centavos;
      r.compras += 1;
      resumo.set(v.cliente_id, r);
    }
  }

  const novo = pode.editarClientes(ctx) && (
    <Button render={<Link href="/clientes/novo" />}>
      <Plus /> Novo cliente
    </Button>
  );

  return (
    <div className="max-w-4xl">
      <Cabecalho titulo="Clientes" descricao="Busque por nome, CPF ou telefone. Toque no ícone para chamar no WhatsApp." acoes={novo} />
      <div className="mb-4 grid gap-3">
        <Busca placeholder="Nome, CPF ou telefone" />
        <Filtros
          parametro="ver"
          atual={ver}
          opcoes={[
            { valor: "", rotulo: "Ativos" },
            { valor: "aniversario", rotulo: "Aniversariantes do mês" },
            { valor: "arquivados", rotulo: "Arquivados" },
          ]}
        />
      </div>

      {lista.length === 0 ? (
        <Vazio
          titulo={termo ? "Nenhum cliente encontrado" : arquivados ? "Nenhum cliente arquivado" : aniversariantes ? "Ninguém faz aniversário este mês" : "Nenhum cliente ainda"}
          descricao={termo ? "Confira o que digitou ou cadastre um novo." : aniversariantes ? "Cadastre a data de nascimento dos clientes para ver quem comemora no mês." : undefined}
        >
          {!arquivados && !aniversariantes && novo}
        </Vazio>
      ) : (
        <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card">
          {lista.map((c) => {
            const r = resumo.get(c.id);
            const ehHoje = c.data_nascimento?.slice(5, 10) === hoje.slice(5, 10);
            const detalhe = c.anonimizado_em
              ? "Dados apagados a pedido (LGPD)"
              : aniversariantes
                ? `Aniversário ${dataCurta(c.data_nascimento).slice(0, 5)}${ehHoje ? " · hoje!" : ""}`
                : r
                  ? `${r.compras} ${r.compras === 1 ? "compra" : "compras"} · última em ${dataCurta(diaSP(r.ultima))}`
                  : [formatarTelefone(c.telefone), c.cidade && `${c.cidade}${c.uf ? `/${c.uf}` : ""}`].filter(Boolean).join(" · ") || "Ainda não comprou";
            return (
              <li key={c.id} className="flex items-center gap-2 px-3 py-2.5 md:px-4">
                <Link href={`/clientes/${c.id}`} className="flex min-h-12 min-w-0 flex-1 items-center gap-3">
                  <AvatarIniciais nome={c.nome} className="size-10" />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-1.5 truncate font-medium">
                      {c.nome}
                      {ehHoje && <Cake className="size-4 shrink-0 text-primary" aria-label="Aniversário hoje" />}
                    </span>
                    <span className="block truncate text-sm text-muted-foreground">{detalhe}</span>
                  </span>
                  {r && !aniversariantes && <span className="hidden text-right text-sm font-medium codigo sm:block">{formatarCentavos(r.total)}</span>}
                </Link>
                {!c.anonimizado_em && (
                  <ContatoRapido
                    compacto
                    telefone={c.telefone}
                    mensagem={ehHoje ? `Olá, ${primeiroNome(c.nome)}! A ${ctx.empresa.nome_fantasia} deseja um feliz aniversário! 🎉` : `Olá, ${primeiroNome(c.nome)}! Aqui é da ${ctx.empresa.nome_fantasia}.`}
                    className="shrink-0 flex-nowrap gap-1"
                  />
                )}
              </li>
            );
          })}
        </ul>
      )}
      {!aniversariantes && lista.length === LIMITE && <p className="mt-3 text-center text-sm text-muted-foreground">Mostrando os {LIMITE} primeiros. Use a busca para achar outros.</p>}
    </div>
  );
}
