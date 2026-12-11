"use client";

import { LogOut, Monitor, Moon, Sparkles, Sun } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTheme } from "next-themes";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { salvarMinhaConta, trocarSenha } from "./acoes";
import { sair } from "@/app/(app)/acoes";
import { Campo } from "@/components/campo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { abrirNovidades } from "@/components/versao";
import { formatarTelefone } from "@/lib/formatacao";
import { cn } from "@/lib/utils";
import { VERSAO_APP } from "@/lib/versao";

function Bloco({ id, titulo, children }: { id?: string; titulo: string; children: React.ReactNode }) {
  return (
    <section id={id} className="scroll-mt-24 space-y-4 rounded-xl border border-border bg-card p-4 md:p-6">
      <h2 className="font-semibold">{titulo}</h2>
      {children}
    </section>
  );
}

interface Props {
  nome: string;
  email: string;
  telefone: string | null;
}

export function MinhaConta({ nome, email, telefone }: Props) {
  const router = useRouter();
  const { theme, setTheme } = useTheme();
  const [salvando, iniciar] = useTransition();
  const [dados, setDados] = useState({ nome, telefone: formatarTelefone(telefone) });
  const [senha, setSenha] = useState({ nova: "", confirmacao: "" });

  const salvarDados = (e: React.FormEvent) => {
    e.preventDefault();
    iniciar(async () => {
      const r = await salvarMinhaConta(dados);
      if (!r.ok) return void toast.error(r.erro);
      toast.success(r.mensagem);
      router.refresh();
    });
  };

  const salvarSenha = (e: React.FormEvent) => {
    e.preventDefault();
    iniciar(async () => {
      const r = await trocarSenha(senha.nova, senha.confirmacao);
      if (!r.ok) return void toast.error(r.erro);
      setSenha({ nova: "", confirmacao: "" });
      toast.success(r.mensagem);
    });
  };

  const temas = [
    { valor: "light", nome: "Claro", icone: Sun },
    { valor: "dark", nome: "Escuro", icone: Moon },
    { valor: "system", nome: "Automático", icone: Monitor },
  ];

  return (
    <div className="space-y-4">
      <Bloco titulo="Seus dados">
        <form onSubmit={salvarDados} className="grid gap-4 sm:grid-cols-2">
          <Campo id="conta-nome" rotulo="Nome completo">
            <Input id="conta-nome" value={dados.nome} onChange={(e) => setDados({ ...dados, nome: e.target.value })} autoComplete="name" />
          </Campo>
          <Campo id="conta-telefone" rotulo="Telefone" opcional>
            <Input id="conta-telefone" type="tel" inputMode="tel" value={dados.telefone} onChange={(e) => setDados({ ...dados, telefone: formatarTelefone(e.target.value) })} />
          </Campo>
          <Campo id="conta-email" rotulo="E-mail" dica="Para trocar o e-mail, fale com o administrador." className="sm:col-span-2">
            <Input id="conta-email" value={email} disabled />
          </Campo>
          <div className="sm:col-span-2">
            <Button type="submit" disabled={salvando}>
              Salvar dados
            </Button>
          </div>
        </form>
      </Bloco>

      <Bloco id="senha" titulo="Senha">
        <form onSubmit={salvarSenha} className="grid gap-4 sm:grid-cols-2">
          <Campo id="nova-senha" rotulo="Nova senha" dica="Mínimo de 10 caracteres, com letras e números.">
            <Input id="nova-senha" type="password" autoComplete="new-password" value={senha.nova} onChange={(e) => setSenha({ ...senha, nova: e.target.value })} />
          </Campo>
          <Campo id="confirmar-senha" rotulo="Repita a nova senha">
            <Input id="confirmar-senha" type="password" autoComplete="new-password" value={senha.confirmacao} onChange={(e) => setSenha({ ...senha, confirmacao: e.target.value })} />
          </Campo>
          <div className="sm:col-span-2">
            <Button type="submit" variant="outline" disabled={salvando || !senha.nova}>
              Trocar senha
            </Button>
          </div>
        </form>
      </Bloco>

      <Bloco titulo="Aparência">
        <div role="radiogroup" aria-label="Tema" className="grid grid-cols-3 gap-2">
          {temas.map((t) => (
            <button
              key={t.valor}
              type="button"
              role="radio"
              aria-checked={theme === t.valor}
              onClick={() => setTheme(t.valor)}
              className={cn("flex h-16 flex-col items-center justify-center gap-1 rounded-lg border text-sm", theme === t.valor ? "border-primary bg-marca-suave font-medium" : "border-border hover:bg-muted/50")}
            >
              <t.icone className="size-5" strokeWidth={1.8} />
              {t.nome}
            </button>
          ))}
        </div>
      </Bloco>

      <div className="flex flex-wrap items-center gap-2 pt-2">
        <Button variant="ghost" onClick={abrirNovidades}>
          <Sparkles /> Novidades · v{VERSAO_APP}
        </Button>
        <Button variant="ghost" className="ml-auto" onClick={() => void sair()}>
          <LogOut /> Sair
        </Button>
      </div>

    </div>
  );
}
