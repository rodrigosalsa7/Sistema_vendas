"use client";

import { useActionState, useState } from "react";
import { definirSenha, type EstadoNovaSenha } from "./acoes";
import { Campo } from "@/components/campo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

function forca(senha: string) {
  let pontos = 0;
  if (senha.length >= 10) pontos++;
  if (senha.length >= 14) pontos++;
  if (/[a-z]/.test(senha) && /[A-Z]/.test(senha)) pontos++;
  if (/\d/.test(senha)) pontos++;
  if (/[^a-zA-Z0-9]/.test(senha)) pontos++;
  return Math.min(pontos, 4);
}

export function FormularioNovaSenha({ pedirNome, nomeAtual }: { pedirNome: boolean; nomeAtual: string }) {
  const [estado, acao, pendente] = useActionState<EstadoNovaSenha, FormData>(definirSenha, {});
  const [senha, setSenha] = useState("");
  const nivel = forca(senha);
  const rotulos = ["Muito fraca", "Fraca", "Razoável", "Boa", "Forte"];

  return (
    <form action={acao} className="grid gap-4">
      {pedirNome && (
        <Campo id="nome" rotulo="Seu nome completo">
          <Input id="nome" name="nome" autoComplete="name" defaultValue={nomeAtual} required />
        </Campo>
      )}
      <Campo id="senha" rotulo="Nova senha" dica="Mínimo de 10 caracteres, com letras e números.">
        <Input id="senha" name="senha" type="password" autoComplete="new-password" value={senha} onChange={(e) => setSenha(e.target.value)} required autoFocus={!pedirNome} />
      </Campo>
      {senha && (
        <div className="-mt-2 space-y-1" aria-live="polite">
          <div className="grid grid-cols-4 gap-1">
            {[1, 2, 3, 4].map((i) => (
              <span key={i} className={cn("h-1 rounded-full bg-border", i <= nivel && (nivel <= 1 ? "bg-atraso" : nivel === 2 ? "bg-parcial" : "bg-ok"))} />
            ))}
          </div>
          <p className="text-xs text-muted-foreground">{rotulos[nivel]}</p>
        </div>
      )}
      <Campo id="confirmacao" rotulo="Repita a senha">
        <Input id="confirmacao" name="confirmacao" type="password" autoComplete="new-password" required />
      </Campo>
      {estado.erro && (
        <p role="alert" className="rounded-lg bg-atraso-suave px-3 py-2.5 text-sm text-atraso">
          {estado.erro}
        </p>
      )}
      <Button type="submit" size="lg" disabled={pendente} className="w-full">
        {pendente ? "Salvando…" : "Salvar e entrar"}
      </Button>
    </form>
  );
}
