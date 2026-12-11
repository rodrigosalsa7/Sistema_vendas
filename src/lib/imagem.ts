/** Recorta no centro (quadrado), reduz e comprime em JPEG até caber no limite. Só no navegador. */
export async function prepararFoto(arquivo: File, { quadrado = true, lado = 1000, limiteBytes = 500 * 1024 } = {}): Promise<Blob> {
  const bitmap = await createImageBitmap(arquivo);
  const origemLado = Math.min(bitmap.width, bitmap.height);
  const sx = quadrado ? (bitmap.width - origemLado) / 2 : 0;
  const sy = quadrado ? (bitmap.height - origemLado) / 2 : 0;
  const sw = quadrado ? origemLado : bitmap.width;
  const sh = quadrado ? origemLado : bitmap.height;

  let escala = Math.min(1, lado / Math.max(sw, sh));
  for (let tentativa = 0; tentativa < 6; tentativa++) {
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(sw * escala));
    canvas.height = Math.max(1, Math.round(sh * escala));
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(bitmap, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);
    for (const qualidade of [0.85, 0.75, 0.65]) {
      const blob = await new Promise<Blob>((ok, falha) => canvas.toBlob((b) => (b ? ok(b) : falha(new Error("imagem"))), "image/jpeg", qualidade));
      if (blob.size <= limiteBytes) return blob;
    }
    escala *= 0.8;
  }
  throw new Error("Não consegui reduzir a foto. Tente outra.");
}
