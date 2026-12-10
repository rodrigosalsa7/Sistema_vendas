// Fails the build when package.json and the top entry of src/changelog.ts disagree,
// so every published update carries a new, documented version.
import { readFileSync } from 'node:fs';

const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
const changelog = readFileSync(new URL('../src/changelog.ts', import.meta.url), 'utf8');
const versions = [...changelog.matchAll(/version:\s*'([^']+)'/g)].map((match) => match[1]);

if (!/^\d+\.\d+\.\d+$/.test(pkg.version)) {
  console.error(`Versão inválida em package.json: "${pkg.version}" (use MAJOR.MINOR.PATCH).`);
  process.exit(1);
}
if (versions[0] !== pkg.version) {
  console.error(`A versão do package.json (${pkg.version}) não é a primeira do src/changelog.ts (${versions[0] ?? 'nenhuma'}).`);
  console.error('Adicione a nova versão no topo do changelog antes de publicar.');
  process.exit(1);
}
if (new Set(versions).size !== versions.length) {
  console.error('Há versões repetidas em src/changelog.ts.');
  process.exit(1);
}
console.log(`Versão ${pkg.version} conferida.`);
