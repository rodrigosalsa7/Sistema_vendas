import type { Metadata, Viewport } from "next";
import { Bricolage_Grotesque, Geist_Mono, Manrope } from "next/font/google";
import { ThemeProvider } from "next-themes";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { RegistrarServiceWorker } from "@/components/pwa";
import { GerenciadorVersao } from "@/components/versao";
import "./globals.css";

const texto = Manrope({ variable: "--fonte-texto", subsets: ["latin"], display: "swap" });
const titulo = Bricolage_Grotesque({ variable: "--fonte-titulo", subsets: ["latin"], display: "swap" });
const numeros = Geist_Mono({ variable: "--fonte-numeros", subsets: ["latin"], display: "swap" });

export const metadata: Metadata = {
  title: { default: "VendaFácil", template: "%s · VendaFácil" },
  description: "Vendas, orçamentos, estoque, recebimentos, recibos e caixa da sua loja, no celular e no computador.",
  applicationName: "VendaFácil",
  appleWebApp: { capable: true, title: "VendaFácil", statusBarStyle: "default" },
  formatDetection: { telephone: false },
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f3f4f1" },
    { media: "(prefers-color-scheme: dark)", color: "#0b0f15" },
  ],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR" suppressHydrationWarning className={`${texto.variable} ${titulo.variable} ${numeros.variable}`}>
      <body className="min-h-dvh">
        <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
          <TooltipProvider>
            {children}
            <Toaster position="top-center" richColors closeButton />
            <GerenciadorVersao />
            <RegistrarServiceWorker />
          </TooltipProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
