import { Download, FileText } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { TabelaRelatorio } from "../tabela";
import { Cabecalho } from "@/components/cabecalho";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { contextoComEmpresa } from "@/lib/contexto";
import { FORMAS_VENDA, hojeSP, pode } from "@/lib/dominio";
import { supabaseServidor } from "@/lib/supabase/server";
import { Selecao } from "@/components/selecao";
import { gerarRelatorio } from "@/lib/relatorios";
import { RELATORIOS, atalhosPeriodo, lerPeriodo, relatorioValido } from "@/lib/relatorios-formato";
import { cn } from "@/lib/utils";

export async function generateMetadata({ params }: { params: Promise<{ tipo: string }> }): Promise<Metadata> {
  const { tipo } = await params;
  return { title: RELATORIOS.find((r) => r.id === tipo)?.nome ?? "Relatório" };
}

export default async function PaginaRelatorio({ params, searchParams }: { params: Promise<{ tipo: string }>; searchParams: Promise<{ inicio?: string; fim?: string; vendedor?: string; forma?: string }> }) {
  const [{ tipo }, busca] = await Promise.all([params, searchParams]);
  if (!relatorioValido(tipo)) notFound();
  const ctx = await contextoComEmpresa();
  if (!pode.verRelatorios(ctx) || (tipo === "margem" && !pode.verCusto(ctx))) redirect("/inicio?aviso=sem-permissao");
  const hoje = hojeSP();
  const { inicio, fim } = lerPeriodo(busca, hoje);
  const filtros = tipo === "vendas" ? { vendedor: busca.vendedor || undefined, forma: busca.forma || undefined } : {};
  const relatorio = await gerarRelatorio(tipo, ctx.empresa.id, inicio, fim, { filtros, verCusto: pode.verCusto(ctx) });
  const vendedores =
    tipo === "vendas"
      ? (((await (await supabaseServidor()).from("usuario_empresa").select("usuario_id, usuario:usuario_id(nome)").eq("empresa_id", ctx.empresa.id)).data ?? []) as unknown as { usuario_id: string; usuario: { nome: string } | null }[])
      : [];
  const info = RELATORIOS.find((r) => r.id === tipo)!;
  const consulta = new URLSearchParams({ inicio, fim, ...(filtros.vendedor ? { vendedor: filtros.vendedor } : {}), ...(filtros.forma ? { forma: filtros.forma } : {}) }).toString();

  return (
    <div className="max-w-6xl">
      <Cabecalho
        titulo={relatorio.titulo}
        descricao={info.descricao}
        voltar={{ href: "/relatorios", rotulo: "Relatórios" }}
        acoes={
          <>
            <Button variant="outline" render={<a href={`/relatorios/${tipo}/exportar?formato=pdf&${consulta}`} target="_blank" rel="noopener" />}>
              <FileText /> PDF
            </Button>
            <Button variant="outline" render={<a href={`/relatorios/${tipo}/exportar?formato=xlsx&${consulta}`} download />}>
              <Download /> Excel
            </Button>
          </>
        }
      />

      <section aria-label="Período" className="mb-5 space-y-3">
        <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 md:mx-0 md:flex-wrap md:px-0">
          {atalhosPeriodo(hoje).map((a) => {
            const sel = a.inicio === inicio && a.fim === fim;
            return (
              <Link
                key={a.id}
                href={`/relatorios/${tipo}?inicio=${a.inicio}&fim=${a.fim}`}
                scroll={false}
                aria-current={sel ? "true" : undefined}
                className={cn(
                  "inline-flex h-9 shrink-0 items-center rounded-full border px-3.5 text-sm whitespace-nowrap",
                  sel ? "border-foreground bg-foreground text-background" : "border-border bg-card text-muted-foreground hover:text-foreground",
                )}
              >
                {a.rotulo}
              </Link>
            );
          })}
        </div>
        <form method="get" className="flex flex-wrap items-end gap-2">
          {tipo !== "receber" && (
            <label className="grid gap-1 text-xs text-muted-foreground">
              De
              <Input type="date" name="inicio" defaultValue={inicio} className="w-40" />
            </label>
          )}
          <label className="grid gap-1 text-xs text-muted-foreground">
            {tipo === "receber" ? "Vencimentos até" : "Até"}
            <Input type="date" name="fim" defaultValue={fim} className="w-40" />
          </label>
          {tipo === "receber" && <input type="hidden" name="inicio" value={inicio} />}
          {tipo === "vendas" && (
            <>
              <label className="grid gap-1 text-xs text-muted-foreground">
                Vendedor
                <Selecao name="vendedor" defaultValue={filtros.vendedor ?? ""} className="w-44">
                  <option value="">Todos</option>
                  {vendedores.map((v) => (
                    <option key={v.usuario_id} value={v.usuario_id}>
                      {v.usuario?.nome ?? "Sem nome"}
                    </option>
                  ))}
                </Selecao>
              </label>
              <label className="grid gap-1 text-xs text-muted-foreground">
                Forma
                <Selecao name="forma" defaultValue={filtros.forma ?? ""} className="w-40">
                  <option value="">Todas</option>
                  {Object.entries(FORMAS_VENDA).map(([k, n]) => (
                    <option key={k} value={k}>
                      {n}
                    </option>
                  ))}
                </Selecao>
              </label>
            </>
          )}
          <Button type="submit" variant="secondary">
            Aplicar
          </Button>
        </form>
      </section>

      <dl className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {relatorio.resumo.map((r) => (
          <div key={r.rotulo} className="rounded-xl border border-border bg-card px-4 py-3">
            <dt className="text-xs text-muted-foreground">{r.rotulo}</dt>
            <dd className="numeros mt-1 text-lg font-semibold tracking-tight">{r.valor}</dd>
          </div>
        ))}
      </dl>

      <div className="space-y-6">
        {relatorio.secoes.map((s, i) => (
          <section key={i} className="space-y-2">
            {s.titulo && <h2 className="text-sm font-medium text-muted-foreground">{s.titulo}</h2>}
            <TabelaRelatorio secao={s} />
          </section>
        ))}
      </div>
      {relatorio.nota && <p className="mt-4 text-xs text-muted-foreground">{relatorio.nota}</p>}
    </div>
  );
}
