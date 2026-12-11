// Falha o build quando package.json, src/lib/changelog.ts e CHANGELOG.md não estão na mesma versão.
import { readFileSync } from "node:fs";

const raiz = new URL("../", import.meta.url);
const pkg = JSON.parse(readFileSync(new URL("package.json", raiz), "utf8"));
const changelogApp = readFileSync(new URL("src/lib/changelog.ts", raiz), "utf8");
const changelogMd = readFileSync(new URL("CHANGELOG.md", raiz), "utf8");

const versoesApp = [...changelogApp.matchAll(/versao:\s*"([^"]+)"/g)].map((m) => m[1]);
const versoesMd = [...changelogMd.matchAll(/^## \[(\d+\.\d+\.\d+)\]/gm)].map((m) => m[1]);

const erros = [];
if (!/^\d+\.\d+\.\d+$/.test(pkg.version)) erros.push(`Versão inválida em package.json: "${pkg.version}".`);
if (versoesApp[0] !== pkg.version) erros.push(`src/lib/changelog.ts começa em ${versoesApp[0] ?? "nenhuma"}, mas package.json está em ${pkg.version}.`);
if (versoesMd[0] !== pkg.version) erros.push(`CHANGELOG.md começa em ${versoesMd[0] ?? "nenhuma"}, mas package.json está em ${pkg.version}.`);
if (new Set(versoesApp).size !== versoesApp.length) erros.push("Há versões repetidas em src/lib/changelog.ts.");

if (erros.length) {
  console.error(erros.join("\n"));
  console.error("Atualize a versão e o histórico antes de publicar.");
  process.exit(1);
}
console.log(`Versão ${pkg.version} conferida.`);
