import { Download } from "lucide-react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Cabecalho } from "@/components/cabecalho";
import { Button } from "@/components/ui/button";
import { contextoComEmpresa } from "@/lib/contexto";
import { pode } from "@/lib/dominio";

export const metadata: Metadata = { title: "Cópia de segurança" };

export default async function Backup() {
  const ctx = await contextoComEmpresa();
  if (!pode.administrar(ctx)) redirect("/inicio?aviso=sem-permissao");
  return (
    <div className="max-w-2xl space-y-6">
      <Cabecalho titulo="Cópia de segurança" descricao={`Todos os dados de ${ctx.empresa.nome_fantasia} numa planilha, uma aba por tabela.`} voltar={{ href: "/configuracoes", rotulo: "Configurações" }} />
      <section className="space-y-4 rounded-xl border border-border bg-card p-5">
        <div className="space-y-1">
          <h2 className="font-medium">Baixar cópia completa</h2>
          <p className="text-sm text-muted-foreground">
            Produtos, estoque, clientes, orçamentos, vendas, pagamentos, recibos, caixa, catálogos e auditoria, com os custos dos produtos. Guarde em lugar seguro: a planilha tem dados pessoais dos clientes.
          </p>
        </div>
        <Button render={<a href="/configuracoes/backup/exportar" download />}>
          <Download /> Baixar Excel
        </Button>
      </section>
      <section className="space-y-2 text-sm text-muted-foreground">
        <h2 className="font-medium text-foreground">Cópia automática</h2>
        <p>Além desta, o banco inteiro é copiado todo dia e a cópia fica guardada por 30 dias. Fotos, logos e comprovantes ficam no armazenamento e não entram na planilha.</p>
      </section>
    </div>
  );
}
