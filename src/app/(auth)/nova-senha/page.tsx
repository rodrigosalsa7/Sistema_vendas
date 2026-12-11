import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { FormularioNovaSenha } from "./formulario";
import { supabaseServidor } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Criar senha" };

export default async function NovaSenha() {
  const supabase = await supabaseServidor();
  const { data } = await supabase.auth.getUser();
  if (!data.user) redirect("/entrar?erro=link");
  const { data: usuario } = await supabase.from("usuario").select("nome").eq("id", data.user.id).maybeSingle();
  const primeiroAcesso = !data.user.last_sign_in_at || !usuario?.nome;

  return (
    <div className="space-y-7">
      <div className="space-y-1.5">
        <h1 className="font-display text-4xl tracking-tight">{primeiroAcesso ? "Boas-vindas" : "Nova senha"}</h1>
        <p className="text-muted-foreground">
          {primeiroAcesso ? "Crie a sua senha para acessar o sistema." : "Escolha uma senha nova para a sua conta."}
          <br />
          <span className="text-sm">{data.user.email}</span>
        </p>
      </div>
      <FormularioNovaSenha pedirNome={!usuario?.nome} nomeAtual={usuario?.nome ?? ""} />
    </div>
  );
}
