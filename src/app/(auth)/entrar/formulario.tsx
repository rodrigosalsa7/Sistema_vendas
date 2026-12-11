"use client";

import { Eye, EyeOff } from "lucide-react";
import Link from "next/link";
import { useActionState, useState } from "react";
import { entrar, type EstadoEntrar } from "./acoes";
import { Campo } from "@/components/campo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export function FormularioEntrar({ volta }: { volta?: string }) {
  const [estado, acao, pendente] = useActionState<EstadoEntrar, FormData>(entrar, {});
  const [verSenha, setVerSenha] = useState(false);

  return (
    <form action={acao} className="grid gap-4" noValidate>
      <input type="hidden" name="volta" value={volta ?? ""} />
      <Campo id="email" rotulo="E-mail">
        <Input id="email" name="email" type="email" inputMode="email" autoComplete="username" autoCapitalize="none" required defaultValue={estado.email} autoFocus />
      </Campo>
      <Campo id="senha" rotulo="Senha">
        <div className="relative">
          <Input id="senha" name="senha" type={verSenha ? "text" : "password"} autoComplete="current-password" required className="pr-12" />
          <button
            type="button"
            onClick={() => setVerSenha((v) => !v)}
            aria-label={verSenha ? "Esconder senha" : "Mostrar senha"}
            className="absolute inset-y-0 right-0 grid w-11 place-items-center text-muted-foreground hover:text-foreground"
          >
            {verSenha ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
          </button>
        </div>
      </Campo>
      {estado.erro && (
        <p role="alert" className="rounded-lg bg-atraso-suave px-3 py-2.5 text-sm text-atraso">
          {estado.erro}
        </p>
      )}
      <Button type="submit" size="lg" disabled={pendente} className="mt-1 w-full">
        {pendente ? "Entrando…" : "Entrar"}
      </Button>
      <Link href="/recuperar-senha" className="justify-self-center py-2 text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline">
        Esqueci minha senha
      </Link>
    </form>
  );
}
