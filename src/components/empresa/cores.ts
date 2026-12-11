/** Cores sugeridas para a empresa. Todas têm contraste AA com texto branco. */
export const CORES_SUGERIDAS = [
  { nome: "Cobalto", valor: "#2754C5" },
  { nome: "Azul petróleo", valor: "#1F4E6B" },
  { nome: "Verde esmeralda", valor: "#1F6B4F" },
  { nome: "Bordô", valor: "#8A2436" },
  { nome: "Rosa queimado", valor: "#9B3D63" },
  { nome: "Ameixa", valor: "#6A2C55" },
  { nome: "Terracota", valor: "#9A4220" },
  { nome: "Grafite", valor: "#36332F" },
];

function luminancia(hex: string) {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Contraste da cor com texto branco (WCAG). AA pede 4,5 ou mais. */
export function contrasteComBranco(hex: string) {
  if (!/^#[0-9a-fA-F]{6}$/.test(hex)) return 0;
  return 1.05 / (luminancia(hex) + 0.05);
}
