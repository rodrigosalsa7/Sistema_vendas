"use client";

import { Download, Mail, MessageCircle, Share2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { linkEmail, linkWhatsApp } from "@/lib/dominio";

interface CompartilharProps {
  url: string; // rota do PDF
  nomeArquivo: string;
  mensagem: string;
  telefone?: string | null;
  email?: string | null;
  aoCompartilhar?: () => void;
}

/**
 * Enviar o PDF pelo menu do celular (WhatsApp, e-mail e outros apps), abrir/baixar,
 * ou abrir direto a conversa do WhatsApp com o número do cliente e o e-mail com o texto pronto.
 */
export function CompartilharPdf({ url, nomeArquivo, mensagem, telefone, email, aoCompartilhar }: CompartilharProps) {
  const [ocupado, setOcupado] = useState(false);

  const baixarArquivo = async () => {
    const r = await fetch(url);
    if (!r.ok) throw new Error("Não foi possível gerar o PDF.");
    return new File([await r.blob()], nomeArquivo, { type: "application/pdf" });
  };

  const salvarNoAparelho = (arquivo: File) => {
    const link = document.createElement("a");
    link.href = URL.createObjectURL(arquivo);
    link.download = nomeArquivo;
    link.click();
  };

  const compartilhar = async () => {
    setOcupado(true);
    try {
      const arquivo = await baixarArquivo();
      if (navigator.canShare?.({ files: [arquivo] })) {
        await navigator.share({ files: [arquivo], title: nomeArquivo, text: mensagem });
      } else {
        salvarNoAparelho(arquivo);
        toast.message("PDF baixado. Anexe na conversa do WhatsApp ou no e-mail.");
      }
      aoCompartilhar?.();
    } catch (e) {
      if ((e as Error).name !== "AbortError") toast.error((e as Error).message || "Não foi possível compartilhar.");
    } finally {
      setOcupado(false);
    }
  };

  /** No computador, o WhatsApp Web não recebe arquivo pelo link: baixa o PDF junto para anexar. */
  const abrirWhatsApp = async () => {
    aoCompartilhar?.();
    if (window.matchMedia("(pointer: fine)").matches) {
      try {
        salvarNoAparelho(await baixarArquivo());
        toast.message("PDF baixado. Arraste o arquivo para a conversa que abriu.");
      } catch {}
    }
  };

  const whatsapp = linkWhatsApp(telefone, mensagem);
  const correio = linkEmail(email, nomeArquivo.replace(/\.pdf$/, ""), mensagem);

  return (
    <div className="flex flex-wrap gap-2">
      <Button type="button" onClick={() => void compartilhar()} disabled={ocupado}>
        <Share2 /> {ocupado ? "Gerando…" : "Enviar PDF"}
      </Button>
      {whatsapp && (
        <Button type="button" variant="outline" className="text-[#128c4b] hover:text-[#0e7a40]" render={<a href={whatsapp} target="_blank" rel="noopener" onClick={() => void abrirWhatsApp()} />}>
          <MessageCircle /> WhatsApp
        </Button>
      )}
      {correio && (
        <Button type="button" variant="outline" render={<a href={correio} onClick={() => aoCompartilhar?.()} />}>
          <Mail /> E-mail
        </Button>
      )}
      <Button type="button" variant="outline" render={<a href={url} target="_blank" rel="noopener" />}>
        <Download /> Abrir PDF
      </Button>
    </div>
  );
}
