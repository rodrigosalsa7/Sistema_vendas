import { VERSAO_APP, BUILD_COMMIT, BUILD_DATA } from "@/lib/versao";

export const dynamic = "force-static";

/** Versão publicada. O app aberto compara com a própria versão para avisar que há atualização. */
export function GET() {
  return Response.json({ versao: VERSAO_APP, commit: BUILD_COMMIT, data: BUILD_DATA }, { headers: { "Cache-Control": "no-store" } });
}
