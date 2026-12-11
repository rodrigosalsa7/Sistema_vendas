"use client";

import { Copy, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { arquivarCatalogo, duplicarCatalogo } from "../acoes";
import { CompartilharPdf } from "@/components/comum/compartilhar";
import { Confirmar } from "@/components/confirmar";
import { Button } from "@/components/ui/button";

export function AcoesCatalogo({ id, nomeArquivo, mensagem, podeEditar, produtos }: { id: string; nomeArquivo: string; mensagem: string; podeEditar: boolean; produtos: number }) {
  const router = useRouter();
  const [apagar, setApagar] = useState(false);

  const duplicar = async () => {
    const r = await duplicarCatalogo(id);
    if (!r.ok) return void toast.error(r.erro);
    toast.success(r.mensagem);
    router.push(`/catalogos/${r.dados!.id}`);
  };

  return (
    <section className="rounded-2xl border border-border bg-card p-4 md:p-5">
      <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="font-semibold">Enviar o catálogo</p>
          <p className="text-sm text-muted-foreground">
            {produtos} {produtos === 1 ? "produto" : "produtos"} com foto. No celular, “Enviar PDF” abre o WhatsApp, o e-mail e outros apps.
          </p>
        </div>
        {podeEditar && (
          <div className="flex gap-1">
            <Button variant="ghost" size="icon" aria-label="Duplicar" title="Duplicar" onClick={() => void duplicar()}>
              <Copy />
            </Button>
            <Button variant="ghost" size="icon" aria-label="Excluir" title="Excluir" onClick={() => setApagar(true)}>
              <Trash2 />
            </Button>
          </div>
        )}
      </div>
      <CompartilharPdf url={`/catalogos/${id}/pdf`} nomeArquivo={nomeArquivo} mensagem={mensagem} />
      <Confirmar
        aberto={apagar}
        aoMudar={setApagar}
        titulo="Excluir catálogo?"
        descricao="Os produtos não são afetados. Só este catálogo deixa de existir."
        rotuloConfirmar="Excluir"
        perigoso
        aoConfirmar={async () => {
          const r = await arquivarCatalogo(id);
          if (!r.ok) return void toast.error(r.erro);
          toast.success(r.mensagem);
          router.replace("/catalogos");
        }}
      />
    </section>
  );
}
