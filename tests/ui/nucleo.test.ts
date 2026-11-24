import { describe, expect, test } from 'vitest';
import { conferirNucleo, esperaAtualizar, lerNucleo, podeMandar } from '../../src/ui/nucleo';

/** Um `fetch` de mentira: guarda o pedido e responde o que o teste mandar. */
function fake(respond: () => Promise<Response>) {
  const calls: { url: string; init?: RequestInit }[] = [];
  const fetcher = (url: string, init?: RequestInit) => {
    calls.push({ url, init });
    return respond();
  };
  return { calls, fetcher };
}
const reply = (status: number, body: string) => () => Promise.resolve(new Response(body, { status }));

describe('o nucleo do app e o do site', () => {
  test('so nao manda quando o site tem outro nucleo', () => {
    expect(podeMandar('a', 'b')).toBe(false);
    expect(podeMandar('a', 'a')).toBe(true);
    expect(podeMandar('a', null)).toBe(true);
  });

  test('le o nucleo do versao.json; sem ele ou estranho, null', () => {
    expect(lerNucleo({ versao: 'x' })).toBeNull();
    expect(lerNucleo({ nucleo: 5 })).toBeNull();
    expect(lerNucleo({ nucleo: '' })).toBeNull();
    expect(lerNucleo(null)).toBeNull();
    expect(lerNucleo('abc')).toBeNull();
    expect(lerNucleo({ versao: 'x', nucleo: 'abc' })).toBe('abc');
  });

  test('pergunta <base>/versao.json sem cache', async () => {
    const { calls, fetcher } = fake(reply(200, JSON.stringify({ versao: 'v', nucleo: 'meu' })));
    expect(await conferirNucleo('https://exemplo.test/', 'meu', fetcher)).toBe(true);
    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe('https://exemplo.test/versao.json');
    expect(calls[0].init?.cache).toBe('no-store');
  });

  test('nucleo diferente no site: nao manda', async () => {
    const { fetcher } = fake(reply(200, JSON.stringify({ versao: 'v', nucleo: 'outro' })));
    expect(await conferirNucleo('https://exemplo.test', 'meu', fetcher)).toBe(false);
  });

  test('qualquer falha ao ler o versao.json deixa mandar como hoje', async () => {
    const casos: (() => Promise<Response>)[] = [
      () => Promise.reject(new TypeError('Failed to fetch')), // sem rede, ou CORS antes do deploy
      reply(404, JSON.stringify({ nucleo: 'outro' })),
      reply(500, 'erro'),
      reply(200, 'isto nao e json'),
      reply(200, JSON.stringify({ versao: 'v' })), // site publicado antes do campo nucleo
    ];
    for (const caso of casos) {
      const { fetcher } = fake(caso);
      expect(await conferirNucleo('https://exemplo.test', 'meu', fetcher)).toBe(true);
    }
  });
});

describe('a recusa da partida no app', () => {
  test('partida que nao confere vira "atualize o app" e o Banho fica pendente', () => {
    expect(esperaAtualizar({ kind: 'refused', error: 'partida' })).toBe(true);
  });

  test('as outras respostas seguem o caminho de sempre', () => {
    expect(esperaAtualizar({ kind: 'refused', error: 'dia' })).toBe(false);
    expect(esperaAtualizar({ kind: 'refused', error: 'formato' })).toBe(false);
    expect(esperaAtualizar({ kind: 'ok', band: 40, players: 9 })).toBe(false);
    expect(esperaAtualizar({ kind: 'offline' })).toBe(false);
  });
});
