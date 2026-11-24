/**
 * O app Android leva o jogo embutido, e o servidor refaz o Banho com o seu proprio nucleo. Se as regras que decidem
 * os pontos mudaram num deploy, quem ainda nao atualizou o app teria o Banho recusado e perdido em silencio. Por isso,
 * antes de mandar, o app compara a sua impressao do nucleo (`import.meta.env.VITE_NUCLEO`, ver ferramentas/nucleo.ts)
 * com a do `versao.json` do site. So um nucleo diferente segura o envio; qualquer falha nessa pergunta deixa mandar
 * como antes, para o app nunca ficar sem placar por causa dela. Sem DOM: o `fetch` entra por parametro.
 */
import { join, withTimeout, type Fetch, type PlacarOutcome } from './placar';

/** O nucleo do `versao.json`, ou null quando a resposta nao tem um. */
export function lerNucleo(dado: unknown): string | null {
  if (typeof dado !== 'object' || dado === null) return null;
  const nucleo = (dado as { nucleo?: unknown }).nucleo;
  return typeof nucleo === 'string' && nucleo.length > 0 && nucleo.length <= 64 ? nucleo : null;
}

/** Se o app (`meu`) pode mandar o Banho: so nao quando o site responde outro nucleo (`doServidor`, null sem resposta). */
export function podeMandar(meu: string, doServidor: string | null): boolean {
  return doServidor === null || doServidor === meu;
}

/** Pergunta o `versao.json` do servidor e diz se o app pode mandar o Banho (ver `podeMandar`). */
export async function conferirNucleo(base: string, meu: string, fetcher: Fetch): Promise<boolean> {
  let doServidor: string | null = null;
  try {
    const response = await withTimeout(fetcher, join(base, '/versao.json'), { method: 'GET', cache: 'no-store' });
    if (response.status === 200) doServidor = lerNucleo(await response.json());
  } catch {
    // sem rede, CORS, demora ou resposta estranha: manda como antes
  }
  return podeMandar(meu, doServidor);
}

/**
 * No app, uma partida que o servidor nao confere quase sempre e nucleo diferente que a pergunta ao `versao.json` nao
 * pegou (sem resposta naquela hora, por exemplo). Entao o Banho nao e descartado: fica pendente e o app pede para
 * ser atualizado. As outras recusas (dia que passou, envio estragado) seguem o caminho de sempre.
 */
export function esperaAtualizar(outcome: PlacarOutcome): boolean {
  return outcome.kind === 'refused' && outcome.error === 'partida';
}
