import { supabaseAdmin } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

/**
 * Chamado uma vez por dia pela Vercel (vercel.json → crons).
 * O plano gratuito do Supabase pausa o projeto após 7 dias sem uso; esta consulta leve conta como uso,
 * então o banco fica sempre no ar mesmo em semanas sem ninguém abrir o app.
 * Só aceita a chamada da própria Vercel (cabeçalho com CRON_SECRET).
 */
export async function GET(req: Request) {
  const segredo = process.env.CRON_SECRET;
  if (!segredo || req.headers.get("authorization") !== `Bearer ${segredo}`) return new Response("Não autorizado", { status: 401 });
  const { error } = await supabaseAdmin().from("empresa").select("id", { count: "exact", head: true });
  if (error) {
    console.error("manter-ativo falhou:", error.message);
    return Response.json({ ok: false }, { status: 500 });
  }
  return Response.json({ ok: true, em: new Date().toISOString() }, { headers: { "Cache-Control": "no-store" } });
}
