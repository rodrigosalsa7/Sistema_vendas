import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

interface CampoProps {
  id: string;
  rotulo: string;
  erro?: string;
  dica?: string;
  className?: string;
  children: React.ReactNode;
  opcional?: boolean;
}

/** Rótulo + campo + mensagem de erro em português. */
export function Campo({ id, rotulo, erro, dica, className, children, opcional }: CampoProps) {
  return (
    <div className={cn("grid content-start gap-1.5", className)}>
      <Label htmlFor={id} className="text-sm font-medium">
        {rotulo}
        {opcional && <span className="font-normal text-muted-foreground"> (opcional)</span>}
      </Label>
      {children}
      {erro ? (
        <p id={`${id}-erro`} role="alert" className="text-sm text-destructive">
          {erro}
        </p>
      ) : dica ? (
        <p className="text-xs text-muted-foreground">{dica}</p>
      ) : null}
    </div>
  );
}
