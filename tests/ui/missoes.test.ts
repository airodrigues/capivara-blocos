import { describe, expect, test } from 'vitest';
import {
  MISSION_GOALS, MISSION_KINDS, MISSION_REWARD, MISSION_TITLES, MISSIONS_PER_DAY,
  advanceMissions, dayKey, drawMissions, freshMissions, parseMissions, serializeMissions, type MissionDay, type MissionMove,
} from '../../src/ui/missoes';

/** Uma jogada sem nada de especial: 1 peca encaixada, nenhuma fileira. */
const move = (over: Partial<{ lineCount: number; combo: number; oranges: number; points: number }> = {}): MissionMove => {
  const lineCount = over.lineCount ?? 0;
  return {
    lines: { rows: Array.from({ length: lineCount }, (_, i) => i), cols: [] },
    combo: over.combo ?? 0,
    orangesGained: over.oranges ?? 0,
    scoreGained: over.points ?? 30,
  };
};

/** Um dia com as missoes pedidas, sem progresso (a lista nao precisa ser a do sorteio: a regra de progresso nao confere). */
const dayWith = (...kinds: (typeof MISSION_KINDS)[number][]): MissionDay => ({ day: '2026-11-23', missions: kinds.map((kind) => ({ kind, progress: 0, paid: false })) });

describe('missoes diarias', () => {
  test('sao 6 tipos, cada um com nome e meta; 3 por dia, 10 laranjinhas cada', () => {
    expect(MISSION_KINDS).toHaveLength(6);
    for (const kind of MISSION_KINDS) {
      expect(MISSION_TITLES[kind]).not.toBe('');
      expect(MISSION_GOALS[kind]).toBeGreaterThan(0);
    }
    expect(MISSION_GOALS).toEqual({ fileiras: 20, combo: 3, laranjas: 15, pecas: 50, pontos: 3000, dupla: 3 });
    expect(MISSIONS_PER_DAY).toBe(3);
    expect(MISSION_REWARD).toBe(10);
  });

  test('o dia e a data local do aparelho, nao a de Greenwich', () => {
    expect(dayKey(new Date(2026, 10, 23, 0, 0, 1))).toBe('2026-11-23');
    expect(dayKey(new Date(2026, 10, 23, 23, 59, 59))).toBe('2026-11-23');
    expect(dayKey(new Date(2026, 10, 24, 0, 0, 0))).toBe('2026-11-24');
    expect(dayKey(new Date(2027, 0, 5, 12))).toBe('2027-01-05');
  });

  test('o sorteio do dia e sempre o mesmo para a mesma data: 3 tipos que existem, sem repetir', () => {
    for (let d = 1; d <= 60; d++) {
      const day = dayKey(new Date(2026, 10, d));
      const kinds = drawMissions(day);
      expect(kinds).toEqual(drawMissions(day));
      expect(kinds).toHaveLength(MISSIONS_PER_DAY);
      expect(new Set(kinds).size).toBe(MISSIONS_PER_DAY);
      for (const kind of kinds) expect(MISSION_KINDS).toContain(kind);
    }
  });

  test('dias diferentes trazem missoes diferentes, e em 60 dias todo tipo aparece', () => {
    const days = Array.from({ length: 60 }, (_, d) => drawMissions(dayKey(new Date(2026, 10, 1 + d))));
    expect(new Set(days.map((k) => k.join(','))).size).toBeGreaterThan(10);
    for (const kind of MISSION_KINDS) expect(days.some((k) => k.includes(kind))).toBe(true);
    // dia seguido de dia: nao repete a mesma lista o tempo todo
    expect(days.filter((k, i) => i > 0 && k.join() === days[i - 1].join()).length).toBeLessThan(10);
  });

  test('o dia novo comeca sem progresso e sem nada pago', () => {
    const fresh = freshMissions('2026-11-23');
    expect(fresh.day).toBe('2026-11-23');
    expect(fresh.missions.map((m) => m.kind)).toEqual(drawMissions('2026-11-23'));
    for (const m of fresh.missions) expect(m).toMatchObject({ progress: 0, paid: false });
  });

  test('o que foi guardado hoje volta igual', () => {
    const day = '2026-11-23';
    const [a, b, c] = drawMissions(day);
    const saved: MissionDay = { day, missions: [{ kind: a, progress: 1, paid: false }, { kind: b, progress: MISSION_GOALS[b], paid: true }, { kind: c, progress: 0, paid: false }] };
    expect(parseMissions(serializeMissions(saved), day)).toEqual(saved);
  });

  test('nada guardado, texto estragado, outro dia ou outras missoes: comeca o dia do zero', () => {
    const day = '2026-11-23';
    const fresh = freshMissions(day);
    expect(parseMissions(null, day)).toEqual(fresh);
    expect(parseMissions('', day)).toEqual(fresh);
    expect(parseMissions('laranja', day)).toEqual(fresh);
    expect(parseMissions('[1,2,3]', day)).toEqual(fresh);
    expect(parseMissions('{"day":"2026-11-23"}', day)).toEqual(fresh);
    // ontem, com progresso: nao vale hoje
    const yesterday = { ...freshMissions('2026-11-22'), missions: freshMissions('2026-11-22').missions.map((m) => ({ ...m, progress: 1 })) };
    expect(parseMissions(serializeMissions(yesterday), day)).toEqual(fresh);
    // as missoes de hoje sao as do sorteio: outra lista nao vale
    const other = MISSION_KINDS.filter((k) => !drawMissions(day).includes(k)).slice(0, 3);
    expect(parseMissions(JSON.stringify({ day, missions: other.map((kind) => ({ kind, progress: 1, paid: false })) }), day)).toEqual(fresh);
  });

  test('progresso estragado e consertado: inteiro de zero ate a meta; missao paga fica cumprida', () => {
    const day = '2026-11-23';
    const [a, b, c] = drawMissions(day);
    const text = JSON.stringify({ day, missions: [{ kind: a, progress: -4, paid: 'sim' }, { kind: b, progress: 99999, paid: false }, { kind: c, progress: 'x', paid: true }] });
    expect(parseMissions(text, day).missions).toEqual([
      { kind: a, progress: 0, paid: false },
      { kind: b, progress: MISSION_GOALS[b], paid: false },
      { kind: c, progress: MISSION_GOALS[c], paid: true },
    ]);
    const fraction = JSON.stringify({ day, missions: [a, b, c].map((kind) => ({ kind, progress: 1.7, paid: false })) });
    for (const m of parseMissions(fraction, day).missions) expect(m.progress).toBe(1);
  });

  test('cada jogada soma no tipo certo', () => {
    const state = dayWith('fileiras', 'laranjas', 'pecas');
    const { state: after } = advanceMissions(state, move({ lineCount: 2, oranges: 3, combo: 1, points: 450 }));
    expect(after.missions.map((m) => m.progress)).toEqual([2, 3, 1]);
    const other = advanceMissions(dayWith('pontos', 'dupla', 'combo'), move({ lineCount: 2, combo: 2, points: 450 })).state;
    expect(other.missions.map((m) => m.progress)).toEqual([450, 1, 2]);
  });

  test('o combo vale o maior da jogada; nao soma de uma jogada para a outra', () => {
    let state = dayWith('combo');
    state = advanceMissions(state, move({ lineCount: 1, combo: 2 })).state;
    expect(state.missions[0].progress).toBe(2);
    state = advanceMissions(state, move({ combo: 0 })).state;
    expect(state.missions[0].progress).toBe(2);
    state = advanceMissions(state, move({ lineCount: 1, combo: 1 })).state;
    expect(state.missions[0].progress).toBe(2);
  });

  test('o combo so conta na jogada que limpa: a seca que carrega o combo de antes nao cumpre', () => {
    // o combo continua 3 depois de uma jogada sem limpeza (ele so zera depois de 3 secas), mas a tela nao mostra "Combo"
    const step = advanceMissions(dayWith('combo'), move({ lineCount: 0, combo: 3 }));
    expect(step.state.missions[0].progress).toBe(0);
    expect(step.completed).toEqual([]);
  });

  test('"2 fileiras de uma vez" so conta jogada que limpa 2 ou mais', () => {
    let state = dayWith('dupla');
    for (const lineCount of [0, 1, 2, 3, 1]) state = advanceMissions(state, move({ lineCount })).state;
    expect(state.missions[0].progress).toBe(2);
  });

  test('a missao cumprida e devolvida uma vez so, e o progresso para na meta', () => {
    let state: MissionDay = { day: '2026-11-23', missions: [{ kind: 'pecas', progress: 49, paid: false }, { kind: 'fileiras', progress: 18, paid: false }, { kind: 'combo', progress: 0, paid: false }] };
    let step = advanceMissions(state, move({ lineCount: 3, combo: 1 }));
    expect(step.completed).toEqual(['pecas', 'fileiras']);
    expect(step.state.missions.map((m) => [m.progress, m.paid])).toEqual([[50, true], [20, true], [1, false]]);
    state = step.state;
    step = advanceMissions(state, move({ lineCount: 2, combo: 3 }));
    expect(step.completed).toEqual(['combo']);
    expect(step.state.missions.map((m) => m.progress)).toEqual([50, 20, 3]);
    step = advanceMissions(step.state, move({ lineCount: 2, combo: 4 }));
    expect(step.completed).toEqual([]);
  });

  test('a regra nao mexe no estado que recebe', () => {
    const state = dayWith('pecas', 'fileiras', 'pontos');
    const copy = JSON.parse(JSON.stringify(state));
    advanceMissions(state, move({ lineCount: 1, points: 200 }));
    expect(state).toEqual(copy);
  });

  test('pontos e laranjas estragados nao andam para tras', () => {
    const { state } = advanceMissions(dayWith('pontos', 'laranjas', 'fileiras'), { lines: { rows: [], cols: [] }, combo: Number.NaN, orangesGained: -2, scoreGained: Number.NaN });
    expect(state.missions.map((m) => m.progress)).toEqual([0, 0, 0]);
  });
});
