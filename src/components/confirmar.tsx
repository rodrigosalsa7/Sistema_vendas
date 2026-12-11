"use client";

import { useState } from "react";
import { Painel } from "@/components/painel";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

interface ConfirmarProps {
  aberto: boolean;
  aoMudar: (aberto: boolean) => void;
  titulo: string;
  descricao: string;
  rotuloConfirmar: string;
  perigoso?: boolean;
  /** Pede um motivo obrigatório antes de confirmar. */
  pedirMotivo?: boolean;
  aoConfirmar: (motivo: string) => Promise<void> | void;
}

/** Confirmação para ações irreversíveis ou sensíveis. */
export function Confirmar({ aberto, aoMudar, titulo, descricao, rotuloConfirmar, perigoso, pedirMotivo, aoConfirmar }: ConfirmarProps) {
  const [motivo, setMotivo] = useState("");
  const [ocupado, setOcupado] = useState(false);

  const confirmar = async () => {
    setOcupado(true);
    try {
      await aoConfirmar(motivo.trim());
      setMotivo("");
      aoMudar(false);
    } finally {
      setOcupado(false);
    }
  };

  return (
    <Painel
      aberto={aberto}
      aoMudar={aoMudar}
      titulo={titulo}
      descricao={descricao}
      rodape={
        <>
          <Button variant="outline" onClick={() => aoMudar(false)} disabled={ocupado}>
            Cancelar
          </Button>
          <Button
            variant={perigoso ? "destructive" : "default"}
            className={perigoso ? "bg-destructive text-white hover:bg-destructive/90" : undefined}
            onClick={() => void confirmar()}
            disabled={ocupado || (pedirMotivo && motivo.trim().length < 3)}
          >
            {ocupado ? "Aguarde…" : rotuloConfirmar}
          </Button>
        </>
      }
    >
      {pedirMotivo && (
        <div className="grid gap-2 py-2">
          <Label htmlFor="motivo">Motivo</Label>
          <Textarea id="motivo" value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder="Fica registrado na auditoria." />
        </div>
      )}
    </Painel>
  );
}
