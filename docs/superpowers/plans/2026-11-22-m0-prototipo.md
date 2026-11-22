# Capivara Blocos M0 (protótipo web) — Plano de Implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Uma partida completa do modo Clássico jogável no celular pelo navegador, com os assets provisórios.

**Architecture:** `src/core/` é TypeScript puro (sem PixiJS, sem DOM) e guarda regras, pontuação, gerador com semente e a partida. `src/ui/` desenha com PixiJS e só chama o núcleo. A mesma semente com as mesmas jogadas reproduz a mesma partida.

**Tech Stack:** TypeScript, Vite, Vitest, PixiJS 8.

**Spec:** documento "Capivara Blocos — Plano Completo do Jogo (v1.0)", seções Regras do puzzle, Pontuação e economia e Anexo de imagens provisórias.

## Global Constraints

- Tabuleiro 8×8; bandeja de 3 peças; sem rotação; novas peças só depois de usar as 3.
- Pontuação por jogada: `10·n + 100·L²·M`, com `M = min(5, 1 + 0,5·(c − 1))`.
- Combo `c` sobe 1 em cada jogada que limpa; zera depois de 3 jogadas seguidas sem limpar.
- Banho vazio: +1.000 pontos.
- Laranja: 1 em cada 8 capivaras; limpar a célula rende 1 laranjinha.
- Gerador: bandejas 1–10 cabem em alguma ordem; da 11 em diante ao menos 1 peça cabe; acima de 60% de ocupação o peso das peças de 1 a 3 células dobra; em 25% das bandejas uma peça completa uma fileira, quando possível.
- Tela de 390×844 pontos; célula 44 com passo 46; grade em (12, 250); bandeja com centros em (73, 720), (195, 720), (317, 720) e escala 0,6.
- `src/core/` não importa nada de `pixi.js` nem do navegador.

## Fora do M0

Banho do Dia, servidor, amigos, loja, missões, ajudas (reviver, troca, chuveirada), som, primeiros 60 segundos roteirizados, anúncios.

## Review Focus

1. Soltar a peça fora do tabuleiro ou em lugar ocupado: a peça volta para a bandeja e nada muda. Teste em `game.test.ts` (jogada inválida não altera o estado).
2. Limpeza de fileira e coluna na mesma jogada: a célula do cruzamento conta uma vez só. Teste em `board.test.ts`.
3. Fim de partida no meio da bandeja (sobram peças que não cabem). Teste em `game.test.ts`.
4. Tabuleiro quase cheio nas bandejas 1–10: o gerador ainda entrega 3 peças que cabem. Teste em `spawner.test.ts`.
5. Reexecução: mesma semente e mesmas jogadas dão a mesma pontuação. Teste em `game.test.ts`.

---

### Task 1: Peças e tabuleiro

**Files:** `src/core/pieces.ts`, `src/core/board.ts`, `tests/core/pieces.test.ts`, `tests/core/board.test.ts`

**Interfaces (Produces):**
- `SHAPES: Shape[]` com `{ id: string; cells: [number, number][]; size: number }`
- `type Cell = { tone: number; orange: boolean } | null`, `type Board = Cell[][]` (linha, coluna)
- `createBoard(): Board`, `canPlace(board, shape, col, row): boolean`
- `place(board, shape, col, row, tone, oranges): Board`
- `fullLines(board): { rows: number[]; cols: number[] }`
- `clearLines(board, lines): { board: Board; cleared: { col: number; row: number; orange: boolean }[] }`
- `fitsAnywhere(board, shape): boolean`, `occupancy(board): number`

- [ ] Testes: conjunto de formas (1×1; linhas 2–5 nas duas direções; 2×2; 3×3; L pequeno ×4; L grande ×4; T ×4; S e Z ×2 cada), encaixe válido e inválido, fileira cheia, cruzamento contado uma vez.
- [ ] Implementar; rodar `npm test`.

### Task 2: Pontuação

**Files:** `src/core/scoring.ts`, `tests/core/scoring.test.ts`

**Interfaces (Produces):** `comboMultiplier(c): number`, `moveScore(n, lines, c): number`, `nextCombo(state, lines): { combo: number; dry: number }`, `EMPTY_BOARD_BONUS = 1000`

- [ ] Testes com os valores da especificação (1 fileira = 100, 2 = 400, 3 = 900; M limitado a 5; zera após 3 jogadas secas).
- [ ] Implementar; rodar `npm test`.

### Task 3: Gerador com semente

**Files:** `src/core/rng.ts`, `src/core/spawner.ts`, `tests/core/spawner.test.ts`

**Interfaces (Produces):** `createRng(seed): () => number`, `type Piece = { shape: Shape; tone: number; oranges: boolean[] }`, `trayFitsInSomeOrder(board, shapes): boolean`, `shapeWeight(shape, occupancy): number`, `lineCompleters(board): Shape[]`, `nextTray(board, rng, trayNumber): Piece[]`

- [ ] Testes: mesma semente dá a mesma sequência; bandejas 1–10 sempre cabem em alguma ordem em 30 partidas aleatórias; peso dobra acima de 60%; `lineCompleters` acha a peça que fecha a fileira; da bandeja 11 em diante ao menos 1 peça cabe.
- [ ] Implementar; rodar `npm test`.

### Task 4: Partida e reexecução

**Files:** `src/core/game.ts`, `src/core/index.ts`, `tests/core/game.test.ts`

**Interfaces (Produces):** `class Game { constructor(seed: number); board; tray: (Piece | null)[]; score; combo; oranges; over; moves: Move[]; play(trayIndex, col, row): MoveResult | null }`, `replay(seed, moves): Game`

- [ ] Testes: jogada inválida não muda nada; jogada válida soma pontos e remove a peça; bandeja nova só depois da 3ª peça; laranja limpa soma 1; banho vazio soma 1.000; fim de partida; reexecução igual.
- [ ] Implementar; rodar `npm test`.

### Task 5: Tela no PixiJS

**Files:** `src/main.ts`, `src/ui/layout.ts`, `src/ui/assets.ts`, `src/ui/tween.ts`, `src/ui/cellView.ts`, `src/ui/gameView.ts`

- [ ] Carregar as imagens, montar a tela nas posições da especificação, arrastar e soltar com a peça 60 pontos acima do dedo, prévia do encaixe, brilho da fileira que vai fechar.
- [ ] Animações: cair na água, piscar, boiar, sair na limpeza, respingo; pose assustada acima de 75% de ocupação e dormindo após 20 s sem toque.
- [ ] Pontuação, recorde (guardado no navegador), laranjinhas e tela de fim de partida com "Jogar de novo".
- [ ] Verificação: `npm run build` sem erro e uma partida jogada num navegador de teste, com capturas de tela.
