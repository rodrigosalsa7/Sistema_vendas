import Link from "next/link";
import { type Secao, formatarCelula } from "@/lib/relatorios-formato";
import { cn } from "@/lib/utils";

const alinhaDireita = (tipo: string) => tipo === "dinheiro" || tipo === "numero" || tipo === "pct";

export function TabelaRelatorio({ secao }: { secao: Secao }) {
  if (!secao.linhas.length) {
    return <p className="rounded-xl border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground">{secao.vazio}</p>;
  }
  const largura = secao.colunas.length > 6 ? "min-w-[760px]" : secao.colunas.length > 4 ? "min-w-[560px]" : "";
  return (
    <div className="overflow-x-auto rounded-xl border border-border bg-card">
      <table className={cn("w-full text-sm", largura)}>
        <thead className="bg-muted/60 text-left text-xs text-muted-foreground">
          <tr>
            {secao.colunas.map((c) => (
              <th key={c.rotulo} scope="col" className={cn("px-3 py-2 font-medium whitespace-nowrap", alinhaDireita(c.tipo) && "text-right")}>
                {c.rotulo}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="numeros divide-y divide-border">
          {secao.linhas.map((linha, i) => (
            <tr key={i} className="hover:bg-muted/30">
              {linha.map((valor, j) => {
                const c = secao.colunas[j];
                const texto = formatarCelula(valor, c.tipo);
                const href = j === 1 ? secao.links?.[i] : null;
                return (
                  <td key={j} className={cn("px-3 py-2.5", alinhaDireita(c.tipo) ? "text-right whitespace-nowrap" : (c.tipo === "data" || href) && "whitespace-nowrap", j === 0 && "font-medium")}>
                    {href ? (
                      <Link href={href} className="font-medium hover:underline">
                        {texto}
                      </Link>
                    ) : (
                      texto
                    )}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
        {secao.total && (
          <tfoot className="numeros border-t-2 border-border bg-muted/40 font-medium">
            <tr>
              {secao.total.map((valor, j) => (
                <td key={j} className={cn("px-3 py-2.5 whitespace-nowrap", alinhaDireita(secao.colunas[j].tipo) && "text-right")}>
                  {valor === null ? "" : typeof valor === "string" ? valor : formatarCelula(valor, secao.colunas[j].tipo)}
                </td>
              ))}
            </tr>
          </tfoot>
        )}
      </table>
    </div>
  );
}
