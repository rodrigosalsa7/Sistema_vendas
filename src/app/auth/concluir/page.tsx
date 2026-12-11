"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { supabaseNavegador } from "@/lib/supabase/client";
import { registrarEntradaPorLink } from "./acoes";

/**
 * Destino dos links de convite e de recuperação de senha.
 * O e-mail padrão do Supabase devolve a sessão no fragmento (#access_token=…),
 * que só existe no navegador; por isso esta página roda no cliente.
 */
export default function ConcluirLink() {
  const [falhou, setFalhou] = useState(false);

  useEffect(() => {
    const busca = window.location.search;
    // Formatos antigos (?code= ou ?token_hash=) continuam sendo tratados no servidor.
    if (/[?&](code|token_hash)=/.test(busca)) {
      window.location.replace(`/auth/confirmar${busca}`);
      return;
    }

    const params = new URLSearchParams(window.location.hash.slice(1));
    // Limpa o endereço antes de criar o cliente, para os tokens não ficarem no histórico.
    window.history.replaceState(null, "", window.location.pathname);

    const accessToken = params.get("access_token");
    const refreshToken = params.get("refresh_token");
    const entrar = async () => {
      if (!accessToken || !refreshToken) return setFalhou(true);
      const resultado: { error: unknown } = await supabaseNavegador().auth.setSession({
        access_token: accessToken,
        refresh_token: refreshToken,
      });
      if (resultado.error) return setFalhou(true);
      await registrarEntradaPorLink(params.get("type") ?? "").catch(() => undefined);
      window.location.replace("/nova-senha");
    };
    void entrar();
  }, []);

  if (!falhou) {
    return (
      <main className="grid min-h-dvh place-items-center p-6">
        <p className="text-muted-foreground">Abrindo seu acesso…</p>
      </main>
    );
  }

  return (
    <main className="grid min-h-dvh place-items-center p-6">
      <div className="max-w-sm space-y-4 text-center">
        <h1 className="font-display text-3xl tracking-tight">Link expirado ou já usado</h1>
        <p className="text-muted-foreground">
          Por segurança, cada link funciona uma vez e por tempo limitado. Peça um novo para continuar.
        </p>
        <div className="flex flex-col gap-2">
          <Link href="/recuperar-senha" className="text-sm font-medium underline underline-offset-4">
            Pedir um novo link
          </Link>
          <Link href="/entrar" className="text-sm text-muted-foreground underline underline-offset-4">
            Voltar para entrar
          </Link>
        </div>
      </div>
    </main>
  );
}
