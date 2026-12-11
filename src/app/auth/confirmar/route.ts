import type { EmailOtpType } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { destinoSeguro, registrarEvento } from "@/lib/auditoria";
import { supabaseServidor } from "@/lib/supabase/server";

/**
 * Links de e-mail no formato com código (?token_hash= ou ?code=), usados com modelos
 * de e-mail próprios (exigem SMTP próprio). O formato padrão do Supabase cai em /auth/concluir.
 */
export async function GET(request: NextRequest) {
  const url = request.nextUrl;
  const tokenHash = url.searchParams.get("token_hash");
  const tipo = url.searchParams.get("type") as EmailOtpType | null;
  const codigo = url.searchParams.get("code");
  const padrao = tipo === "invite" || tipo === "recovery" ? "/nova-senha" : "/inicio";
  const destino = destinoSeguro(url.searchParams.get("next"), padrao);

  const supabase = await supabaseServidor();
  let usuarioId: string | null = null;

  if (tokenHash && tipo) {
    const { data, error } = await supabase.auth.verifyOtp({ type: tipo, token_hash: tokenHash });
    if (!error) usuarioId = data.user?.id ?? null;
  } else if (codigo) {
    const { data, error } = await supabase.auth.exchangeCodeForSession(codigo);
    if (!error) usuarioId = data.user?.id ?? null;
  }

  if (!usuarioId) return NextResponse.redirect(new URL("/entrar?erro=link", url.origin));

  await registrarEvento({ acao: tipo === "invite" ? "convite_aceito" : "link_por_email", usuarioId });
  const resposta = NextResponse.redirect(new URL(destino, url.origin));
  resposta.cookies.set("vf_atividade", String(Date.now()), { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/" });
  return resposta;
}
