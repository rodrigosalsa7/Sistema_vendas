import { Estrutura } from "@/components/shell/estrutura";
import { obterContexto } from "@/lib/contexto";

export default async function LayoutApp({ children }: { children: React.ReactNode }) {
  const ctx = await obterContexto();
  const cor = ctx.empresa?.cor_primaria ?? "#2754c5";

  return (
    <>
      {/* Cor da empresa ativa (validada no banco: #RRGGBB). */}
      <style>{`:root{--marca:${/^#[0-9a-fA-F]{6}$/.test(cor) ? cor : "#8e3b1f"}}`}</style>
      <Estrutura
        usuario={{ nome: ctx.usuario.nome, email: ctx.usuario.email }}
        empresas={ctx.empresas.filter((e) => e.ativa)}
        empresa={ctx.empresa}
        perfil={ctx.perfil}
        superAdmin={ctx.superAdmin}
      >
        {children}
      </Estrutura>
    </>
  );
}
