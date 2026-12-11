"use client";

import { Check, Mail, Phone, UserRoundX } from "lucide-react";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { aprovarCadastro, recusarCadastro } from "./acoes";
import { Selo } from "@/components/comum/selo";
import { Confirmar } from "@/components/confirmar";
import { Selecao } from "@/components/selecao";
import { Button } from "@/components/ui/button";
import { dataCurta } from "@/lib/dominio";
import { formatarTelefone } from "@/lib/formatacao";
import { DESCRICAO_PERFIL, NOME_PERFIL, type Perfil } from "@/lib/tipos";

export interface Pedido {
  id: string;
  nome: string;
  email: string;
  telefone: string | null;
  mensagem: string | null;
  status: string;
  criado_em: string;
  perfil?: Perfil | null;
  motivo_recusa?: string | null;
  decidido_em?: string | null;
  empresa?: string | null;
}

/** Ordem pensada para quem se cadastra sozinho: primeiro os perfis mais comuns. */
const OPCOES_PERFIL: Perfil[] = ["vendedor", "estoque", "financeiro", "gerente", "administrador"];

function CartaoPendente({ pedido, empresas }: { pedido: Pedido; empresas: { id: string; nome_fantasia: string }[] }) {
  const [empresa, setEmpresa] = useState(empresas.length === 1 ? empresas[0].id : "");
  const [perfil, setPerfil] = useState<Perfil>("vendedor");
  const [recusar, setRecusar] = useState(false);
  const [ocupado, iniciar] = useTransition();

  const aprovar = () =>
    iniciar(async () => {
      const r = await aprovarCadastro(pedido.id, empresa, perfil);
      if (!r.ok) return void toast.error(r.erro);
      toast.success(r.mensagem);
    });

  return (
    <li className="space-y-4 rounded-xl border border-border bg-card p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 space-y-1">
          <p className="font-semibold">{pedido.nome}</p>
          <p className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
            <span className="inline-flex items-center gap-1.5 break-all">
              <Mail className="size-3.5 shrink-0" /> {pedido.email}
            </span>
            {pedido.telefone && (
              <span className="inline-flex items-center gap-1.5 numeros">
                <Phone className="size-3.5" /> {formatarTelefone(pedido.telefone)}
              </span>
            )}
          </p>
        </div>
        <span className="text-xs text-muted-foreground">{dataCurta(pedido.criado_em)}</span>
      </div>
      {pedido.mensagem && <p className="rounded-lg bg-muted px-3 py-2 text-sm">“{pedido.mensagem}”</p>}

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="grid gap-1.5">
          <label htmlFor={`empresa-${pedido.id}`} className="text-sm font-medium">
            Empresa
          </label>
          <Selecao id={`empresa-${pedido.id}`} value={empresa} onChange={(e) => setEmpresa(e.target.value)}>
            <option value="">Escolha…</option>
            {empresas.map((e) => (
              <option key={e.id} value={e.id}>
                {e.nome_fantasia}
              </option>
            ))}
          </Selecao>
        </div>
        <div className="grid gap-1.5">
          <label htmlFor={`perfil-${pedido.id}`} className="text-sm font-medium">
            Função
          </label>
          <Selecao id={`perfil-${pedido.id}`} value={perfil} onChange={(e) => setPerfil(e.target.value as Perfil)}>
            {OPCOES_PERFIL.map((p) => (
              <option key={p} value={p}>
                {NOME_PERFIL[p]}
              </option>
            ))}
          </Selecao>
        </div>
      </div>
      <p className="text-xs text-muted-foreground">{DESCRICAO_PERFIL[perfil]}</p>

      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="ghost" className="text-muted-foreground" disabled={ocupado} onClick={() => setRecusar(true)}>
          <UserRoundX /> Recusar
        </Button>
        <Button disabled={ocupado || !empresa} onClick={aprovar}>
          <Check /> {ocupado ? "Liberando…" : "Aprovar e liberar"}
        </Button>
      </div>

      <Confirmar
        aberto={recusar}
        aoMudar={setRecusar}
        titulo={`Recusar o cadastro de ${pedido.nome.split(" ")[0]}?`}
        descricao="A pessoa verá o motivo ao entrar e não terá acesso a nenhuma empresa."
        rotuloConfirmar="Recusar cadastro"
        perigoso
        pedirMotivo
        aoConfirmar={async (motivo) => {
          const r = await recusarCadastro(pedido.id, motivo);
          if (!r.ok) return void toast.error(r.erro);
          toast.success(r.mensagem);
        }}
      />
    </li>
  );
}

export function ListaCadastros({ pendentes, historico, empresas }: { pendentes: Pedido[]; historico: Pedido[]; empresas: { id: string; nome_fantasia: string }[] }) {
  return (
    <div className="space-y-8">
      <section className="space-y-3">
        <h2 className="font-semibold">
          Aguardando aprovação <span className="font-normal text-muted-foreground numeros">{pendentes.length}</span>
        </h2>
        {pendentes.length ? (
          <ul className="space-y-3">
            {pendentes.map((p) => (
              <CartaoPendente key={p.id} pedido={p} empresas={empresas} />
            ))}
          </ul>
        ) : (
          <p className="rounded-xl border border-dashed border-border px-4 py-6 text-center text-sm text-muted-foreground">Nenhum cadastro esperando. Quem se cadastrar pela tela de entrada aparece aqui.</p>
        )}
      </section>

      {historico.length > 0 && (
        <section className="space-y-3">
          <h2 className="font-semibold">Decididos recentemente</h2>
          <ul className="divide-y divide-border rounded-xl border border-border bg-card text-sm">
            {historico.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
                <div className="min-w-0">
                  <p className="font-medium">{p.nome}</p>
                  <p className="break-all text-muted-foreground">
                    {p.email}
                    {p.status === "aprovado" && p.empresa ? ` · ${p.empresa} · ${p.perfil ? NOME_PERFIL[p.perfil] : ""}` : ""}
                    {p.status === "recusado" && p.motivo_recusa ? ` · ${p.motivo_recusa}` : ""}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Selo tom={p.status === "aprovado" ? "ok" : "neutro"}>{p.status === "aprovado" ? "Aprovado" : "Recusado"}</Selo>
                  {p.decidido_em && <span className="text-xs text-muted-foreground">{dataCurta(p.decidido_em)}</span>}
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
