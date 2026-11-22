/** Uma forma de peca: lista de celulas [coluna, linha] a partir do canto superior esquerdo. */
export interface Shape {
  id: string;
  cells: [number, number][];
  size: number;
  width: number;
  height: number;
}

function shape(id: string, cells: [number, number][]): Shape {
  return {
    id,
    cells,
    size: cells.length,
    width: Math.max(...cells.map(([dx]) => dx)) + 1,
    height: Math.max(...cells.map(([, dy]) => dy)) + 1,
  };
}

function line(n: number, horizontal: boolean): [number, number][] {
  return Array.from({ length: n }, (_, i) => (horizontal ? [i, 0] : [0, i]) as [number, number]);
}

function block(n: number): [number, number][] {
  const cells: [number, number][] = [];
  for (let dy = 0; dy < n; dy++) for (let dx = 0; dx < n; dx++) cells.push([dx, dy]);
  return cells;
}

export const SHAPES: Shape[] = [
  shape('um', [[0, 0]]),
  ...[2, 3, 4, 5].flatMap((n) => [shape(`linha${n}-h`, line(n, true)), shape(`linha${n}-v`, line(n, false))]),
  shape('quadrado2', block(2)),
  shape('quadrado3', block(3)),
  // L pequeno: 3 celulas num 2x2, falta um canto
  shape('l-pequeno-0', [[0, 0], [0, 1], [1, 1]]),
  shape('l-pequeno-1', [[0, 0], [1, 0], [0, 1]]),
  shape('l-pequeno-2', [[0, 0], [1, 0], [1, 1]]),
  shape('l-pequeno-3', [[1, 0], [0, 1], [1, 1]]),
  // L grande: 5 celulas no canto de um 3x3
  shape('l-grande-0', [[0, 0], [0, 1], [0, 2], [1, 2], [2, 2]]),
  shape('l-grande-1', [[0, 0], [1, 0], [2, 0], [0, 1], [0, 2]]),
  shape('l-grande-2', [[0, 0], [1, 0], [2, 0], [2, 1], [2, 2]]),
  shape('l-grande-3', [[2, 0], [2, 1], [0, 2], [1, 2], [2, 2]]),
  shape('t-0', [[0, 0], [1, 0], [2, 0], [1, 1]]),
  shape('t-1', [[1, 0], [0, 1], [1, 1], [1, 2]]),
  shape('t-2', [[1, 0], [0, 1], [1, 1], [2, 1]]),
  shape('t-3', [[0, 0], [0, 1], [1, 1], [0, 2]]),
  shape('s-h', [[1, 0], [2, 0], [0, 1], [1, 1]]),
  shape('s-v', [[0, 0], [0, 1], [1, 1], [1, 2]]),
  shape('z-h', [[0, 0], [1, 0], [1, 1], [2, 1]]),
  shape('z-v', [[1, 0], [0, 1], [1, 1], [0, 2]]),
];

const BY_ID = new Map(SHAPES.map((s) => [s.id, s]));

export function shapeById(id: string): Shape {
  const s = BY_ID.get(id);
  if (!s) throw new Error(`Forma desconhecida: ${id}`);
  return s;
}
