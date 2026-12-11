"use client";

import { RefreshCw, X } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { changelog } from "@/lib/changelog";
import { BUILD_COMMIT, BUILD_DATA, VERSAO_APP } from "@/lib/versao";

const EVENTO_ABRIR = "vf-abrir-novidades";
const CHAVE_VISTA = "vf-versao-vista";

export function abrirNovidades() {
  window.dispatchEvent(new Event(EVENTO_ABRIR));
}

const dataCurta = (valor: string) =>
  new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "short", year: "numeric" }).format(new Date(`${valor}T12:00:00`));

/**
 * - Mostra "Novidades" na primeira abertura de uma versão nova neste aparelho.
 * - Consulta /api/versao a cada 5 minutos e oferece atualizar quando sai uma versão nova.
 */
export function GerenciadorVersao() {
  const [aberto, setAberto] = useState(false);
  const [disponivel, setDisponivel] = useState<string | null>(null);

  useEffect(() => {
    let vista: string | null = null;
    try {
      vista = localStorage.getItem(CHAVE_VISTA);
      if (!vista) localStorage.setItem(CHAVE_VISTA, VERSAO_APP);
    } catch {}
    const abrir = () => setAberto(true);
    if (vista && vista !== VERSAO_APP) abrir();
    window.addEventListener(EVENTO_ABRIR, abrir);
    return () => window.removeEventListener(EVENTO_ABRIR, abrir);
  }, []);

  useEffect(() => {
    if (process.env.NODE_ENV !== "production") return;
    const conferir = async () => {
      if (document.visibilityState !== "visible") return;
      try {
        const r = await fetch(`/api/versao?t=${Date.now()}`, { cache: "no-store" });
        if (!r.ok) return;
        const { versao } = (await r.json()) as { versao?: string };
        if (versao && versao !== VERSAO_APP) setDisponivel(versao);
      } catch {}
    };
    void conferir();
    const timer = window.setInterval(conferir, 5 * 60_000);
    document.addEventListener("visibilitychange", conferir);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", conferir);
    };
  }, []);

  const fechar = (valor: boolean) => {
    if (!valor) {
      try {
        localStorage.setItem(CHAVE_VISTA, VERSAO_APP);
      } catch {}
    }
    setAberto(valor);
  };

  const atualizar = async () => {
    try {
      const reg = await navigator.serviceWorker?.getRegistration();
      await reg?.update();
    } catch {}
    window.location.reload();
  };

  return (
    <>
      {disponivel && (
        <div role="status" className="fixed inset-x-3 top-3 z-[60] mx-auto flex max-w-md items-center gap-3 rounded-xl bg-tinta px-4 py-3 text-sm text-tinta-texto shadow-lg">
          <RefreshCw className="size-4 shrink-0" />
          <span className="flex-1">
            Versão <strong className="numeros">{disponivel}</strong> disponível.
          </span>
          <Button size="sm" onClick={() => void atualizar()}>
            Atualizar
          </Button>
          <button type="button" aria-label="Depois" className="grid size-9 place-items-center rounded-md text-tinta-suave hover:text-tinta-texto" onClick={() => setDisponivel(null)}>
            <X className="size-4" />
          </button>
        </div>
      )}
      <Dialog open={aberto} onOpenChange={fechar}>
        <DialogContent className="max-h-[85dvh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <p className="text-xs font-medium tracking-wider text-muted-foreground uppercase numeros">Versão {VERSAO_APP}</p>
            <DialogTitle className="font-display text-3xl font-normal">Novidades</DialogTitle>
            <DialogDescription className="sr-only">O que mudou em cada versão do sistema.</DialogDescription>
          </DialogHeader>
          <ol className="space-y-6">
            {changelog.map((e, i) => (
              <li key={e.versao} className="space-y-2">
                <div className="flex items-baseline gap-2">
                  <span className="font-semibold numeros">{e.versao}</span>
                  {i === 0 && <span className="rounded-full bg-marca-suave px-2 py-0.5 text-xs font-medium text-primary">atual</span>}
                  <span className="ml-auto text-xs text-muted-foreground">{dataCurta(e.data)}</span>
                </div>
                <p className="font-medium">{e.titulo}</p>
                <ul className="list-disc space-y-1 pl-5 text-sm text-muted-foreground">
                  {e.mudancas.map((m) => (
                    <li key={m}>{m}</li>
                  ))}
                </ul>
              </li>
            ))}
          </ol>
          <p className="text-xs text-muted-foreground numeros">
            Build {BUILD_COMMIT}
            {BUILD_DATA && ` · ${new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short" }).format(new Date(BUILD_DATA))}`}
          </p>
        </DialogContent>
      </Dialog>
    </>
  );
}
