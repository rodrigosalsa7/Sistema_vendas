"use client";

import { Ban, BadgeCheck, CalendarRange, Ellipsis, HandCoins, Receipt, Send, Undo2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { cancelarVenda, definirPlano, emitirRecibo, estornarPagamento, quitarVenda } from "../acoes";
import { Campo } from "@/components/campo";
import { CampoDinheiro } from "@/components/comum/campo-dinheiro";
import { CompartilharPdf } from "@/components/comum/compartilhar";
import { RegistrarPagamento } from "@/components/comum/registrar-pagamento";
import { Confirmar } from "@/components/confirmar";
import { Painel } from "@/components/painel";
import { Selecao } from "@/components/selecao";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { dividirEmParcelas } from "@/lib/calculos";
import { FORMAS_PAGAMENTO, dataCurta, hojeSP, somarDias, somarMeses, type FormaPagamento } from "@/lib/dominio";
import { formatarCentavos, nomeArquivoDocumento, primeiroNome } from "@/lib/formatacao";
import { cn } from "@/lib/utils";

interface Venda {
  id: string;
  numero: string;
  empresaId: string;
  saldo: number;
  pago: number;
  total: number;
  clienteNome: string;
  clienteCpf: string | null;
  cancelada: boolean;
  quitada: boolean;
  temParcelas: boolean;
}

interface Props {
  venda: Venda;
  cliente: { telefone: string | null; email: string | null };
  permissoes: { receber: boolean; cancelar: boolean; quitar: boolean };
  abrirRecebimento: boolean;
}

export function AcoesVenda({ venda: v, cliente, permissoes, abrirRecebimento }: Props) {
  const router = useRouter();
  const aReceber = !v.cancelada && v.saldo > 0;
  const [receber, setReceber] = useState(abrirRecebimento && aReceber && permissoes.receber);
  const [enviar, setEnviar] = useState(false);
  const [quitar, setQuitar] = useState(false);
  const [cancelar, setCancelar] = useState(false);
  const [plano, setPlano] = useState(false);
  const [ocupado, iniciar] = useTransition();

  const executar = (acao: () => Promise<{ ok: boolean; erro?: string; mensagem?: string }>, depois?: () => void) =>
    iniciar(async () => {
      const r = await acao();
      if (!r.ok) return void toast.error(r.erro);
      if (r.mensagem) toast.success(r.mensagem);
      depois?.();
      router.refresh();
    });

  const consumidor = v.clienteNome === "Consumidor";
  const mensagem = aReceber
    ? `Olá${consumidor ? "" : `, ${primeiroNome(v.clienteNome)}`}! Segue o resumo da sua compra ${v.numero}. Total ${formatarCentavos(v.total)}, pago ${formatarCentavos(v.pago)}, saldo de ${formatarCentavos(v.saldo)}.`
    : `Olá${consumidor ? "" : `, ${primeiroNome(v.clienteNome)}`}! Obrigado pela compra. Segue o comprovante da compra ${v.numero} (${formatarCentavos(v.total)}).`;

  return (
    <>
      <div className="flex items-center gap-2">
        {aReceber && permissoes.receber && (
          <Button onClick={() => setReceber(true)} disabled={ocupado}>
            <HandCoins /> Receber
          </Button>
        )}
        <Button variant="outline" onClick={() => setEnviar(true)}>
          <Send /> <span className="hidden sm:inline">Enviar</span>
        </Button>
        {(permissoes.cancelar || permissoes.quitar || permissoes.receber) && !v.cancelada && (
          <DropdownMenu>
            <DropdownMenuTrigger render={<Button variant="outline" size="icon" aria-label="Mais ações" disabled={ocupado} />}>
              <Ellipsis />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56">
              {aReceber && permissoes.receber && (
                <DropdownMenuItem onClick={() => setPlano(true)}>
                  <CalendarRange /> {v.temParcelas ? "Refazer parcelas" : "Combinar parcelas"}
                </DropdownMenuItem>
              )}
              {aReceber && permissoes.quitar && (
                <DropdownMenuItem onClick={() => setQuitar(true)}>
                  <BadgeCheck /> Marcar como quitada
                </DropdownMenuItem>
              )}
              {permissoes.cancelar && (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem variant="destructive" onClick={() => setCancelar(true)}>
                    <Ban /> Cancelar venda
                  </DropdownMenuItem>
                </>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>

      {receber && (
        <RegistrarPagamento
          venda={{ id: v.id, numero: v.numero, empresaId: v.empresaId, saldo: v.saldo, clienteNome: v.clienteNome, clienteCpf: v.clienteCpf }}
          aberto={receber}
          aoMudar={setReceber}
        />
      )}

      <Painel aberto={enviar} aoMudar={setEnviar} titulo="Enviar comprovante" descricao={`${v.numero} · ${v.clienteNome}`}>
        <CompartilharPdf url={`/vendas/${v.id}/pdf`} nomeArquivo={nomeArquivoDocumento("Compra", v.numero, consumidor ? null : v.clienteNome)} mensagem={mensagem} telefone={cliente.telefone} email={cliente.email} />
      </Painel>

      <Confirmar
        aberto={quitar}
        aoMudar={setQuitar}
        titulo="Marcar como quitada?"
        descricao={`O saldo de ${formatarCentavos(v.saldo)} deixa de ser cobrado. Use quando o cliente acertou fora do sistema ou houve abatimento.`}
        rotuloConfirmar="Marcar como quitada"
        pedirMotivo
        aoConfirmar={async (motivo) => executar(() => quitarVenda(v.id, motivo))}
      />

      {cancelar && <CancelarVenda venda={v} aoFechar={() => setCancelar(false)} executar={executar} />}
      {plano && <CombinarParcelas venda={v} aoFechar={() => setPlano(false)} executar={executar} />}
    </>
  );
}

type Executar = (acao: () => Promise<{ ok: boolean; erro?: string; mensagem?: string }>, depois?: () => void) => void;

function CancelarVenda({ venda: v, aoFechar, executar }: { venda: Venda; aoFechar: () => void; executar: Executar }) {
  const [motivo, setMotivo] = useState("");
  const [devolucao, setDevolucao] = useState<number | null>(v.pago);
  const [forma, setForma] = useState<FormaPagamento>("pix");

  return (
    <Painel
      aberto
      aoMudar={(a) => !a && aoFechar()}
      titulo={`Cancelar ${v.numero}?`}
      descricao="Os produtos voltam para o estoque. A devolução ao cliente entra no caixa como saída."
      rodape={
        <Button
          variant="destructive"
          disabled={motivo.trim().length < 3}
          onClick={() => executar(() => cancelarVenda(v.id, { motivo, devolucao: devolucao ?? 0, forma: (devolucao ?? 0) > 0 ? forma : null }), aoFechar)}
        >
          Cancelar venda
        </Button>
      }
    >
      <div className="grid gap-4">
        <Campo id="cv-motivo" rotulo="Motivo">
          <Textarea id="cv-motivo" rows={2} value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder="Ex.: cliente desistiu, troca por defeito" />
        </Campo>
        {v.pago > 0 && (
          <div className="grid grid-cols-2 gap-3">
            <Campo id="cv-dev" rotulo="Devolver ao cliente" dica={`Pago: ${formatarCentavos(v.pago)}`}>
              <CampoDinheiro id="cv-dev" valor={devolucao} aoMudar={setDevolucao} />
            </Campo>
            <Campo id="cv-forma" rotulo="Devolvido por">
              <Selecao id="cv-forma" value={forma} onChange={(e) => setForma(e.target.value as FormaPagamento)}>
                {(Object.keys(FORMAS_PAGAMENTO) as FormaPagamento[]).map((f) => (
                  <option key={f} value={f}>
                    {FORMAS_PAGAMENTO[f]}
                  </option>
                ))}
              </Selecao>
            </Campo>
          </div>
        )}
      </div>
    </Painel>
  );
}

function CombinarParcelas({ venda: v, aoFechar, executar }: { venda: Venda; aoFechar: () => void; executar: Executar }) {
  const [n, setN] = useState(3);
  const [primeiro, setPrimeiro] = useState(somarDias(hojeSP(), 30));
  const valores = dividirEmParcelas(v.saldo, n);
  // O plano cobre o total: o que já foi pago entra como primeira parcela "quitada".
  const previstas = [
    ...(v.pago > 0 ? [{ vencimento: hojeSP(), valor: v.pago, forma: null }] : []),
    ...valores.map((valor, i) => ({ vencimento: somarMeses(primeiro, i), valor, forma: null })),
  ];

  return (
    <Painel
      aberto
      aoMudar={(a) => !a && aoFechar()}
      titulo="Combinar parcelas"
      descricao={`Saldo de ${formatarCentavos(v.saldo)} · aparecem em "A receber" e nos alertas de atraso.`}
      rodape={<Button onClick={() => executar(() => definirPlano(v.id, { forma: "a_prazo", parcelas: n, previstas }), aoFechar)}>Salvar parcelas</Button>}
    >
      <div className="grid gap-4">
        <div className="grid grid-cols-2 gap-3">
          <Campo id="cp-n" rotulo="Parcelas">
            <Selecao id="cp-n" value={n} onChange={(e) => setN(Number(e.target.value))}>
              {Array.from({ length: 12 }, (_, i) => i + 1).map((x) => (
                <option key={x} value={x}>
                  {x}x
                </option>
              ))}
            </Selecao>
          </Campo>
          <Campo id="cp-venc" rotulo="1º vencimento">
            <Input id="cp-venc" type="date" value={primeiro} onChange={(e) => setPrimeiro(e.target.value)} />
          </Campo>
        </div>
        <ul className="grid gap-1 rounded-xl bg-muted/50 p-3 text-sm">
          {valores.map((valor, i) => (
            <li key={i} className="flex justify-between">
              <span className="text-muted-foreground">
                {i + 1}ª · {dataCurta(somarMeses(primeiro, i))}
              </span>
              <span className="codigo">{formatarCentavos(valor)}</span>
            </li>
          ))}
        </ul>
      </div>
    </Painel>
  );
}

interface PagamentoLinha {
  id: string;
  data: string;
  valor_centavos: number;
  forma: string;
  parcelas_cartao: number;
  troco_centavos: number;
  pagador_nome: string;
  estornado: boolean;
  motivo_estorno: string | null;
  recibo: { id: string; numero: string } | null;
}

export function ListaPagamentos({ pagamentos, podeEstornar, podeEmitir }: { pagamentos: PagamentoLinha[]; podeEstornar: boolean; podeEmitir: boolean }) {
  const router = useRouter();
  const [estornar, setEstornar] = useState<PagamentoLinha | null>(null);
  const [ocupado, iniciar] = useTransition();

  if (!pagamentos.length) return <p className="text-sm text-muted-foreground">Nenhum pagamento ainda.</p>;

  return (
    <>
      <ul className="divide-y divide-border">
        {pagamentos.map((p) => (
          <li key={p.id} className={cn("flex flex-wrap items-center gap-x-3 gap-y-1 py-2.5", p.estornado && "opacity-60")}>
            <span className="min-w-0 flex-1">
              <span className={cn("block text-sm font-medium", p.estornado && "line-through")}>
                {FORMAS_PAGAMENTO[p.forma as FormaPagamento] ?? p.forma}
                {p.parcelas_cartao > 1 ? ` ${p.parcelas_cartao}x` : ""} · <span className="codigo">{formatarCentavos(p.valor_centavos)}</span>
              </span>
              <span className="block text-xs text-muted-foreground">
                {dataCurta(p.data)} · {p.pagador_nome}
                {p.troco_centavos > 0 ? ` · troco ${formatarCentavos(p.troco_centavos)}` : ""}
                {p.estornado ? ` · estornado: ${p.motivo_estorno ?? ""}` : ""}
              </span>
            </span>
            {!p.estornado && (
              <span className="flex gap-1">
                {p.recibo ? (
                  <Button size="sm" variant="ghost" render={<Link href={`/recibos/${p.recibo.id}`} />}>
                    <Receipt /> {p.recibo.numero}
                  </Button>
                ) : (
                  podeEmitir && (
                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={ocupado}
                      onClick={() =>
                        iniciar(async () => {
                          const r = await emitirRecibo(p.id);
                          if (!r.ok) return void toast.error(r.erro);
                          router.push(`/recibos/${r.dados!.id}`);
                        })
                      }
                    >
                      <Receipt /> Emitir recibo
                    </Button>
                  )
                )}
                {podeEstornar && (
                  <Button size="icon-sm" variant="ghost" aria-label="Estornar" title="Estornar" onClick={() => setEstornar(p)}>
                    <Undo2 />
                  </Button>
                )}
              </span>
            )}
          </li>
        ))}
      </ul>
      <Confirmar
        aberto={Boolean(estornar)}
        aoMudar={(a) => !a && setEstornar(null)}
        titulo="Estornar pagamento?"
        descricao={estornar ? `${formatarCentavos(estornar.valor_centavos)} saem do caixa e voltam para o saldo da venda. O recibo é arquivado.` : ""}
        rotuloConfirmar="Estornar"
        perigoso
        pedirMotivo
        aoConfirmar={async (motivo) => {
          if (!estornar) return;
          const r = await estornarPagamento(estornar.id, motivo);
          if (!r.ok) return void toast.error(r.erro);
          toast.success(r.mensagem);
          setEstornar(null);
          router.refresh();
        }}
      />
    </>
  );
}
