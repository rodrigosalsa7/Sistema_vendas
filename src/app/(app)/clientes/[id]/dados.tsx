"use client";

import { Archive, ArchiveRestore, Download, EllipsisVertical, ShieldOff } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { anonimizarCliente, arquivarCliente, restaurarCliente } from "../acoes";
import { FormularioCliente, type ClienteFormulario } from "../formulario";
import { Confirmar } from "@/components/confirmar";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { formatarDataHora } from "@/lib/formatacao";

export function DadosCliente({ cliente, podeEditar }: { cliente: ClienteFormulario & { consentimento_em: string | null; anonimizado_em: string | null }; podeEditar: boolean }) {
  const router = useRouter();
  if (cliente.anonimizado_em) {
    return <p className="rounded-xl border border-border bg-card p-4 text-sm text-muted-foreground">Os dados pessoais deste cliente foram apagados em {formatarDataHora(cliente.anonimizado_em)} a pedido do titular (LGPD). Compras, orçamentos e pagamentos continuam guardados.</p>;
  }
  return (
    <div className="grid gap-6">
      {podeEditar ? (
        <FormularioCliente cliente={cliente} aoSalvar={() => router.refresh()} />
      ) : (
        <p className="text-sm text-muted-foreground">Seu perfil só consulta os dados do cliente.</p>
      )}
      {cliente.consentimento_em && <p className="text-xs text-muted-foreground">Consentimento LGPD registrado em {formatarDataHora(cliente.consentimento_em)}.</p>}
    </div>
  );
}

export function AcoesCliente({ id, nome, admin, arquivado, anonimizado }: { id: string; nome: string; admin: boolean; arquivado: boolean; anonimizado: boolean }) {
  const router = useRouter();
  const [anonimizando, setAnonimizando] = useState(false);
  const executar = async (acao: () => Promise<{ ok: boolean; erro?: string; mensagem?: string }>) => {
    const r = await acao();
    if (!r.ok) return void toast.error(r.erro);
    toast.success(r.mensagem);
    router.refresh();
  };

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger render={<Button variant="outline" size="icon" aria-label={`Mais ações para ${nome}`} />}>
          <EllipsisVertical />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-60">
          <DropdownMenuItem className="h-10" render={<a href={`/clientes/${id}/exportar`} download />}>
            <Download /> Exportar dados (LGPD)
          </DropdownMenuItem>
          {admin && (
            <>
              <DropdownMenuSeparator />
              {arquivado ? (
                <DropdownMenuItem className="h-10" onClick={() => void executar(() => restaurarCliente(id))}>
                  <ArchiveRestore /> Restaurar
                </DropdownMenuItem>
              ) : (
                <DropdownMenuItem className="h-10" onClick={() => void executar(() => arquivarCliente(id))}>
                  <Archive /> Arquivar
                </DropdownMenuItem>
              )}
              {!anonimizado && (
                <DropdownMenuItem className="h-10 text-destructive" onClick={() => setAnonimizando(true)}>
                  <ShieldOff /> Anonimizar a pedido
                </DropdownMenuItem>
              )}
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
      <Confirmar
        aberto={anonimizando}
        aoMudar={setAnonimizando}
        titulo="Anonimizar este cliente?"
        descricao="Nome, CPF, contatos e endereço são apagados de vez. Compras, orçamentos, pagamentos e recibos continuam guardados, como a lei exige."
        rotuloConfirmar="Apagar dados pessoais"
        perigoso
        pedirMotivo
        aoConfirmar={(motivo) => executar(() => anonimizarCliente(id, motivo))}
      />
    </>
  );
}
