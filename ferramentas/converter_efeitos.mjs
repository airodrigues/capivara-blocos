// Converte os efeitos escolhidos (WAV) para AAC 64 kbps mono (ou 96 kbps estereo, no som com `estereo: true`, como a
// festa) e copia o sons.json para o jogo.
//
// Uso (a partir da pasta do prototipo):
//   node ferramentas/converter_efeitos.mjs                       # usa os padroes abaixo
//   node ferramentas/converter_efeitos.mjs ../audio/escolhidos src/assets/audio
//
// Grava `<saida>/<id>.m4a` para cada som do sons.json e uma copia exata do sons.json.
// Os WAV de origem nao sao alterados. Precisa do ffmpeg no PATH.
// O jogo acha cada arquivo pelo `id` do som (ver src/audio/sfx.ts), entao o campo `arquivo` do sons.json
// continua apontando para o WAV de origem e a copia fica identica ao original.
import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const origem = process.argv[2] ?? '../audio/escolhidos';
const saida = process.argv[3] ?? 'src/assets/audio';

const { sons } = JSON.parse(readFileSync(join(origem, 'sons.json'), 'utf8'));
mkdirSync(saida, { recursive: true });

let wav = 0;
let aac = 0;
for (const som of sons) {
  const de = join(origem, som.arquivo);
  const para = join(saida, `${som.id}.m4a`);
  const canais = som.estereo ? ['-b:a', '96k', '-ac', '2'] : ['-b:a', '64k', '-ac', '1'];
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', de, '-c:a', 'aac', ...canais, '-movflags', '+faststart', para]);
  wav += statSync(de).size;
  aac += statSync(para).size;
  console.log(`${som.id}: ${statSync(de).size} -> ${statSync(para).size} bytes`);
}
copyFileSync(join(origem, 'sons.json'), join(saida, 'sons.json'));
console.log(`${sons.length} efeitos: ${wav} bytes em WAV, ${aac} bytes em AAC`);
