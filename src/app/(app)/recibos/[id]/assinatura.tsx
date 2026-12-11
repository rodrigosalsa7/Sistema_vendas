"use client";

import { Eraser, PenLine } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { salvarAssinatura } from "@/app/(app)/vendas/acoes";
import { Button } from "@/components/ui/button";

/** Quadro para o pagador assinar com o dedo (ou mouse). Gera um PNG transparente. */
export function Assinatura({ reciboId }: { reciboId: string }) {
  const router = useRouter();
  const tela = useRef<HTMLCanvasElement>(null);
  const desenhando = useRef(false);
  const [vazio, setVazio] = useState(true);
  const [ocupado, setOcupado] = useState(false);

  useEffect(() => {
    const c = tela.current!;
    const ajustar = () => {
      const r = c.getBoundingClientRect();
      const escala = window.devicePixelRatio || 1;
      c.width = r.width * escala;
      c.height = r.height * escala;
      const ctx = c.getContext("2d")!;
      ctx.scale(escala, escala);
      ctx.lineWidth = 2.2;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.strokeStyle = "#1f1b16";
      setVazio(true);
    };
    ajustar();
    window.addEventListener("resize", ajustar);
    return () => window.removeEventListener("resize", ajustar);
  }, []);

  const ponto = (e: React.PointerEvent) => {
    const r = tela.current!.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top] as const;
  };

  const limpar = () => {
    const c = tela.current!;
    c.getContext("2d")!.clearRect(0, 0, c.width, c.height);
    setVazio(true);
  };

  const salvar = async () => {
    setOcupado(true);
    const r = await salvarAssinatura(reciboId, tela.current!.toDataURL("image/png"));
    setOcupado(false);
    if (!r.ok) return void toast.error(r.erro);
    toast.success(r.mensagem);
    router.refresh();
  };

  return (
    <div className="space-y-3" data-barra-fixa>
      <div className="relative">
        <canvas
          ref={tela}
          aria-label="Área de assinatura"
          className="h-44 w-full touch-none rounded-xl border-2 border-dashed border-input bg-white"
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            desenhando.current = true;
            const ctx = tela.current!.getContext("2d")!;
            const [x, y] = ponto(e);
            ctx.beginPath();
            ctx.moveTo(x, y);
            ctx.lineTo(x + 0.1, y + 0.1);
            ctx.stroke();
            setVazio(false);
          }}
          onPointerMove={(e) => {
            if (!desenhando.current) return;
            const ctx = tela.current!.getContext("2d")!;
            const [x, y] = ponto(e);
            ctx.lineTo(x, y);
            ctx.stroke();
          }}
          onPointerUp={() => (desenhando.current = false)}
          onPointerCancel={() => (desenhando.current = false)}
        />
        {vazio && (
          <span className="pointer-events-none absolute inset-0 grid place-items-center text-sm text-neutral-400">
            <span className="flex items-center gap-2">
              <PenLine className="size-4" /> Assine aqui com o dedo
            </span>
          </span>
        )}
        <span className="pointer-events-none absolute inset-x-8 bottom-10 border-b border-neutral-300" />
      </div>
      <div className="flex gap-2">
        <Button variant="outline" onClick={limpar} disabled={vazio || ocupado}>
          <Eraser /> Limpar
        </Button>
        <Button onClick={() => void salvar()} disabled={vazio || ocupado}>
          {ocupado ? "Salvando…" : "Confirmar assinatura"}
        </Button>
      </div>
    </div>
  );
}
