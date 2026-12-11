"use client";

import { ClipboardCheck, PackagePlus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { movimentar } from "../acoes";
import { Contador } from "../entrada-rapida";
import { Campo } from "@/components/campo";
import { Painel } from "@/components/painel";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

const MOTIVOS_AJUSTE = ["Inventário", "Avaria", "Perda", "Troca com fornecedor", "Uso interno"];

/** Entrada (soma) e ajuste pela contagem (o sistema calcula a diferença). */
export function MovimentarEstoque({ produtoId, estoque }: { produtoId: string; estoque: number }) {
  const router = useRouter();
  const [tipo, setTipo] = useState<"entrada" | "ajuste" | null>(null);
  const [quantidade, setQuantidade] = useState(1);
  const [motivo, setMotivo] = useState("");
  const [ocupado, setOcupado] = useState(false);

  const abrir = (t: "entrada" | "ajuste") => {
    setTipo(t);
    setQuantidade(t === "entrada" ? 1 : Math.max(estoque, 0));
    setMotivo("");
  };

  const salvar = async () => {
    if (!tipo) return;
    setOcupado(true);
    const r = await movimentar(produtoId, { tipo, quantidade, motivo: motivo || (tipo === "entrada" ? "Entrada de mercadoria" : "") });
    setOcupado(false);
    if (!r.ok) return void toast.error(r.erro);
    toast.success(r.mensagem);
    setTipo(null);
    router.refresh();
  };

  const diferenca = quantidade - estoque;

  return (
    <>
      <div className="mt-4 grid grid-cols-2 gap-2">
        <Button onClick={() => abrir("entrada")}>
          <PackagePlus /> Entrada
        </Button>
        <Button variant="outline" onClick={() => abrir("ajuste")}>
          <ClipboardCheck /> Ajustar
        </Button>
      </div>

      <Painel
        aberto={tipo !== null}
        aoMudar={(v) => !v && setTipo(null)}
        titulo={tipo === "entrada" ? "Entrada de mercadoria" : "Ajustar estoque"}
        descricao={tipo === "entrada" ? `Hoje: ${estoque}. Depois: ${estoque + quantidade}.` : "Conte as peças e informe quantas existem de verdade."}
        rodape={
          <>
            <Button variant="outline" onClick={() => setTipo(null)} disabled={ocupado}>
              Cancelar
            </Button>
            <Button onClick={() => void salvar()} disabled={ocupado || (tipo === "entrada" ? quantidade < 1 : diferenca === 0 || motivo.trim().length < 3)}>
              {ocupado ? "Salvando…" : tipo === "entrada" ? `Somar ${quantidade}` : "Ajustar"}
            </Button>
          </>
        }
      >
        <div className="grid gap-4">
          <Campo id="mov-qtd" rotulo={tipo === "entrada" ? "Quantas chegaram" : "Quantidade contada"} dica={tipo === "ajuste" && diferenca !== 0 ? `${diferenca > 0 ? "+" : ""}${diferenca} em relação ao sistema (${estoque}).` : undefined}>
            <Contador id="mov-qtd" valor={quantidade} aoMudar={setQuantidade} />
          </Campo>
          <Campo id="mov-motivo" rotulo={tipo === "entrada" ? "Observação" : "Motivo"} opcional={tipo === "entrada"}>
            <Input id="mov-motivo" value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder={tipo === "entrada" ? "Ex.: nota 1234" : "Ex.: inventário"} />
          </Campo>
          {tipo === "ajuste" && (
            <div className="flex flex-wrap gap-2">
              {MOTIVOS_AJUSTE.map((m) => (
                <button key={m} type="button" onClick={() => setMotivo(m)} className="h-8 rounded-full border border-border bg-card px-3 text-xs hover:border-foreground/30">
                  {m}
                </button>
              ))}
            </div>
          )}
        </div>
      </Painel>
    </>
  );
}
