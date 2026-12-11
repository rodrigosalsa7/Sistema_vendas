"use client";

import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { useTelaGrande } from "@/hooks/use-media";
import { cn } from "@/lib/utils";

interface PainelProps {
  aberto: boolean;
  aoMudar: (aberto: boolean) => void;
  titulo: string;
  descricao?: string;
  children: React.ReactNode;
  rodape?: React.ReactNode;
  className?: string;
}

/**
 * Janela que vira "folha inferior" (bottom sheet) no celular e diálogo centralizado
 * no tablet e computador.
 */
export function Painel({ aberto, aoMudar, titulo, descricao, children, rodape, className }: PainelProps) {
  const grande = useTelaGrande();

  if (grande) {
    return (
      <Dialog open={aberto} onOpenChange={(v) => aoMudar(v)}>
        <DialogContent className={cn("max-h-[88dvh] overflow-y-auto p-6 sm:max-w-md", className)}>
          <DialogHeader>
            <DialogTitle className="text-lg font-semibold">{titulo}</DialogTitle>
            {descricao ? <DialogDescription>{descricao}</DialogDescription> : <DialogDescription className="sr-only">{titulo}</DialogDescription>}
          </DialogHeader>
          {children}
          {rodape && <DialogFooter className="mt-2 gap-2">{rodape}</DialogFooter>}
        </DialogContent>
      </Dialog>
    );
  }

  return (
    <Sheet open={aberto} onOpenChange={(v) => aoMudar(v)}>
      <SheetContent side="bottom" className={cn("max-h-[92dvh] gap-0 overflow-y-auto rounded-t-2xl pb-[env(safe-area-inset-bottom)]", className)}>
        <div aria-hidden className="mx-auto mt-2 h-1.5 w-10 rounded-full bg-border" />
        <SheetHeader className="px-5 pt-3 pb-2 text-left">
          <SheetTitle className="text-lg font-semibold">{titulo}</SheetTitle>
          {descricao ? <SheetDescription>{descricao}</SheetDescription> : <SheetDescription className="sr-only">{titulo}</SheetDescription>}
        </SheetHeader>
        <div className="px-5 pb-2">{children}</div>
        {rodape && <SheetFooter className="flex-row-reverse gap-2 px-5 pt-2 pb-5 *:flex-1">{rodape}</SheetFooter>}
      </SheetContent>
    </Sheet>
  );
}
