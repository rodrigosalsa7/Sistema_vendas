"use client";

import { Mail, MessageCircle, Phone } from "lucide-react";
import { Button } from "@/components/ui/button";
import { linkEmail, linkLigacao, linkWhatsApp } from "@/lib/dominio";
import { cn } from "@/lib/utils";

interface ContatoProps {
  telefone?: string | null;
  email?: string | null;
  mensagem?: string;
  assunto?: string;
  /** Só ícones (listas). */
  compacto?: boolean;
  className?: string;
}

/**
 * WhatsApp (abre a conversa com o número do cliente), ligação e e-mail (sai da conta de e-mail de quem usa o aparelho).
 * Botões sem número/e-mail não aparecem.
 */
export function ContatoRapido({ telefone, email, mensagem, assunto, compacto, className }: ContatoProps) {
  const whatsapp = linkWhatsApp(telefone, mensagem);
  const ligar = linkLigacao(telefone);
  const correio = linkEmail(email, assunto, mensagem);
  if (!whatsapp && !ligar && !correio) return null;

  const tamanho = compacto ? "icon" : "default";
  return (
    <div className={cn("flex flex-wrap gap-2", className)}>
      {whatsapp && (
        <Button variant="outline" size={tamanho} aria-label="Conversar no WhatsApp" title="WhatsApp" className="text-[#128c4b] hover:text-[#0e7a40]" render={<a href={whatsapp} target="_blank" rel="noopener" />}>
          <MessageCircle /> {!compacto && "WhatsApp"}
        </Button>
      )}
      {ligar && (
        <Button variant="outline" size={tamanho} aria-label="Ligar" title="Ligar" render={<a href={ligar} />}>
          <Phone /> {!compacto && "Ligar"}
        </Button>
      )}
      {correio && (
        <Button variant="outline" size={tamanho} aria-label="Enviar e-mail" title="E-mail" render={<a href={correio} />}>
          <Mail /> {!compacto && "E-mail"}
        </Button>
      )}
    </div>
  );
}
