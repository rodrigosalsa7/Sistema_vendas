"use client";

import { Camera, ImageUp, LoaderCircle, Trash2 } from "lucide-react";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { prepararFoto } from "@/lib/imagem";
import { supabaseNavegador } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";

interface EnviarFotoProps {
  bucket: "produtos" | "comprovantes";
  pasta: string; // id da empresa
  prefixo: string;
  previa: string | null;
  aoEnviar: (caminho: string | null, previa: string | null) => void | Promise<void>;
  quadrado?: boolean;
  rotulo?: string;
  className?: string;
  /** Aceita PDF (comprovantes). */
  aceitaPdf?: boolean;
}

/** "Tirar foto" (abre a câmera do celular) e "Escolher da galeria"; recorte quadrado e compressão até 500 KB. */
export function EnviarFoto({ bucket, pasta, prefixo, previa, aoEnviar, quadrado = true, rotulo = "Foto", className, aceitaPdf }: EnviarFotoProps) {
  const camera = useRef<HTMLInputElement>(null);
  const galeria = useRef<HTMLInputElement>(null);
  const [ocupado, setOcupado] = useState(false);
  const [atual, setAtual] = useState(previa);

  const enviar = async (arquivo: File | undefined) => {
    if (!arquivo) return;
    setOcupado(true);
    try {
      let blob: Blob = arquivo;
      let extensao = "pdf";
      if (arquivo.type === "application/pdf") {
        if (!aceitaPdf) throw new Error("Use uma imagem.");
        if (arquivo.size > 3 * 1024 * 1024) throw new Error("PDF acima de 3 MB.");
      } else {
        if (!arquivo.type.startsWith("image/")) throw new Error("Use uma imagem.");
        blob = await prepararFoto(arquivo, { quadrado });
        extensao = "jpg";
      }
      const caminho = `${pasta}/${prefixo}-${Date.now()}.${extensao}`;
      const { error } = await supabaseNavegador().storage.from(bucket).upload(caminho, blob, { contentType: blob.type || arquivo.type });
      if (error) throw new Error("Não foi possível enviar o arquivo.");
      const url = extensao === "pdf" ? null : URL.createObjectURL(blob);
      setAtual(url);
      await aoEnviar(caminho, url);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível enviar.");
    } finally {
      setOcupado(false);
      if (camera.current) camera.current.value = "";
      if (galeria.current) galeria.current.value = "";
    }
  };

  const aceitar = aceitaPdf ? "image/*,application/pdf" : "image/*";

  return (
    <div className={cn("flex items-center gap-4", className)}>
      <div className={cn("grid size-20 shrink-0 place-items-center overflow-hidden rounded-xl border border-border bg-muted text-xs text-muted-foreground", !quadrado && "w-28")}>
        {ocupado ? (
          <LoaderCircle className="size-5 animate-spin" />
        ) : atual ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={atual} alt={rotulo} className="size-full object-cover" />
        ) : (
          rotulo
        )}
      </div>
      <div className="flex flex-wrap gap-2">
        <input ref={camera} type="file" accept="image/*" capture="environment" className="sr-only" onChange={(e) => void enviar(e.target.files?.[0])} aria-label="Tirar foto" />
        <input ref={galeria} type="file" accept={aceitar} className="sr-only" onChange={(e) => void enviar(e.target.files?.[0])} aria-label="Escolher arquivo" />
        <Button type="button" variant="outline" disabled={ocupado} onClick={() => camera.current?.click()}>
          <Camera /> Tirar foto
        </Button>
        <Button type="button" variant="outline" disabled={ocupado} onClick={() => galeria.current?.click()}>
          <ImageUp /> {aceitaPdf ? "Escolher arquivo" : "Galeria"}
        </Button>
        {atual && (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label="Remover"
            disabled={ocupado}
            onClick={() => {
              setAtual(null);
              void aoEnviar(null, null);
            }}
          >
            <Trash2 />
          </Button>
        )}
      </div>
    </div>
  );
}
