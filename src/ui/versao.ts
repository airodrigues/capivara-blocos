/**
 * O jogo publicado instalado no Android (PWA) e a versao nova depois de um deploy.
 *
 * O jogo e o servidor vao sempre juntos (o servidor refaz o Banho com o mesmo nucleo). Abrir o jogo do zero ja pega a
 * versao nova, porque nada fica guardado (ver servidor/publico/sw.js e _headers). Mas o jogo instalado nao tem botao de
 * recarregar e o Android o deixa aberto por dias: ao voltar para ele, o jogo pergunta a versao do servidor
 * (`/versao.json`, gravado pelo build) e, se mudou, recarrega. A partida esta guardada a cada jogada, e o envio do
 * Banho pendente tambem, entao recarregar nao perde nada.
 *
 * So o build publicado liga isto (src/main.ts); nos outros builds nao ha `versao.json` nem `sw.js`.
 */

/** Guarda, na sessao da aba, a versao para a qual ja recarregamos e quando (contra laco de recarga). */
const RELOADED_KEY = 'capivara-blocos.recarregou-para';
/** Intervalo minimo entre duas perguntas ao servidor, em milissegundos. */
const MIN_GAP_MS = 30_000;
/** Depois de recarregar para uma versao que nao chegou (um cache no caminho), so tenta de novo passado este tempo. */
export const REPEAT_AFTER_MS = 5 * 60_000;

/** Uma recarga ja feita nesta aba: para qual versao e quando. */
export interface Tentativa {
  versao: string;
  quando: number;
}

/** A tentativa guardada, ou null quando nao ha ou o guardado esta estragado. */
export function lerTentativa(guardado: string | null): Tentativa | null {
  if (guardado === null) return null;
  try {
    const dado = JSON.parse(guardado) as { versao?: unknown; quando?: unknown };
    if (typeof dado !== 'object' || dado === null) return null;
    const { versao, quando } = dado;
    return typeof versao === 'string' && typeof quando === 'number' && Number.isFinite(quando) ? { versao, quando } : null;
  } catch {
    return null;
  }
}

/** A versao do `versao.json`, ou null quando a resposta nao tem uma versao valida. */
export function lerVersao(dado: unknown): string | null {
  if (typeof dado !== 'object' || dado === null) return null;
  const versao = (dado as { versao?: unknown }).versao;
  return typeof versao === 'string' && versao.length > 0 && versao.length <= 64 ? versao : null;
}

/**
 * Se o jogo aberto (`minha`) deve recarregar para a versao do servidor (`doServidor`, null sem resposta).
 * `tentativa` e a ultima recarga desta aba: se foi para essa mesma versao e ela nao chegou (um cache no caminho), so
 * insiste depois de `REPEAT_AFTER_MS`, para nao ficar recarregando sem parar.
 */
export function precisaRecarregar(minha: string, doServidor: string | null, tentativa: Tentativa | null, agora: number): boolean {
  if (doServidor === null || doServidor === minha) return false;
  return tentativa === null || tentativa.versao !== doServidor || agora - tentativa.quando >= REPEAT_AFTER_MS;
}

function sessionGet(key: string): string | null {
  try {
    return window.sessionStorage.getItem(key);
  } catch {
    return null;
  }
}

function sessionSet(key: string, value: string): void {
  try {
    window.sessionStorage.setItem(key, value);
  } catch {
    // sem armazenamento da sessao, a guarda contra laco vale so ate a proxima recarga
  }
}

/** Registra o service worker (para o Chrome oferecer a instalacao) e confere a versao ao voltar para o jogo. */
export function ligarVersao(minha: string): void {
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('/sw.js').catch(() => undefined);
  }

  let last = -Infinity;
  const conferir = async (): Promise<void> => {
    const now = Date.now();
    if (now - last < MIN_GAP_MS) return;
    last = now;
    try {
      const resposta = await fetch('/versao.json', { cache: 'no-store' });
      if (!resposta.ok) return;
      const doServidor = lerVersao(await resposta.json());
      const agora = Date.now();
      if (!precisaRecarregar(minha, doServidor, lerTentativa(sessionGet(RELOADED_KEY)), agora)) return;
      sessionSet(RELOADED_KEY, JSON.stringify({ versao: doServidor, quando: agora }));
      window.location.reload();
    } catch {
      // sem rede: fica nesta versao e pergunta de novo na proxima volta
    }
  };

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') void conferir();
  });
}
