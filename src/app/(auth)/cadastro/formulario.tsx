"use client";

import { Eye, EyeOff } from "lucide-react";
import { useActionState, useState } from "react";
import { cadastrar, type EstadoCadastro } from "./acoes";
import { Campo } from "@/components/campo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

export function FormularioCadastro() {
  const [estado, acao, pendente] = useActionState<EstadoCadastro, FormData>(cadastrar, {});
  const [verSenha, setVerSenha] = useState(false);
  const v = estado.valores;

  return (
    <form action={acao} className="grid gap-4" noValidate>
      <div aria-hidden className="absolute -left-[9999px] h-0 overflow-hidden">
        <label htmlFor="site">Site</label>
        <input id="site" name="site" tabIndex={-1} autoComplete="off" />
      </div>
      <Campo id="nome" rotulo="Nome completo">
        <Input id="nome" name="nome" autoComplete="name" required defaultValue={v?.nome} autoFocus />
      </Campo>
      <Campo id="email" rotulo="E-mail">
        <Input id="email" name="email" type="email" inputMode="email" autoComplete="email" autoCapitalize="none" required defaultValue={v?.email} />
      </Campo>
      <Campo id="telefone" rotulo="Celular" opcional>
        <Input id="telefone" name="telefone" type="tel" inputMode="tel" autoComplete="tel" placeholder="(81) 99999-9999" defaultValue={v?.telefone} />
      </Campo>
      <Campo id="senha" rotulo="Senha" dica="Pelo menos 10 caracteres, com letras e números.">
        <div className="relative">
          <Input id="senha" name="senha" type={verSenha ? "text" : "password"} autoComplete="new-password" required className="pr-12" />
          <button
            type="button"
            onClick={() => setVerSenha((s) => !s)}
            aria-label={verSenha ? "Esconder senha" : "Mostrar senha"}
            className="absolute inset-y-0 right-0 grid w-11 place-items-center text-muted-foreground hover:text-foreground"
          >
            {verSenha ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
          </button>
        </div>
      </Campo>
      <Campo id="mensagem" rotulo="Empresa e função" opcional dica="Ajuda a liberar mais rápido. Ex.: “Bar da Camila, vou cuidar dos orçamentos”.">
        <Textarea id="mensagem" name="mensagem" rows={2} maxLength={500} defaultValue={v?.mensagem} />
      </Campo>
      {estado.erro && (
        <p role="alert" className="rounded-lg bg-atraso-suave px-3 py-2.5 text-sm text-atraso">
          {estado.erro}
        </p>
      )}
      <Button type="submit" size="lg" disabled={pendente} className="mt-1 w-full">
        {pendente ? "Enviando…" : "Criar cadastro"}
      </Button>
    </form>
  );
}
