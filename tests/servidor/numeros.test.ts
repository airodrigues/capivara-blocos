import { describe, expect, test } from 'vitest';
import { cincoNumeros, somaDias, type Linha } from '../../servidor/src/numeros';

const HOJE = '2026-12-10';
const j = (n: number) => `jogador-${String(n).padStart(10, '0')}`;
const ev = (jogador: string, nome: string, dia: string, dados: Record<string, unknown> = {}): Linha => ({ jogador, nome, dados: JSON.stringify(dados), dia });
/** So abriu o jogo em `dia`: primeira_abertura, abertura e partida_inicio, sem jogada (o robo do Google, por exemplo). */
const abriu = (jogador: string, dia: string): Linha[] => [ev(jogador, 'primeira_abertura', dia), ev(jogador, 'abertura', dia), ev(jogador, 'partida_inicio', dia)];
/** Um jogador que estreou em `dia` e jogou uma partida ate o fim no mesmo dia. */
const estreia = (jogador: string, dia: string): Linha[] => [...abriu(jogador, dia), ev(jogador, 'partida_fim', dia)];

describe('somaDias', () => {
  test('anda no calendario, virando mes e ano', () => {
    expect(somaDias('2026-11-30', 1)).toBe('2026-12-01');
    expect(somaDias('2026-12-31', 1)).toBe('2027-01-01');
    expect(somaDias('2026-12-10', -8)).toBe('2026-12-02');
  });
});

describe('os cinco numeros', () => {
  test('estreia e o dia da primeira_abertura; sem ela o jogador fica fora', () => {
    const n = cincoNumeros([...estreia(j(1), '2026-12-01'), ev(j(2), 'abertura', '2026-12-01'), ev(j(2), 'abertura', '2026-12-02')], HOJE);
    expect(n.apoio.jogadores).toBe(1);
    expect(n.diaSeguinte.grupo).toBe(1);
    expect(n.diaSeguinte.valor).toBe(0);
  });

  test('voltou no dia seguinte conta abertura em estreia+1; quem estreou ontem ainda nao entra no grupo', () => {
    const linhas = [
      ...estreia(j(1), '2026-12-01'),
      ev(j(1), 'abertura', '2026-12-02'),
      ...estreia(j(2), '2026-12-01'),
      ev(j(2), 'abertura', '2026-12-03'),
      ...estreia(j(3), '2026-12-08'),
      ev(j(3), 'abertura', '2026-12-09'),
      ...estreia(j(4), '2026-12-09'),
    ];
    const n = cincoNumeros(linhas, HOJE);
    // j(4) estreou ontem: o dia seguinte dele e hoje, que nao acabou
    expect(n.diaSeguinte.grupo).toBe(3);
    expect(n.diaSeguinte.valor).toBeCloseTo((2 / 3) * 100);
  });

  test('7o dia e o dia exato estreia+7; grupo so com estreia ate hoje-8', () => {
    const linhas = [
      ...estreia(j(1), '2026-12-01'),
      ev(j(1), 'abertura', '2026-12-08'),
      ...estreia(j(2), '2026-12-01'),
      ev(j(2), 'abertura', '2026-12-07'),
      ev(j(2), 'abertura', '2026-12-09'),
      ...estreia(j(3), '2026-12-02'),
      ...estreia(j(4), '2026-12-03'),
      ev(j(4), 'abertura', '2026-12-10'),
    ];
    const n = cincoNumeros(linhas, HOJE);
    // j(4) estreou em 03/12: o 7o dia dele e hoje, ainda fora do grupo
    expect(n.seteDias.grupo).toBe(3);
    expect(n.seteDias.valor).toBeCloseTo((1 / 3) * 100);
  });

  test('quem joga sem parar passando da meia-noite nao voltou', () => {
    const linhas = [...estreia(j(1), '2026-12-01'), ev(j(1), 'sessao', '2026-12-02', { segundos: 1800 }), ev(j(1), 'partida_fim', '2026-12-02')];
    const n = cincoNumeros(linhas, HOJE);
    expect(n.diaSeguinte.valor).toBe(0);
    expect(n.banhoVoltou.grupo).toBe(0);
  });

  test('sessao media e mediana em minutos', () => {
    const linhas = [
      ...estreia(j(1), '2026-12-01'),
      ev(j(1), 'sessao', '2026-12-01', { segundos: 60 }),
      ev(j(1), 'sessao', '2026-12-01', { segundos: 120 }),
      ev(j(1), 'sessao', '2026-12-02', { segundos: 900 }),
      ev(j(9), 'sessao', '2026-12-02', { segundos: 9000 }),
    ];
    const n = cincoNumeros(linhas, HOJE);
    expect(n.sessaoMin.grupo).toBe(3);
    expect(n.sessaoMin.valor).toBeCloseTo(6);
    expect(n.sessaoMin.veredito).toBe('seguir');
    expect(n.apoio.sessaoMedianaMin).toBeCloseTo(2);
  });

  test('revisao: retratos da mesma sessao (mesmo inicio) contam uma vez, o maior', () => {
    const linhas = [
      ...estreia(j(1), '2026-12-01'),
      ev(j(1), 'sessao', '2026-12-01', { segundos: 30, inicio: 100 }),
      ev(j(1), 'sessao', '2026-12-01', { segundos: 90, inicio: 100 }),
      ev(j(1), 'sessao', '2026-12-01', { segundos: 90, inicio: 100 }),
      ev(j(1), 'sessao', '2026-12-01', { segundos: 270, inicio: 500 }),
    ];
    const n = cincoNumeros(linhas, HOJE);
    expect(n.sessaoMin.grupo).toBe(2);
    expect(n.sessaoMin.valor).toBeCloseTo(3);
  });

  test('limpeza: 30.0 conta, 30.1 nao, sem primeira_limpeza conta como nao', () => {
    const linhas = [
      ...estreia(j(1), '2026-12-01'),
      ev(j(1), 'primeira_limpeza', '2026-12-01', { segundos: 30 }),
      ...estreia(j(2), '2026-12-01'),
      ev(j(2), 'primeira_limpeza', '2026-12-01', { segundos: 30.1 }),
      ...estreia(j(3), '2026-12-01'),
      ...estreia(j(4), '2026-12-01'),
      ev(j(4), 'primeira_limpeza', '2026-12-01', { segundos: 4.2 }),
    ];
    const n = cincoNumeros(linhas, HOJE);
    expect(n.limpeza30.grupo).toBe(4);
    expect(n.limpeza30.valor).toBe(50);
    expect(n.limpeza30.veredito).toBe('repensar');
  });

  test('banho entre quem voltou: conta banho_inicio em qualquer dia; apoio conta banho_fim', () => {
    const linhas = [
      ...estreia(j(1), '2026-12-01'),
      ev(j(1), 'banho_inicio', '2026-12-01'),
      ev(j(1), 'banho_fim', '2026-12-01'),
      ev(j(1), 'abertura', '2026-12-05'),
      ...estreia(j(2), '2026-12-01'),
      ev(j(2), 'abertura', '2026-12-02'),
      ev(j(2), 'banho_inicio', '2026-12-02'),
      ...estreia(j(3), '2026-12-01'),
      ev(j(3), 'abertura', '2026-12-03'),
      ...estreia(j(4), '2026-12-01'),
      ev(j(4), 'banho_inicio', '2026-12-01'),
    ];
    const n = cincoNumeros(linhas, HOJE);
    // j(4) nao voltou: fica fora do grupo
    expect(n.banhoVoltou.grupo).toBe(3);
    expect(n.banhoVoltou.valor).toBeCloseTo((2 / 3) * 100);
    expect(n.banhoVoltou.veredito).toBe('seguir');
    expect(n.apoio.banhoConcluidoVoltou).toBeCloseTo((1 / 3) * 100);
  });

  test('robo-teste- e os codigos de ignorar ficam fora', () => {
    const linhas = [...estreia(j(1), '2026-12-01'), ...estreia('robo-teste-abcdef123456', '2026-12-01'), ...estreia(j(2), '2026-12-01')];
    const n = cincoNumeros(linhas, HOJE, new Set([j(2)]));
    expect(n.apoio.jogadores).toBe(1);
  });

  test('veredito nos cortes do plano; grupo vazio e sem dados', () => {
    const turma = (voltaram: number, total: number) => {
      const linhas: Linha[] = [];
      for (let i = 0; i < total; i++) {
        linhas.push(...estreia(j(i), '2026-12-01'));
        if (i < voltaram) linhas.push(ev(j(i), 'abertura', '2026-12-02'));
      }
      return cincoNumeros(linhas, HOJE).diaSeguinte;
    };
    expect(turma(35, 100).veredito).toBe('seguir');
    expect(turma(349, 1000).veredito).toBe('ajustar');
    expect(turma(25, 100).veredito).toBe('ajustar');
    expect(turma(249, 1000).veredito).toBe('repensar');
    const vazio = cincoNumeros([], HOJE);
    for (const k of ['diaSeguinte', 'seteDias', 'sessaoMin', 'limpeza30', 'banhoVoltou'] as const) {
      expect(vazio[k]).toEqual({ valor: null, grupo: 0, veredito: 'sem dados' });
    }
    expect(vazio.apoio.sessaoMedianaMin).toBeNull();
  });

  test('compartilhar conta por resultado; dados quebrados contam como vazio', () => {
    const linhas = [
      ...estreia(j(1), '2026-12-01'),
      ev(j(1), 'compartilhar', '2026-12-01', { resultado: 'compartilhou' }),
      ev(j(1), 'compartilhar', '2026-12-01', { resultado: 'compartilhou' }),
      ev(j(1), 'compartilhar', '2026-12-01', { resultado: 'salvou' }),
      { jogador: j(1), nome: 'compartilhar', dados: '{quebrado', dia: '2026-12-01' },
    ];
    expect(cincoNumeros(linhas, HOJE).apoio.compartilhar).toEqual({ compartilhou: 2, salvou: 1, '?': 1 });
  });

  test('quem so abriu o jogo, sem jogada, fica fora de todos os numeros e e contado a parte', () => {
    const linhas = [
      ...estreia(j(1), '2026-12-01'),
      ev(j(1), 'abertura', '2026-12-02'),
      ...abriu(j(2), '2026-12-01'),
      // o robo volta no dia seguinte e no 7o dia, com uma sessao curta: nada disso conta
      ev(j(2), 'abertura', '2026-12-02'),
      ev(j(2), 'abertura', '2026-12-08'),
      ev(j(2), 'sessao', '2026-12-01', { segundos: 2, inicio: 1 }),
      ev(j(2), 'banho_fim', '2026-12-02'),
    ];
    const n = cincoNumeros(linhas, HOJE);
    expect(n.apoio.jogadores).toBe(1);
    expect(n.apoio.semJogada).toBe(1);
    expect(n.diaSeguinte.grupo).toBe(1);
    expect(n.diaSeguinte.valor).toBe(100);
    expect(n.seteDias.grupo).toBe(1);
    expect(n.limpeza30.grupo).toBe(1);
    expect(n.banhoVoltou.grupo).toBe(1);
    expect(n.sessaoMin.grupo).toBe(0);
  });

  test('jogada e primeira_limpeza, partida_fim, banho_inicio ou uma sessao de mais de 60 s', () => {
    const linhas = [
      ...abriu(j(1), '2026-12-01'),
      ev(j(1), 'primeira_limpeza', '2026-12-01', { segundos: 12 }),
      ...abriu(j(2), '2026-12-01'),
      ev(j(2), 'partida_fim', '2026-12-03'),
      ...abriu(j(3), '2026-12-01'),
      ev(j(3), 'banho_inicio', '2026-12-01'),
      ...abriu(j(4), '2026-12-01'),
      ev(j(4), 'sessao', '2026-12-01', { segundos: 61, inicio: 1 }),
      // sem toque o relogio do jogo para em 60 s: 60 s ainda nao prova jogada
      ...abriu(j(5), '2026-12-01'),
      ev(j(5), 'sessao', '2026-12-01', { segundos: 60, inicio: 1 }),
      ...abriu(j(6), '2026-12-01'),
      ev(j(6), 'sessao', '2026-12-01', { segundos: 2, inicio: 1 }),
    ];
    const n = cincoNumeros(linhas, HOJE);
    expect(n.apoio.jogadores).toBe(4);
    expect(n.apoio.semJogada).toBe(2);
    expect(n.sessaoMin.grupo).toBe(1);
    expect(n.sessaoMin.valor).toBeCloseTo(61 / 60);
  });

  test('robo-teste- e ignorados nao entram em semJogada', () => {
    const linhas = [...abriu('robo-teste-abcdef123456', '2026-12-01'), ...abriu(j(1), '2026-12-01'), ...abriu(j(2), '2026-12-01')];
    expect(cincoNumeros(linhas, HOJE, new Set([j(1)])).apoio.semJogada).toBe(1);
  });
});
