import { Clock } from "lucide-react";
import Link from "next/link";
import { sair } from "@/app/(app)/acoes";
import { Button, buttonVariants } from "@/components/ui/button";
import { dataCurta } from "@/lib/dominio";
import { supabaseServidor } from "@/lib/supabase/server";

/** Pedido de acesso de quem se cadastrou pela tela de entrada (se houver). */
async function meuPedido() {
  const supabase = await supabaseServidor();
  const { data: claims } = await supabase.auth.getClaims();
  const id = claims?.claims?.sub;
  if (!id) return null;
  const { data } = await supabase.from("solicitacao_acesso").select("status, motivo_recusa, criado_em").eq("usuario_id", id).maybeSingle();
  return data;
}

export default async function SemAcesso({ searchParams }: { searchParams: Promise<{ motivo?: string }> }) {
  const { motivo } = await searchParams;
  const pedido = motivo === "conta" ? null : await meuPedido();
  const pendente = pedido?.status === "pendente";
  const recusado = pedido?.status === "recusado";

  const titulo = motivo === "conta" ? "Conta desativada" : pendente ? "Cadastro recebido" : recusado ? "Cadastro não aprovado" : "Sem empresa liberada";
  const texto =
    motivo === "conta"
      ? "Seu acesso ao sistema foi desativado. Fale com o administrador se achar que é um engano."
      : pendente
        ? `Seu cadastro de ${dataCurta(pedido.criado_em)} está aguardando a aprovação do administrador, que vai definir a empresa e a sua função. Assim que for liberado, é só entrar de novo.`
        : recusado
          ? `O administrador não aprovou este cadastro${pedido.motivo_recusa ? `: ${pedido.motivo_recusa}` : "."} Fale com ele se achar que é um engano.`
          : "Seu login está ativo, mas nenhuma empresa liberou acesso para você ainda. Peça ao administrador da empresa para te convidar.";

  return (
    <main className="grid min-h-dvh place-items-center p-6">
      <div className="max-w-sm space-y-4 text-center">
        {pendente && (
          <span className="mx-auto grid size-14 place-items-center rounded-full bg-marca-suave text-primary">
            <Clock className="size-7" />
          </span>
        )}
        <h1 className="font-display text-4xl tracking-tight">{titulo}</h1>
        <p className="text-muted-foreground">{texto}</p>
        <div className="flex flex-wrap justify-center gap-2">
          {pendente && (
            <Link href="/inicio" className={buttonVariants({ size: "lg" })}>
              Já fui liberado
            </Link>
          )}
          <form
            action={async () => {
              "use server";
              await sair();
            }}
          >
            <Button type="submit" variant="outline" size="lg">
              Sair
            </Button>
          </form>
        </div>
      </div>
    </main>
  );
}
