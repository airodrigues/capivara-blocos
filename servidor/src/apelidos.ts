/**
 * Os apelidos do ranking: o servidor sorteia um "nome + adjetivo" no primeiro envio do jogador e o grava. O jogador
 * nao escolhe nem edita: nada de dado pessoal, nada para moderar.
 * - Os adjetivos sao invariaveis em genero ("Manga Lunar", "Ipe Veloz"), para nunca dar "Manga Dourado".
 * - As palavras sao neutras: frutas, plantas, bichos, astros, alguns paises e coisas da natureza, sem marca
 *   registrada, girias ou duplo sentido (fora "Banana", "Abacaxi", "Mico", "Zebra", "Peru", "Siri", "Preguica"...).
 * - O dono reve as listas antes de publicar (ferramentas/apelidos-para-revisao.md).
 */
export const NOMES: readonly string[] = [
  // frutas
  'Manga', 'Caju', 'Jambo', 'Goiaba', 'Acerola', 'Pitanga', 'Jabuticaba', 'Graviola', 'Cajá', 'Umbu', 'Cupuaçu', 'Açaí',
  'Maracujá', 'Amora', 'Romã', 'Figo', 'Carambola', 'Lichia', 'Mirtilo', 'Cereja', 'Kiwi', 'Pêssego', 'Tangerina',
  // plantas
  'Ipê', 'Jatobá', 'Bromélia', 'Orquídea', 'Girassol', 'Bambu', 'Babaçu', 'Buriti', 'Aroeira', 'Jacarandá', 'Hibisco',
  'Lavanda', 'Alecrim', 'Hortelã', 'Cedro', 'Palmeira',
  // bichos
  'Capivara', 'Tucano', 'Arara', 'Quati', 'Tatu', 'Sabiá', 'Lontra', 'Ariranha', 'Tamanduá', 'Jabuti', 'Boto', 'Coruja',
  'Gavião', 'Garça', 'Pinguim', 'Panda', 'Coala', 'Golfinho', 'Raposa', 'Esquilo', 'Ouriço', 'Flamingo', 'Pavão',
  // astros
  'Saturno', 'Júpiter', 'Netuno', 'Urano', 'Marte', 'Vênus', 'Mercúrio', 'Plutão', 'Cometa', 'Órion', 'Aurora', 'Nebulosa',
  // paises
  'Chile', 'Japão', 'Canadá', 'Noruega', 'Islândia', 'Uruguai',
  // natureza
  'Brisa', 'Orvalho', 'Trovão', 'Cascata', 'Duna', 'Oceano',
];

export const ADJETIVOS: readonly string[] = [
  'Lunar', 'Solar', 'Veloz', 'Feliz', 'Gentil', 'Azul', 'Verde', 'Tropical', 'Estelar', 'Ágil', 'Audaz', 'Brilhante',
  'Constante', 'Contente', 'Cordial', 'Cortês', 'Doce', 'Elegante', 'Firme', 'Forte', 'Fiel', 'Genial', 'Hábil',
  'Incrível', 'Leal', 'Livre', 'Notável', 'Paciente', 'Polar', 'Radiante', 'Serelepe', 'Sutil', 'Tenaz', 'Valente',
  'Vibrante', 'Vivaz', 'Zen', 'Austral', 'Boreal', 'Celeste', 'Jovial', 'Sorridente', 'Saltitante',
];

/** Quantas vezes o servidor sorteia antes de desistir (503); as 20 primeiras sem numero, as outras com. */
export const MAX_TENTATIVAS_APELIDO = 200;
const TENTATIVAS_SEM_NUMERO = 20;

/** Um apelido: nas tentativas 0 a 19, "Nome Adjetivo"; da 20 em diante, "Nome Adjetivo 2", "... 3", ... */
export function sortearApelido(rand: () => number, tentativa: number): string {
  const nome = NOMES[Math.min(NOMES.length - 1, Math.floor(rand() * NOMES.length))];
  const adjetivo = ADJETIVOS[Math.min(ADJETIVOS.length - 1, Math.floor(rand() * ADJETIVOS.length))];
  return tentativa < TENTATIVAS_SEM_NUMERO ? `${nome} ${adjetivo}` : `${nome} ${adjetivo} ${tentativa - 18}`;
}
