import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

/** Minutos sem uso até a sessão terminar. */
const INATIVIDADE_MIN = 30;
export const COOKIE_ATIVIDADE = "vf_atividade";

const PUBLICAS = ["/entrar", "/cadastro", "/recuperar-senha", "/auth/", "/api/versao", "/api/manter-ativo", "/offline"];

/**
 * Executa antes de cada página:
 * - renova a sessão do Supabase nos cookies;
 * - manda para /entrar quem não está logado;
 * - encerra a sessão após 30 minutos sem uso.
 */
export async function proxy(request: NextRequest) {
  let resposta = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL ?? "",
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "",
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(lista, cabecalhos) {
          lista.forEach(({ name, value }) => request.cookies.set(name, value));
          resposta = NextResponse.next({ request });
          lista.forEach(({ name, value, options }) => resposta.cookies.set(name, value, options));
          Object.entries(cabecalhos ?? {}).forEach(([chave, valor]) => resposta.headers.set(chave, valor));
        },
      },
    },
  );

  // Não coloque código entre a criação do cliente e getClaims().
  const { data } = await supabase.auth.getClaims();
  const logado = Boolean(data?.claims?.sub);
  const caminho = request.nextUrl.pathname;
  const publica = PUBLICAS.some((p) => caminho === p || caminho.startsWith(p));

  const redirecionar = (destino: string, params?: Record<string, string>) => {
    const url = request.nextUrl.clone();
    url.pathname = destino;
    url.search = "";
    Object.entries(params ?? {}).forEach(([k, v]) => url.searchParams.set(k, v));
    const r = NextResponse.redirect(url);
    resposta.cookies.getAll().forEach((c) => r.cookies.set(c));
    return r;
  };

  if (!logado) {
    if (publica) return resposta;
    const params: Record<string, string> = {};
    if (caminho !== "/" && caminho !== "/inicio") params.volta = caminho + request.nextUrl.search;
    return redirecionar("/entrar", params);
  }

  // Sessão expirada por inatividade.
  const ultima = Number(request.cookies.get(COOKIE_ATIVIDADE)?.value ?? 0);
  if (ultima && Date.now() - ultima > INATIVIDADE_MIN * 60_000) {
    await supabase.auth.signOut();
    const r = redirecionar("/entrar", { motivo: "inatividade" });
    r.cookies.delete(COOKIE_ATIVIDADE);
    return r;
  }

  // Verificação de versão e pré-carregamento de links não contam como uso.
  const automatica = caminho.startsWith("/api/versao") || request.headers.has("next-router-prefetch");
  if (automatica) return resposta;

  resposta.cookies.set(COOKIE_ATIVIDADE, String(Date.now()), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 12,
  });

  if (caminho === "/entrar" || caminho === "/cadastro" || caminho === "/") return redirecionar("/inicio");
  return resposta;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|icon|apple-icon|manifest.webmanifest|sw.js|icons/|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};
