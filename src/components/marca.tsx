import { iniciais } from "@/lib/formatacao";
import { cn } from "@/lib/utils";

/** Logo da empresa; sem logo, as iniciais sobre a cor da empresa. */
export function LogoEmpresa({ nome, logoUrl, cor, className }: { nome: string; logoUrl: string | null; cor: string; className?: string }) {
  if (logoUrl) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={logoUrl} alt="" className={cn("size-9 shrink-0 rounded-md bg-white object-contain p-0.5", className)} />
    );
  }
  return (
    <span aria-hidden className={cn("grid size-9 shrink-0 place-items-center rounded-md text-sm font-semibold text-white", className)} style={{ background: cor }}>
      {iniciais(nome)}
    </span>
  );
}

export function AvatarIniciais({ nome, className }: { nome: string; className?: string }) {
  return (
    <span aria-hidden className={cn("grid size-9 shrink-0 place-items-center rounded-full bg-secondary text-xs font-semibold text-secondary-foreground", className)}>
      {iniciais(nome)}
    </span>
  );
}
