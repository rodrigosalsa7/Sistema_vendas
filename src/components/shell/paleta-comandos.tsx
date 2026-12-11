"use client";

import { Building2, DatabaseBackup, FileText, KeyRound, Loader2, Package, ScrollText, ShoppingBag, Sparkles, UserRound, Users } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import { trocarEmpresa } from "@/app/(app)/acoes";
import { type ItemBusca, buscarGlobal } from "@/app/(app)/busca-global";
import { avisarEmBreve } from "@/components/shell/em-breve";
import type { DadosEstrutura } from "@/components/shell/estrutura";
import { abrirNovidades } from "@/components/versao";
import { CommandDialog, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { modulosVisiveis } from "@/lib/modulos";

/**
 * Busca global (Ctrl+K): telas, troca de empresa e, digitando 2 letras ou mais,
 * clientes, produtos, orçamentos e vendas por nome, código, CPF, telefone ou número.
 */
export function PaletaComandos({ aberta, aoMudar, perfil, superAdmin, empresas, empresa }: DadosEstrutura & { aberta: boolean; aoMudar: (v: boolean) => void }) {
  const router = useRouter();
  const [, iniciar] = useTransition();
  const [termo, setTermo] = useState("");
  const [resultados, setResultados] = useState<ItemBusca[]>([]);
  const [buscando, setBuscando] = useState(false);
  const pedido = useRef(0);
  const espera = useRef<ReturnType<typeof setTimeout>>(undefined);

  const mudarTermo = (valor: string) => {
    setTermo(valor);
    clearTimeout(espera.current);
    const t = valor.trim();
    const meu = ++pedido.current;
    if (t.length < 2) {
      setResultados([]);
      setBuscando(false);
      return;
    }
    setBuscando(true);
    espera.current = setTimeout(() => {
      buscarGlobal(t)
        .then((r) => meu === pedido.current && setResultados(r))
        .catch(() => meu === pedido.current && setResultados([]))
        .finally(() => meu === pedido.current && setBuscando(false));
    }, 250);
  };

  const mudarAberta = (v: boolean) => {
    if (!v) mudarTermo("");
    aoMudar(v);
  };

  useEffect(() => {
    const aoTeclar = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        aoMudar(!aberta);
      }
    };
    window.addEventListener("keydown", aoTeclar);
    return () => window.removeEventListener("keydown", aoTeclar);
  }, [aberta, aoMudar]);

  useEffect(() => () => clearTimeout(espera.current), []);

  const ir = (href: string) => {
    mudarAberta(false);
    router.push(href);
  };

  const admin = superAdmin || perfil === "administrador";
  const telasConfig = [
    admin && { nome: "Dados da empresa", href: "/configuracoes/empresa", icone: Building2, palavras: "cnpj logo pix endereço cor troca estoque" },
    admin && { nome: "Acessos da empresa", href: "/configuracoes/acessos", icone: Users, palavras: "usuários convidar perfil equipe" },
    admin && { nome: "Auditoria", href: "/configuracoes/auditoria", icone: ScrollText, palavras: "histórico log alterações" },
    admin && { nome: "Cópia de segurança", href: "/configuracoes/backup", icone: DatabaseBackup, palavras: "backup exportar excel dados" },
    { nome: "Minha conta", href: "/configuracoes/conta", icone: UserRound, palavras: "nome telefone tema" },
    { nome: "Trocar senha", href: "/configuracoes/conta#senha", icone: KeyRound, palavras: "senha" },
  ].filter(Boolean) as { nome: string; href: string; icone: typeof Building2; palavras: string }[];

  return (
    <CommandDialog open={aberta} onOpenChange={mudarAberta} title="Buscar" description="Encontre clientes, produtos, orçamentos, vendas ou uma tela." className="sm:max-w-lg">
      <CommandInput placeholder="Cliente, produto, código, nº da venda, tela…" value={termo} onValueChange={mudarTermo} />
      <CommandList className="max-h-[60dvh]">
        <CommandEmpty>{buscando ? "Buscando…" : "Nada encontrado."}</CommandEmpty>
        {resultados.length > 0 && (
          <CommandGroup heading="Resultados">
            {resultados.map((r) => {
              const Icone = r.tipo === "cliente" ? UserRound : r.tipo === "orcamento" ? FileText : r.tipo === "produto" ? Package : ShoppingBag;
              return (
                <CommandItem key={`${r.tipo}-${r.id}`} value={`${termo} ${r.tipo} ${r.titulo} ${r.id}`} onSelect={() => ir(r.href)} className="min-h-11">
                  <Icone />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate">{r.titulo}</span>
                    {r.detalhe && <span className="block truncate text-xs text-muted-foreground">{r.detalhe}</span>}
                  </span>
                </CommandItem>
              );
            })}
          </CommandGroup>
        )}
        {buscando && resultados.length === 0 && termo.trim().length >= 2 && (
          <div className="flex items-center gap-2 px-3 py-2 text-xs text-muted-foreground">
            <Loader2 className="size-3.5 animate-spin" /> Buscando clientes, produtos, orçamentos e vendas…
          </div>
        )}
        <CommandGroup heading="Ir para">
          {modulosVisiveis(perfil, superAdmin).map((m) => {
            const Icone = m.icone;
            return (
              <CommandItem
                key={m.id}
                value={`${m.nome} ${m.chegaEm ?? ""}`}
                onSelect={() => (m.chegaEm ? (aoMudar(false), avisarEmBreve(m.nome, m.chegaEm)) : ir(m.href))}
                className="h-11"
              >
                <Icone /> {m.nome}
                {m.chegaEm && <span className="ml-auto text-xs text-muted-foreground">{m.chegaEm}</span>}
              </CommandItem>
            );
          })}
        </CommandGroup>
        <CommandGroup heading="Configurações">
          {telasConfig.map((t) => (
            <CommandItem key={t.href} value={`${t.nome} ${t.palavras}`} onSelect={() => ir(t.href)} className="h-11">
              <t.icone /> {t.nome}
            </CommandItem>
          ))}
          <CommandItem value="novidades versão changelog" onSelect={() => (aoMudar(false), abrirNovidades())} className="h-11">
            <Sparkles /> Novidades da versão
          </CommandItem>
        </CommandGroup>
        {empresas.length > 1 && (
          <CommandGroup heading="Trocar de empresa">
            {empresas
              .filter((e) => e.id !== empresa?.id)
              .map((e) => (
                <CommandItem
                  key={e.id}
                  value={`empresa ${e.nome_fantasia}`}
                  onSelect={() =>
                    iniciar(async () => {
                      const r = await trocarEmpresa(e.id);
                      aoMudar(false);
                      if (!r.ok) return void toast.error(r.erro);
                      toast.success(`Agora em ${e.nome_fantasia}`);
                      router.refresh();
                    })
                  }
                  className="h-11"
                >
                  <Building2 /> {e.nome_fantasia}
                </CommandItem>
              ))}
          </CommandGroup>
        )}
      </CommandList>
    </CommandDialog>
  );
}
