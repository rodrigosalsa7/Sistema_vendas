"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { registrarPagamento } from "@/app/(app)/vendas/acoes";
import { Campo } from "@/components/campo";
import { CampoDinheiro } from "@/components/comum/campo-dinheiro";
import { EnviarFoto } from "@/components/comum/enviar-foto";
import { Painel } from "@/components/painel";
import { Selecao } from "@/components/selecao";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { valorLiquido } from "@/lib/calculos";
import { FORMAS_PAGAMENTO, hojeSP, type FormaPagamento } from "@/lib/dominio";
import { formatarCentavos, formatarCpf } from "@/lib/formatacao";
import { cn } from "@/lib/utils";

export interface VendaParaPagamento {
  id: string;
  numero: string;
  empresaId: string;
  saldo: number;
  clienteNome: string;
  clienteCpf: string | null;
}

interface Props {
  venda: VendaParaPagamento;
  aberto: boolean;
  aoMudar: (v: boolean) => void;
  valorSugerido?: number;
}

export function RegistrarPagamento({ venda, aberto, aoMudar, valorSugerido }: Props) {
  const router = useRouter();
  const [data, setData] = useState(hojeSP());
  const [valor, setValor] = useState<number | null>(valorSugerido ?? (venda.saldo > 0 ? venda.saldo : null));
  const [forma, setForma] = useState<FormaPagamento>("pix");
  const [parcelas, setParcelas] = useState(1);
  const [taxa, setTaxa] = useState("0");
  const [nome, setNome] = useState(venda.clienteNome);
  const [cpf, setCpf] = useState(formatarCpf(venda.clienteCpf));
  const [obs, setObs] = useState("");
  const [justificativa, setJustificativa] = useState("");
  const [comprovante, setComprovante] = useState<string | null>(null);
  const [recibo, setRecibo] = useState(true);
  const [erros, setErros] = useState<Record<string, string>>({});
  const [ocupado, setOcupado] = useState(false);

  const taxaNum = Number(taxa.replace(",", ".")) || 0;
  const excede = (valor ?? 0) > venda.saldo;
  const cartao = forma === "credito" || forma === "debito";

  const salvar = async () => {
    setOcupado(true);
    setErros({});
    const r = await registrarPagamento(
      {
        venda_id: venda.id,
        data,
        valor_centavos: valor ?? 0,
        forma,
        parcelas_cartao: forma === "credito" ? parcelas : 1,
        taxa_pct: cartao ? taxaNum : 0,
        pagador_nome: nome,
        pagador_cpf: cpf,
        observacao: obs,
        justificativa_excedente: excede ? justificativa : "",
        comprovante_path: comprovante,
      },
      recibo,
    );
    setOcupado(false);
    if (!r.ok) {
      setErros(r.campos ?? {});
      return void toast.error(r.erro);
    }
    toast.success(r.mensagem);
    aoMudar(false);
    if (r.dados?.reciboId) router.push(`/recibos/${r.dados.reciboId}`);
    else router.refresh();
  };

  return (
    <Painel
      aberto={aberto}
      aoMudar={aoMudar}
      titulo="Registrar pagamento"
      descricao={`${venda.numero} · saldo ${formatarCentavos(venda.saldo)}`}
      rodape={
        <Button className="w-full sm:w-auto" disabled={ocupado} onClick={() => void salvar()}>
          {ocupado ? "Registrando…" : "Registrar"}
        </Button>
      }
    >
      <div className="grid gap-4">
        <div className="grid grid-cols-2 gap-3">
          <Campo id="pg-valor" rotulo="Valor" erro={erros.valor_centavos}>
            <CampoDinheiro id="pg-valor" valor={valor} aoMudar={setValor} />
          </Campo>
          <Campo id="pg-data" rotulo="Data" erro={erros.data}>
            <Input id="pg-data" type="date" value={data} onChange={(e) => setData(e.target.value)} />
          </Campo>
        </div>

        <div className="grid gap-2">
          <span className="text-sm font-medium">Forma</span>
          <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Forma de pagamento">
            {(Object.keys(FORMAS_PAGAMENTO) as FormaPagamento[]).map((f) => (
              <button
                key={f}
                type="button"
                role="radio"
                aria-checked={forma === f}
                onClick={() => setForma(f)}
                className={cn("h-10 rounded-full border px-4 text-sm transition-colors", forma === f ? "border-foreground bg-foreground text-background" : "border-border bg-card hover:border-foreground/30")}
              >
                {FORMAS_PAGAMENTO[f]}
              </button>
            ))}
          </div>
        </div>

        {cartao && (
          <div className="grid grid-cols-2 gap-3">
            {forma === "credito" && (
              <Campo id="pg-parcelas" rotulo="Parcelas no cartão">
                <Selecao id="pg-parcelas" value={parcelas} onChange={(e) => setParcelas(Number(e.target.value))}>
                  {Array.from({ length: 12 }, (_, i) => i + 1).map((n) => (
                    <option key={n} value={n}>
                      {n}x
                    </option>
                  ))}
                </Selecao>
              </Campo>
            )}
            <Campo id="pg-taxa" rotulo="Taxa da maquininha (%)" dica={valor ? `Líquido: ${formatarCentavos(valorLiquido(valor, taxaNum))}` : undefined}>
              <Input id="pg-taxa" inputMode="decimal" value={taxa} onChange={(e) => setTaxa(e.target.value.replace(/[^\d,]/g, ""))} />
            </Campo>
          </div>
        )}
        {forma === "credito" && parcelas > 1 && <p className="-mt-2 text-xs text-muted-foreground">O caixa recebe {parcelas} lançamentos, um por mês a partir do mês seguinte.</p>}

        {excede && (
          <Campo id="pg-just" rotulo="Justificativa do excedente" erro={erros.justificativa_excedente} dica={`O valor passa do saldo em ${formatarCentavos((valor ?? 0) - venda.saldo)}.`}>
            <Input id="pg-just" value={justificativa} onChange={(e) => setJustificativa(e.target.value)} placeholder="Ex.: cliente pagou também a entrega anterior" />
          </Campo>
        )}

        <div className="grid gap-3 sm:grid-cols-2">
          <Campo id="pg-nome" rotulo="Quem pagou" erro={erros.pagador_nome}>
            <Input id="pg-nome" value={nome} onChange={(e) => setNome(e.target.value)} />
          </Campo>
          <Campo id="pg-cpf" rotulo="CPF de quem pagou" erro={erros.pagador_cpf} opcional>
            <Input id="pg-cpf" inputMode="numeric" value={cpf} onChange={(e) => setCpf(formatarCpf(e.target.value))} />
          </Campo>
        </div>

        <Campo id="pg-obs" rotulo="Observação" opcional>
          <Textarea id="pg-obs" rows={2} value={obs} onChange={(e) => setObs(e.target.value)} />
        </Campo>

        <EnviarFoto bucket="comprovantes" pasta={venda.empresaId} prefixo={`pagamento-${venda.id}`} previa={null} quadrado={false} aceitaPdf rotulo="Comprovante (opcional)" aoEnviar={(c) => setComprovante(c)} />

        <label className="flex min-h-11 items-center gap-3 rounded-lg border border-border bg-card px-3 text-sm">
          <Switch checked={recibo} onCheckedChange={setRecibo} />
          Emitir o recibo agora
        </label>
      </div>
    </Painel>
  );
}
