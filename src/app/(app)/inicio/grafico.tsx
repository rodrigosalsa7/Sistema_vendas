"use client";

import { useState } from "react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { formatarCentavos } from "@/lib/formatacao";

export interface PontoMes {
  mes: string; // "dez"
  rotulo: string; // "dezembro de 2026"
  entradas: number; // centavos
  saidas: number; // centavos
}

const compacto = (centavos: number) => {
  const r = centavos / 100;
  if (r >= 1_000_000) return `${(r / 1_000_000).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} mi`;
  if (r >= 1000) return `${(r / 1000).toLocaleString("pt-BR", { maximumFractionDigits: 0 })} mil`;
  return r.toLocaleString("pt-BR", { maximumFractionDigits: 0 });
};

const eixo = { fill: "var(--muted-foreground)", fontSize: 11 };

function Legenda({ itens }: { itens: [string, string][] }) {
  return (
    <div className="flex flex-wrap gap-4 text-xs text-muted-foreground">
      {itens.map(([cor, nome]) => (
        <span key={nome} className="flex items-center gap-1.5">
          <span className="size-2.5 rounded-sm" style={{ background: cor }} /> {nome}
        </span>
      ))}
    </div>
  );
}

/** Entradas × saídas do caixa por mês: duas séries numa escala só, legenda e tabela. */
export function GraficoCaixa({ dados }: { dados: PontoMes[] }) {
  const [tabela, setTabela] = useState(false);
  return (
    <figure className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Legenda
          itens={[
            ["var(--serie-1)", "Entradas"],
            ["var(--serie-2)", "Saídas"],
          ]}
        />
        <button type="button" onClick={() => setTabela((t) => !t)} className="h-8 text-xs text-primary underline-offset-4 hover:underline">
          {tabela ? "Ver gráfico" : "Ver tabela"}
        </button>
      </div>
      {tabela ? (
        <div className="max-h-64 overflow-y-auto">
          <table className="w-full text-sm numeros">
            <thead className="text-left text-xs text-muted-foreground">
              <tr>
                <th className="py-1 font-medium">Mês</th>
                <th className="py-1 text-right font-medium">Entradas</th>
                <th className="py-1 text-right font-medium">Saídas</th>
                <th className="py-1 text-right font-medium">Resultado</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {dados.map((d) => (
                <tr key={d.rotulo}>
                  <td className="py-1.5 first-letter:uppercase">{d.rotulo}</td>
                  <td className="py-1.5 text-right">{formatarCentavos(d.entradas)}</td>
                  <td className="py-1.5 text-right">{formatarCentavos(d.saidas)}</td>
                  <td className="py-1.5 text-right font-medium">{formatarCentavos(d.entradas - d.saidas)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="h-56 w-full" role="img" aria-label="Entradas e saídas do caixa nos últimos 12 meses. Use “Ver tabela” para os valores.">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={dados} margin={{ top: 8, right: 4, bottom: 0, left: 0 }} barCategoryGap="22%" barGap={2}>
              <CartesianGrid vertical={false} stroke="var(--border)" />
              <XAxis dataKey="mes" tickLine={false} axisLine={false} tick={eixo} interval="preserveStartEnd" />
              <YAxis width={44} tickLine={false} axisLine={false} tick={eixo} tickFormatter={compacto} />
              <Tooltip
                cursor={{ fill: "var(--muted)", opacity: 0.6 }}
                content={({ active, payload }) => {
                  if (!active || !payload?.length) return null;
                  const p = payload[0].payload as PontoMes;
                  return (
                    <div className="space-y-0.5 rounded-lg border border-border bg-popover px-3 py-2 text-sm shadow-md">
                      <p className="text-xs text-muted-foreground first-letter:uppercase">{p.rotulo}</p>
                      <p className="numeros">
                        <span className="mr-1.5 inline-block size-2 rounded-sm bg-[var(--serie-1)]" />
                        Entradas <strong>{formatarCentavos(p.entradas)}</strong>
                      </p>
                      <p className="numeros">
                        <span className="mr-1.5 inline-block size-2 rounded-sm bg-[var(--serie-2)]" />
                        Saídas <strong>{formatarCentavos(p.saidas)}</strong>
                      </p>
                      <p className="border-t border-border pt-0.5 text-xs text-muted-foreground numeros">Resultado {formatarCentavos(p.entradas - p.saidas)}</p>
                    </div>
                  );
                }}
              />
              <Bar dataKey="entradas" name="Entradas" fill="var(--serie-1)" radius={[4, 4, 0, 0]} maxBarSize={22} />
              <Bar dataKey="saidas" name="Saídas" fill="var(--serie-2)" radius={[4, 4, 0, 0]} maxBarSize={22} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
      <figcaption className="text-xs text-muted-foreground">Últimos 12 meses, pelo caixa. Cartão de crédito conta no mês em que o dinheiro cai.</figcaption>
    </figure>
  );
}

export interface PontoDia {
  dia: string; // "05"
  rotulo: string; // "05/12"
  valor: number; // centavos
  vendas: number;
}

/** Faturamento por dia do período: uma série, com tabela alternativa. */
export function GraficoVendas({ dados }: { dados: PontoDia[] }) {
  const [tabela, setTabela] = useState(false);
  const total = dados.reduce((t, d) => t + d.valor, 0);
  return (
    <figure className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Legenda itens={[["var(--serie-1)", "Faturado no dia"]]} />
        <button type="button" onClick={() => setTabela((t) => !t)} className="h-8 text-xs text-primary underline-offset-4 hover:underline">
          {tabela ? "Ver gráfico" : "Ver tabela"}
        </button>
      </div>
      {tabela ? (
        <div className="max-h-64 overflow-y-auto">
          <table className="w-full text-sm numeros">
            <thead className="text-left text-xs text-muted-foreground">
              <tr>
                <th className="py-1 font-medium">Dia</th>
                <th className="py-1 text-right font-medium">Vendas</th>
                <th className="py-1 text-right font-medium">Faturado</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {dados.filter((d) => d.vendas > 0).map((d) => (
                <tr key={d.rotulo}>
                  <td className="py-1.5">{d.rotulo}</td>
                  <td className="py-1.5 text-right">{d.vendas}</td>
                  <td className="py-1.5 text-right font-medium">{formatarCentavos(d.valor)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="h-52 w-full" role="img" aria-label={`Faturamento por dia, total de ${formatarCentavos(total)}. Use “Ver tabela” para os valores.`}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={dados} margin={{ top: 8, right: 4, bottom: 0, left: 0 }} barCategoryGap="18%">
              <CartesianGrid vertical={false} stroke="var(--border)" />
              <XAxis dataKey="dia" tickLine={false} axisLine={false} tick={eixo} interval="preserveStartEnd" minTickGap={8} />
              <YAxis width={44} tickLine={false} axisLine={false} tick={eixo} tickFormatter={compacto} />
              <Tooltip
                cursor={{ fill: "var(--muted)", opacity: 0.6 }}
                content={({ active, payload }) => {
                  if (!active || !payload?.length) return null;
                  const p = payload[0].payload as PontoDia;
                  return (
                    <div className="space-y-0.5 rounded-lg border border-border bg-popover px-3 py-2 text-sm shadow-md">
                      <p className="text-xs text-muted-foreground">{p.rotulo}</p>
                      <p className="numeros">
                        <strong>{formatarCentavos(p.valor)}</strong> · {p.vendas} venda(s)
                      </p>
                    </div>
                  );
                }}
              />
              <Bar dataKey="valor" name="Faturado" fill="var(--serie-1)" radius={[4, 4, 0, 0]} maxBarSize={26} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </figure>
  );
}

/** Ranking simples: barras horizontais com o número ao lado. */
export function Ranking({ dados, vazio = "Nada no período." }: { dados: { nome: string; quantidade: number; nota?: string }[]; vazio?: string }) {
  const maximo = Math.max(1, ...dados.map((d) => d.quantidade));
  if (!dados.length) return <p className="text-sm text-muted-foreground">{vazio}</p>;
  return (
    <ul className="space-y-2.5">
      {dados.map((d) => (
        <li key={d.nome} className="grid grid-cols-[minmax(0,8rem)_1fr_auto] items-center gap-3 text-sm">
          <span className="truncate" title={d.nome}>{d.nome}</span>
          <span className="h-3 rounded-r-[4px] bg-[var(--serie-1)]" style={{ width: `${Math.max(4, (d.quantidade / maximo) * 100)}%` }} />
          <span className="text-right font-medium numeros">
            {d.quantidade}
            {d.nota && <span className="ml-1 text-xs font-normal text-muted-foreground">{d.nota}</span>}
          </span>
        </li>
      ))}
    </ul>
  );
}
