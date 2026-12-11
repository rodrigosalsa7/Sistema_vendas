import { toast } from "sonner";

export function avisarEmBreve(nome: string, versao: string) {
  toast(`${nome} chega na ${versao}`, { description: "Esta parte do sistema está nas próximas fases de entrega." });
}

export function ativo(caminho: string, href: string) {
  return caminho === href || caminho.startsWith(`${href}/`);
}
