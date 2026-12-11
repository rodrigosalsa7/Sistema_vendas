"use client";

import Link from "next/link";
import { useActionState } from "react";
import { pedirLink, type EstadoRecuperar } from "./acoes";
import { Campo } from "@/components/campo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export default function RecuperarSenha() {
  const [estado, acao, pendente] = useActionState<EstadoRecuperar, FormData>(pedirLink, {});

  return (
    <div className="space-y-7">
      <div className="space-y-1.5">
        <h1 className="font-display text-4xl tracking-tight">Recuperar senha</h1>
        <p className="text-muted-foreground">Enviamos um link de uso único para você criar uma senha nova.</p>
      </div>
      {estado.enviado ? (
        <div className="space-y-4">
          <p className="rounded-lg bg-ok-suave px-3 py-3 text-sm text-ok">
            Se esse e-mail estiver cadastrado, o link chega em alguns minutos. Confira também o spam.
          </p>
          <Link href="/entrar" className="text-sm font-medium text-primary">
            Voltar para o login
          </Link>
        </div>
      ) : (
        <form action={acao} className="grid gap-4">
          <Campo id="email" rotulo="E-mail" erro={estado.erro}>
            <Input id="email" name="email" type="email" inputMode="email" autoComplete="email" autoCapitalize="none" required autoFocus />
          </Campo>
          <Button type="submit" size="lg" disabled={pendente} className="w-full">
            {pendente ? "Enviando…" : "Enviar link"}
          </Button>
          <Link href="/entrar" className="justify-self-center py-2 text-sm text-muted-foreground hover:text-foreground">
            Voltar para o login
          </Link>
        </form>
      )}
    </div>
  );
}
