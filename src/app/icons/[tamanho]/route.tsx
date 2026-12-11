import { ImageResponse } from "next/og";

const TAMANHOS = ["192", "512", "maskable-512"] as const;

export function generateStaticParams() {
  return TAMANHOS.map((tamanho) => ({ tamanho }));
}

/** Ícones PNG do app (Android/instalação): etiqueta de preço com o visto, sobre o azul-cobalto. */
export async function GET(_req: Request, { params }: { params: Promise<{ tamanho: string }> }) {
  const { tamanho } = await params;
  const maskable = tamanho.startsWith("maskable");
  const lado = Number(tamanho.replace("maskable-", "")) || 512;
  const desenho = Math.round(lado * (maskable ? 0.72 : 0.92));

  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", background: "#2754c5", borderRadius: maskable ? 0 : lado * 0.22 }}>
        <svg width={desenho} height={desenho} viewBox="0 0 64 64">
          <path d="M13 32 26.5 17.5a5 5 0 0 1 3.7-1.6H47a5 5 0 0 1 5 5v22.2a5 5 0 0 1-5 5H30.2a5 5 0 0 1-3.7-1.6Z" fill="#fff" />
          <circle cx="25" cy="32" r="3.6" fill="#2754c5" />
          <path d="m33.5 32.5 4.6 4.8 8.4-10.1" fill="none" stroke="#2754c5" strokeWidth="4.2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </div>
    ),
    { width: lado, height: lado },
  );
}
