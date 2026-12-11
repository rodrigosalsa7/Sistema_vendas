import type { Metadata } from "next";
import { FormularioNovaEmpresa } from "./formulario";
import { Cabecalho } from "@/components/cabecalho";
import { exigirSuperAdmin } from "@/lib/contexto";

export const metadata: Metadata = { title: "Nova empresa" };

export default async function NovaEmpresa() {
  await exigirSuperAdmin();
  return (
    <div className="max-w-xl">
      <Cabecalho titulo="Nova empresa" descricao="O básico para começar. Logo, endereço, Pix e o resto você completa em seguida." voltar={{ href: "/empresas", rotulo: "Empresas" }} />
      <FormularioNovaEmpresa />
    </div>
  );
}
