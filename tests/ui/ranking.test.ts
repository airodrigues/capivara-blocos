import { describe, expect, test } from 'vitest';
import { Game } from '../../src/core/game';
import { guloso } from '../../src/robo/robos';
import { jogarPartida } from '../../src/robo/rodada';
import {
  MAX_FILA,
  MAX_JOGADAS_RANKING,
  TEXTOS_RANKING,
  enfileirar,
  festejar,
  lerFila,
  lerRegistro,
  lerResposta,
  lerTop,
  linhasDoRanking,
  mensagemDaRecusa,
  naFila,
  proximoEnvio,
  textoPosicao,
  textoZera,
  valeParaRanking,
  type EnvioRanking,
  type RespostaRanking,
  type RespostaTop,
} from '../../src/ui/ranking';

const DIA = 86400_000;
const AGORA = Date.UTC(2026, 10, 24, 15);
const NUCLEO = 'abc123abc123';

const acabada = jogarPartida(7919, guloso).game;
const envio = (over: Partial<EnvioRanking> = {}): EnvioRanking => ({
  seed: 1, moves: [{ tray: 0, col: 0, row: 0 }], pontos: 100, nucleo: NUCLEO, fim: AGORA - DIA, tentativas: 0, ...over,
});
const resposta = (posicao: number, novoMelhor: boolean): RespostaRanking => ({
  apelido: 'Manga Lunar', pontos: 900, semana: { periodo: 'S2026-48', posicao, novoMelhor }, ano: { periodo: 'A2026', posicao: 3 },
});

describe('o registro da partida', () => {
  test('le o registro guardado; texto estragado da null', () => {
    expect(lerRegistro(JSON.stringify({ seed: 5, nucleo: NUCLEO, vale: true }))).toEqual({ seed: 5, nucleo: NUCLEO, vale: true });
    for (const t of [null, '', 'x', '[]', JSON.stringify({ seed: '5', nucleo: NUCLEO, vale: true }), JSON.stringify({ seed: 5, vale: true })]) {
      expect(lerRegistro(t)).toBeNull();
    }
  });
});

describe('valeParaRanking', () => {
  const registro = { seed: acabada.seed, nucleo: NUCLEO, vale: true };
  test('falso sem registro: a estreia, o "Como jogar" e a partida salva antes desta versao', () => {
    expect(acabada.over).toBe(true);
    expect(valeParaRanking(null, acabada)).toBe(false);
  });
  test('falso com registro de outra semente', () => {
    expect(valeParaRanking({ ...registro, seed: acabada.seed + 1 }, acabada)).toBe(false);
  });
  test('falso com ajuda usada (vale: false)', () => {
    expect(valeParaRanking({ ...registro, vale: false }, acabada)).toBe(false);
  });
  test('falso no Banho, em partida nao acabada e com 0 pontos', () => {
    const banho = new Game(acabada.seed, 'banho');
    banho.over = true;
    banho.score = 100;
    expect(valeParaRanking(registro, banho)).toBe(false);
    expect(valeParaRanking(registro, new Game(acabada.seed))).toBe(false);
    const zerada = new Game(acabada.seed);
    zerada.over = true;
    expect(valeParaRanking(registro, zerada)).toBe(false);
  });
  test('verdadeiro: Classico acabado, com pontos, sem ajuda, da mesma semente', () => {
    expect(valeParaRanking(registro, acabada)).toBe(true);
  });
});

describe('a fila', () => {
  test('lerFila: texto estragado da [], e entradas estragadas saem', () => {
    expect(lerFila(null)).toEqual([]);
    expect(lerFila('{')).toEqual([]);
    expect(lerFila('{}')).toEqual([]);
    expect(lerFila(JSON.stringify([envio(), { seed: 2 }, null]))).toEqual([envio()]);
  });

  test('enfileirar: a semente repetida nao duplica', () => {
    const fila = enfileirar([], envio());
    expect(enfileirar(fila, envio({ pontos: 999 }))).toEqual(fila);
  });

  test('enfileirar com a fila cheia: sai a de menos pontos', () => {
    let fila: EnvioRanking[] = [];
    for (let i = 0; i < MAX_FILA; i++) fila = enfileirar(fila, envio({ seed: i, pontos: 100 + i }));
    fila = enfileirar(fila, envio({ seed: 99, pontos: 50_000 }));
    expect(fila).toHaveLength(MAX_FILA);
    expect(fila.some((e) => e.seed === 0)).toBe(false);
    expect(fila.some((e) => e.seed === 99)).toBe(true);
    // a nova com menos pontos que todas e a que sai
    expect(enfileirar(fila, envio({ seed: 100, pontos: 1 }))).toEqual(fila);
  });
});

describe('proximoEnvio', () => {
  test('a de 8 dias sai como vencida; a de outra impressao, como versao; a acima do teto, como longa', () => {
    const vencida = envio({ seed: 1, fim: AGORA - 8 * DIA, tentativas: 2 });
    const versao = envio({ seed: 2, nucleo: 'outro' });
    const longa = envio({ seed: 3, moves: Array.from({ length: MAX_JOGADAS_RANKING + 1 }, () => ({ tray: 0, col: 0, row: 0 })) });
    const boa = envio({ seed: 4 });
    const r = proximoEnvio([vencida, versao, longa, boa], AGORA, NUCLEO);
    expect(r.descartes).toEqual([
      { envio: vencida, motivo: 'vencida' },
      { envio: versao, motivo: 'versao' },
      { envio: longa, motivo: 'longa' },
    ]);
    expect(r.envio).toEqual(boa);
    expect(r.fila).toEqual([boa]);
  });

  test('a mais antiga das validas e a enviada, e todas ficam na fila', () => {
    const nova = envio({ seed: 1, fim: AGORA - 1000 });
    const antiga = envio({ seed: 2, fim: AGORA - 3 * DIA });
    const r = proximoEnvio([nova, antiga], AGORA, NUCLEO);
    expect(r.envio).toEqual(antiga);
    expect(r.fila).toEqual([nova, antiga]);
    expect(r.descartes).toEqual([]);
  });

  test('a que ja falhou sem rede vai para o fim: uma partida que o servidor nunca responde nao trava as outras', () => {
    const presa = envio({ seed: 1, fim: AGORA - 3 * DIA, tentativas: 2 });
    const nova = envio({ seed: 2, fim: AGORA - 1000 });
    expect(proximoEnvio([presa, nova], AGORA, NUCLEO).envio).toEqual(nova);
    // com o mesmo numero de tentativas, volta a valer a mais antiga
    expect(proximoEnvio([presa, { ...nova, tentativas: 2 }], AGORA, NUCLEO).envio).toEqual(presa);
  });

  test('naFila: a partida ainda espera envio', () => {
    expect(naFila([envio({ seed: 5 })], 5)).toBe(true);
    expect(naFila([envio({ seed: 5 })], 6)).toBe(false);
  });

  test('fila vazia da envio null', () => {
    expect(proximoEnvio([], AGORA, NUCLEO)).toEqual({ envio: null, fila: [], descartes: [] });
  });
});

describe('as respostas do servidor', () => {
  test('lerResposta: a de 200 vale; estragada da null', () => {
    expect(lerResposta(resposta(1, true))).toEqual(resposta(1, true));
    expect(lerResposta({ ...resposta(1, true), semana: { periodo: 'S2026-48', posicao: '1', novoMelhor: true } })).toBeNull();
    expect(lerResposta(null)).toBeNull();
    expect(lerResposta({ apelido: 'x' })).toBeNull();
  });

  test('lerTop: o formato do GET; estragado da null', () => {
    const top: RespostaTop = {
      periodo: 'S2026-48', zeraEm: 3600, apelido: 'Manga Lunar',
      top: [{ posicao: 1, apelido: 'Manga Lunar', pontos: 900, voce: true }], voce: { apelido: 'Manga Lunar', posicao: 1, pontos: 900 },
    };
    expect(lerTop(top)).toEqual(top);
    expect(lerTop({ ...top, voce: null, apelido: null })).toEqual({ ...top, voce: null, apelido: null });
    expect(lerTop({ ...top, top: [{ posicao: 1 }] })).toBeNull();
    expect(lerTop('x')).toBeNull();
  });

  test('mensagemDaRecusa', () => {
    expect(mensagemDaRecusa('partida')).toBe(TEXTOS_RANKING.versao);
    expect(mensagemDaRecusa('versao')).toBe('Partida de uma versão antiga do jogo: ficou fora do ranking');
    expect(mensagemDaRecusa('formato')).toBe(TEXTOS_RANKING.versao);
    expect(mensagemDaRecusa('jogador')).toBe(TEXTOS_RANKING.versao);
    expect(mensagemDaRecusa('longa')).toBe('Partida longa demais para o ranking por enquanto');
    expect(mensagemDaRecusa('tamanho')).toBe(TEXTOS_RANKING.longa);
    expect(mensagemDaRecusa('repetida')).toBe('Esta partida já estava no ranking');
  });
});

describe('festejar: so com 1o + novo melhor + o painel de fim da mesma partida aberto', () => {
  const e = envio({ seed: 42 });
  test('falso com o painel fechado ou de outra semente (resposta que chega tarde, ou da fila)', () => {
    expect(festejar(resposta(1, true), e, null)).toBe(false);
    expect(festejar(resposta(1, true), e, { seed: 43, revivida: false })).toBe(false);
  });
  test('falso sem novo melhor, e na posicao 2', () => {
    expect(festejar(resposta(1, false), e, { seed: 42, revivida: false })).toBe(false);
    expect(festejar(resposta(2, true), e, { seed: 42, revivida: false })).toBe(false);
  });
  test('falso no painel da continuacao revivida da mesma partida (resposta atrasada do envio original)', () => {
    expect(festejar(resposta(1, true), e, { seed: 42, revivida: true })).toBe(false);
  });
  test('verdadeiro so no caso certo', () => {
    expect(festejar(resposta(1, true), e, { seed: 42, revivida: false })).toBe(true);
  });
});

describe('os textos', () => {
  test('textoZera', () => {
    expect(textoZera(3599)).toBe('zera em menos de 1 hora');
    expect(textoZera(3600)).toBe('zera em 1 hora');
    expect(textoZera(3601)).toBe('zera em 2 horas');
    expect(textoZera(86399)).toBe('zera em 24 horas');
    expect(textoZera(86400)).toBe('zera em 1 dia');
    expect(textoZera(172800)).toBe('zera em 2 dias');
    expect(textoZera(6 * 86400 + 80000)).toBe('zera em 6 dias');
  });

  test('textoPosicao', () => {
    expect(textoPosicao(1)).toBe('1º na semana');
    expect(textoPosicao(8)).toBe('8º na semana');
  });

  test('linhasDoRanking: o jogador dentro do top 10 vem destacado na lista', () => {
    const top: RespostaTop = {
      periodo: 'S2026-48', zeraEm: 3600, apelido: 'Ipê Veloz',
      top: [
        { posicao: 1, apelido: 'Manga Lunar', pontos: 12480, voce: false },
        { posicao: 2, apelido: 'Ipê Veloz', pontos: 9310, voce: true },
      ],
      voce: { apelido: 'Ipê Veloz', posicao: 2, pontos: 9310 },
    };
    expect(linhasDoRanking(top)).toEqual([
      { posicao: 1, apelido: 'Manga Lunar', pontos: '12.480', voce: false, extra: false },
      { posicao: 2, apelido: 'Ipê Veloz', pontos: '9.310', voce: true, extra: false },
    ]);
  });

  test('linhasDoRanking: fora do top 10, uma linha a mais', () => {
    const top: RespostaTop = {
      periodo: 'S2026-48', zeraEm: 3600, apelido: 'Jambo Solar',
      top: [{ posicao: 1, apelido: 'Manga Lunar', pontos: 12480, voce: false }],
      voce: { apelido: 'Jambo Solar', posicao: 37, pontos: 1900 },
    };
    expect(linhasDoRanking(top).at(-1)).toEqual({ posicao: 37, apelido: 'Jambo Solar', pontos: '1.900', voce: true, extra: true });
    expect(linhasDoRanking({ ...top, voce: null })).toHaveLength(1);
  });
});
