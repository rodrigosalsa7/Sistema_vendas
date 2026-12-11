"use client";

import { CircleCheck, Copy, Ellipsis, FileText, GitBranch, Pencil, RefreshCw, Send, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { aprovarOrcamento, atualizarPrecos, copiarOrcamento, marcarEnviado, marcarRecusado } from "../acoes";
import { CompartilharPdf } from "@/components/comum/compartilhar";
import { Confirmar } from "@/components/confirmar";
import { Painel } from "@/components/painel";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { dataCurta, numeroComRevisao } from "@/lib/dominio";
import { formatarCentavos, nomeArquivoDocumento, primeiroNome } from "@/lib/formatacao";

interface Props {
  orcamento: { id: string; numero: string; revisao: number; status: string; efetivo: string; atual: boolean; total: number; validade: string | null };
  cliente: { nome: string; telefone: string | null; email: string | null };
  podeMontar: boolean;
  abrirEnvio: boolean;
  faltaEstoque: string[];
}

type R = { ok: boolean; erro?: string; mensagem?: string; dados?: { id?: string; vendaId?: string } };

export function AcoesOrcamento({ orcamento: o, cliente, podeMontar, abrirEnvio, faltaEstoque }: Props) {
  const router = useRouter();
  const [enviar, setEnviar] = useState(abrirEnvio && o.status === "rascunho");
  const [recusar, setRecusar] = useState(false);
  const [aprovar, setAprovar] = useState(false);
  const [ocupado, iniciar] = useTransition();

  const numero = numeroComRevisao(o.numero, o.revisao);
  const urlPdf = `/orcamentos/${o.id}/pdf`;
  const mensagem = `Olá, ${primeiroNome(cliente.nome)}! Segue o orçamento ${numero} no valor de ${formatarCentavos(o.total)}${o.validade ? `, válido até ${dataCurta(o.validade)}` : ""}. Qualquer dúvida, é só chamar!`;

  const executar = (acao: () => Promise<R>, depois?: (d: R["dados"]) => void) =>
    iniciar(async () => {
      const r = await acao();
      if (!r.ok) return void toast.error(r.erro);
      if (r.mensagem) toast.success(r.mensagem);
      if (depois) depois(r.dados);
      else router.refresh();
    });

  const aberto = o.atual && (o.status === "rascunho" || o.status === "enviado");
  const podeAprovar = podeMontar && aberto && o.efetivo !== "vencido";

  if (!podeMontar) {
    return (
      <Button variant="outline" render={<a href={urlPdf} target="_blank" rel="noopener" />}>
        <FileText /> PDF
      </Button>
    );
  }

  return (
    <>
      <div className="flex items-center gap-2">
        {o.status === "rascunho" && o.atual && (
          <Button variant="outline" render={<Link href={`/orcamentos/${o.id}/editar`} />}>
            <Pencil /> <span className="hidden sm:inline">Editar</span>
          </Button>
        )}
        {aberto && (
          <Button variant={o.status === "rascunho" ? "default" : "outline"} onClick={() => setEnviar(true)} disabled={ocupado}>
            <Send /> {o.status === "rascunho" ? "Enviar" : "Reenviar"}
          </Button>
        )}
        {podeAprovar && (
          <Button variant={o.status === "enviado" ? "default" : "outline"} onClick={() => setAprovar(true)} disabled={ocupado} className="hidden sm:inline-flex">
            <CircleCheck /> Aprovar e vender
          </Button>
        )}
        <DropdownMenu>
          <DropdownMenuTrigger render={<Button variant="outline" size="icon" aria-label="Mais ações" disabled={ocupado} />}>
            <Ellipsis />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-60">
            {podeAprovar && (
              <DropdownMenuItem className="sm:hidden" onClick={() => setAprovar(true)}>
                <CircleCheck /> Aprovar e gerar venda
              </DropdownMenuItem>
            )}
            <DropdownMenuItem render={<a href={urlPdf} target="_blank" rel="noopener" />}>
              <FileText /> Ver PDF
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            {o.atual && o.status !== "aprovado" && (
              <DropdownMenuItem onClick={() => executar(() => copiarOrcamento(o.id, "revisao"), (d) => d?.id && router.push(`/orcamentos/${d.id}/editar`))}>
                <GitBranch /> Nova revisão (R{o.revisao + 1})
              </DropdownMenuItem>
            )}
            <DropdownMenuItem onClick={() => executar(() => copiarOrcamento(o.id, "duplicar"), (d) => d?.id && router.push(`/orcamentos/${d.id}/editar`))}>
              <Copy /> Duplicar como novo
            </DropdownMenuItem>
            {o.status === "rascunho" && o.atual && (
              <DropdownMenuItem onClick={() => executar(() => atualizarPrecos(o.id))}>
                <RefreshCw /> Atualizar preços dos produtos
              </DropdownMenuItem>
            )}
            {aberto && (
              <>
                <DropdownMenuSeparator />
                <DropdownMenuItem variant="destructive" onClick={() => setRecusar(true)}>
                  <X /> Cliente recusou
                </DropdownMenuItem>
              </>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      <Painel aberto={enviar} aoMudar={setEnviar} titulo="Enviar orçamento" descricao={`${cliente.nome} · ${formatarCentavos(o.total)}`}>
        <div className="grid gap-4">
          {o.status === "rascunho" && <p className="text-sm text-muted-foreground">Ao enviar, o orçamento fica congelado. Mudanças depois disso viram uma nova revisão.</p>}
          <CompartilharPdf
            url={urlPdf}
            nomeArquivo={nomeArquivoDocumento("Orçamento", numero, cliente.nome)}
            mensagem={mensagem}
            telefone={cliente.telefone}
            email={cliente.email}
            aoCompartilhar={() => {
              if (o.status === "rascunho") executar(() => marcarEnviado(o.id));
            }}
          />
          {o.status === "rascunho" && (
            <Button
              variant="ghost"
              className="justify-self-start"
              onClick={() => {
                setEnviar(false);
                executar(() => marcarEnviado(o.id));
              }}
            >
              Já enviei por outro meio, marcar como enviado
            </Button>
          )}
        </div>
      </Painel>

      <Confirmar
        aberto={recusar}
        aoMudar={setRecusar}
        titulo="O cliente recusou?"
        descricao="O orçamento sai da lista de abertos. O motivo ajuda no relatório de conversão."
        rotuloConfirmar="Marcar como recusado"
        perigoso
        pedirMotivo
        aoConfirmar={async (motivo) => executar(() => marcarRecusado(o.id, motivo))}
      />

      <Confirmar
        aberto={aprovar}
        aoMudar={setAprovar}
        titulo="Aprovar e gerar a venda?"
        descricao={`Vira a venda no valor de ${formatarCentavos(o.total)}, os produtos saem do estoque e você já pode registrar o pagamento.${faltaEstoque.length ? ` Atenção, falta estoque de: ${faltaEstoque.join(", ")}.` : ""}`}
        rotuloConfirmar="Aprovar e gerar venda"
        aoConfirmar={async () => executar(() => aprovarOrcamento(o.id), (d) => d?.vendaId && router.push(`/vendas/${d.vendaId}?receber=1`))}
      />
    </>
  );
}
