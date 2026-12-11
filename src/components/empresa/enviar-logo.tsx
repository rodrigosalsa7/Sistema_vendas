"use client";

import { ImageUp, Trash2 } from "lucide-react";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { salvarLogo } from "@/app/(app)/empresas/acoes";
import { LogoEmpresa } from "@/components/marca";
import { Button } from "@/components/ui/button";
import { supabaseNavegador } from "@/lib/supabase/client";

/** Reduz a imagem para no máximo 600 px (WebP), mantendo transparência. SVG passa direto. */
async function prepararImagem(arquivo: File): Promise<{ blob: Blob; extensao: string }> {
  if (arquivo.type === "image/svg+xml") return { blob: arquivo, extensao: "svg" };
  const bitmap = await createImageBitmap(arquivo);
  const escala = Math.min(1, 600 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * escala);
  canvas.height = Math.round(bitmap.height * escala);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise<Blob>((ok, falha) => canvas.toBlob((b) => (b ? ok(b) : falha(new Error("imagem"))), "image/webp", 0.9));
  return { blob, extensao: "webp" };
}

export function EnviarLogo({ empresaId, nome, cor, logoUrl }: { empresaId: string; nome: string; cor: string; logoUrl: string | null }) {
  const entrada = useRef<HTMLInputElement>(null);
  const [atual, setAtual] = useState(logoUrl);
  const [ocupado, setOcupado] = useState(false);

  const enviar = async (arquivo: File | undefined) => {
    if (!arquivo) return;
    if (!/^image\/(png|jpeg|webp|svg\+xml)$/.test(arquivo.type)) return void toast.error("Use uma imagem PNG, JPG, WebP ou SVG.");
    if (arquivo.size > 8 * 1024 * 1024) return void toast.error("Imagem muito grande (máximo 8 MB).");
    setOcupado(true);
    try {
      const { blob, extensao } = await prepararImagem(arquivo);
      if (blob.size > 1024 * 1024) throw new Error("Logo acima de 1 MB depois de reduzido.");
      const caminho = `${empresaId}/logo-${Date.now()}.${extensao}`;
      const { error } = await supabaseNavegador().storage.from("logos").upload(caminho, blob, { contentType: blob.type || arquivo.type, cacheControl: "31536000" });
      if (error) throw error;
      const r = await salvarLogo(empresaId, caminho);
      if (!r.ok) throw new Error(r.erro);
      setAtual(URL.createObjectURL(blob));
      toast.success(r.mensagem);
    } catch (e) {
      toast.error(e instanceof Error && e.message.includes("1 MB") ? e.message : "Não foi possível enviar o logo.");
    } finally {
      setOcupado(false);
      if (entrada.current) entrada.current.value = "";
    }
  };

  const remover = async () => {
    setOcupado(true);
    const r = await salvarLogo(empresaId, null);
    setOcupado(false);
    if (!r.ok) return void toast.error(r.erro);
    setAtual(null);
    toast.success(r.mensagem);
  };

  return (
    <div className="flex items-center gap-4">
      <LogoEmpresa nome={nome || "?"} logoUrl={atual} cor={cor} className="size-20 rounded-xl text-xl" />
      <div className="flex flex-wrap gap-2">
        <input ref={entrada} type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" className="sr-only" onChange={(e) => void enviar(e.target.files?.[0])} aria-label="Escolher logo" />
        <Button type="button" variant="outline" disabled={ocupado} onClick={() => entrada.current?.click()}>
          <ImageUp /> {ocupado ? "Enviando…" : atual ? "Trocar logo" : "Enviar logo"}
        </Button>
        {atual && (
          <Button type="button" variant="ghost" disabled={ocupado} onClick={() => void remover()} aria-label="Remover logo">
            <Trash2 />
          </Button>
        )}
      </div>
    </div>
  );
}
