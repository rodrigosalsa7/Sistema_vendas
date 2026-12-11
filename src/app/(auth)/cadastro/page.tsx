import type { Metadata } from "next";
import Link from "next/link";
import { FormularioCadastro } from "./formulario";

export const metadata: Metadata = { title: "Criar cadastro" };

export default function Cadastro() {
  return (
    <div className="space-y-7">
      <div className="space-y-1.5">
        <h1 className="font-display text-4xl tracking-tight">Criar cadastro</h1>
        <p className="text-muted-foreground">Depois de enviar, o administrador libera seu acesso e define em qual empresa e com qual função você vai entrar.</p>
      </div>
      <FormularioCadastro />
      <p className="text-center text-sm text-muted-foreground">
        Já tem cadastro?{" "}
        <Link href="/entrar" className="font-medium text-foreground underline-offset-4 hover:underline">
          Entrar
        </Link>
      </p>
    </div>
  );
}
