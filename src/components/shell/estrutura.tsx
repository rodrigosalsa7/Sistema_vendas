"use client";

import { Search } from "lucide-react";
import { useState } from "react";
import { BotaoTema } from "@/components/botao-tema";
import { BarraInferior } from "@/components/shell/barra-inferior";
import { BotaoAcoes } from "@/components/shell/botao-acoes";
import { GuardaInatividade } from "@/components/shell/guarda-inatividade";
import { MenuLateral } from "@/components/shell/menu-lateral";
import { MenuUsuario } from "@/components/shell/menu-usuario";
import { PaletaComandos } from "@/components/shell/paleta-comandos";
import { SeletorEmpresa } from "@/components/shell/seletor-empresa";
import type { EmpresaResumo, Perfil } from "@/lib/tipos";

export interface DadosEstrutura {
  usuario: { nome: string; email: string };
  empresas: EmpresaResumo[];
  empresa: EmpresaResumo | null;
  perfil: Perfil | null;
  superAdmin: boolean;
}

/**
 * Esqueleto do app:
 * - celular (< 768 px): topo com empresa, barra inferior com 4 atalhos e botão (+);
 * - tablet (768–1199 px): menu lateral só com ícones;
 * - computador (≥ 1200 px): menu lateral com nomes.
 */
export function Estrutura({ children, ...dados }: DadosEstrutura & { children: React.ReactNode }) {
  const [buscaAberta, setBuscaAberta] = useState(false);

  return (
    <div className="min-h-dvh md:flex">
      <MenuLateral perfil={dados.perfil} superAdmin={dados.superAdmin} />

      <div className="min-w-0 flex-1">
        <header className="sticky top-0 z-30 border-b border-border/70 bg-background/90 pt-[env(safe-area-inset-top)] backdrop-blur supports-[backdrop-filter]:bg-background/75">
          <div className="mx-auto flex h-16 max-w-6xl items-center gap-2 px-3 md:px-8">
            <SeletorEmpresa empresas={dados.empresas} empresa={dados.empresa} superAdmin={dados.superAdmin} />
            <div className="ml-auto flex items-center gap-1">
              <button
                type="button"
                onClick={() => setBuscaAberta(true)}
                className="hidden h-10 w-64 items-center gap-2 rounded-lg border border-input bg-card px-3 text-sm text-muted-foreground transition-colors hover:border-foreground/20 lg:flex"
              >
                <Search className="size-4" />
                Buscar ou ir para…
                <kbd className="ml-auto rounded border border-border bg-muted px-1.5 font-mono text-[11px]">Ctrl K</kbd>
              </button>
              <button
                type="button"
                aria-label="Buscar"
                onClick={() => setBuscaAberta(true)}
                className="grid size-11 place-items-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground lg:hidden"
              >
                <Search className="size-5" />
              </button>
              <BotaoTema />
              <MenuUsuario nome={dados.usuario.nome} email={dados.usuario.email} />
            </div>
          </div>
        </header>

        <main id="conteudo" className="mx-auto max-w-6xl px-4 pt-5 pb-barra md:px-8 md:pt-8">
          {children}
        </main>
      </div>

      <BarraInferior perfil={dados.perfil} superAdmin={dados.superAdmin} />
      <BotaoAcoes perfil={dados.perfil} superAdmin={dados.superAdmin} />
      <PaletaComandos aberta={buscaAberta} aoMudar={setBuscaAberta} {...dados} />
      <GuardaInatividade />
    </div>
  );
}
