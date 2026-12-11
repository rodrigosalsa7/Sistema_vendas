/** Variáveis de ambiente públicas (vão para o navegador). */
export const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
export const SUPABASE_CHAVE_PUBLICA =
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000").replace(/\/$/, "");
export const AMBIENTE = (process.env.NEXT_PUBLIC_AMBIENTE ?? "desenvolvimento") as
  | "desenvolvimento"
  | "homologacao"
  | "producao";

export const supabaseConfigurado = Boolean(SUPABASE_URL && SUPABASE_CHAVE_PUBLICA);

/** Para onde os links de convite e de recuperação de senha levam. */
export const LINK_EMAIL = `${SITE_URL}/auth/concluir`;
