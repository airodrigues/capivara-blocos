// Teste de ponta a ponta: joga no navegador com arrastes reais do mouse.
// Uso: npm i -D playwright && npm run build && (npx vite preview --port 4173 &) && node tests/e2e/playtest.mjs
import { chromium } from 'playwright';
import fs from 'fs';
const URL = process.env.URL || 'http://localhost:4173/';
const OUT = process.env.OUT || 'tests/e2e/capturas';

const browser = await chromium.launch({ args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
const page = await ctx.newPage();
const errors = [];
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push('PAGEERROR ' + e.message));
fs.mkdirSync(OUT, { recursive: true });
const t0 = Date.now();
let failed = 0;
const log = (...a) => console.log(`[${((Date.now() - t0) / 1000).toFixed(1)}s]`, ...a);
const check = (name, ok, extra = '') => { if (!ok) failed++; log(ok ? 'OK  ' : 'FALHOU', name, extra); };
const shot = (n) => page.screenshot({ path: `${OUT}/${n}.png` });
const state = () => page.evaluate(() => { const v = window.capivara.view; const g = v.game; return { score: g.score, moves: g.moves.length, over: g.over, oranges: g.oranges, tray: g.tray.filter(Boolean).length, occ: g.board.flat().filter(Boolean).length, tutorial: v.tutorial, caption: v.caption.alpha > 0.5 ? v.caption.text : '', overlay: v.overlay.children.length }; });
const ready = async () => { await page.waitForFunction(() => window.capivara, null, { timeout: 20000 }); await page.waitForTimeout(500); };
const centers = [[73, 720], [195, 720], [317, 720]];
async function drag(m, { hold = false } = {}) {
  const [sx, sy] = centers[m.i];
  const pxW = (m.w - 1) * 46 + 44, pxH = (m.h - 1) * 46 + 44;
  const tx = 12 + 46 * m.c + pxW / 2;
  const ty = 250 + 46 * m.r + pxH + 60;
  await page.mouse.move(sx, sy);
  await page.mouse.down();
  await page.mouse.move((sx + tx) / 2, (sy + ty) / 2);
  await page.mouse.move(tx, ty);
  if (!hold) await page.mouse.up();
}
const pick = () => page.evaluate(() => {
  const g = window.capivara.view.game;
  let best = null;
  for (let i = 0; i < 3; i++) {
    const p = g.tray[i];
    if (!p) continue;
    for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) {
      if (!g.canPlay(i, c, r)) continue;
      const b = g.board.map((row) => row.map((x) => (x ? 1 : 0)));
      for (const [dx, dy] of p.shape.cells) b[r + dy][c + dx] = 1;
      let lines = 0;
      for (let k = 0; k < 8; k++) { if (b[k].every(Boolean)) lines++; if (b.every((row) => row[k])) lines++; }
      const score = lines * 1000 + r * 8 - c;
      if (!best || score > best.score) best = { i, c, r, w: p.shape.width, h: p.shape.height, lines, score };
    }
  }
  return best;
});

// ---- 1) primeira abertura: partida de estreia ----
await page.goto(URL);
await ready();
await page.waitForTimeout(700);
let s = await state();
check('estreia: uma peca na bandeja, legenda de arrastar', s.tray === 1 && s.tutorial === 'drag' && s.caption.startsWith('Arraste'), JSON.stringify(s));
await shot('01_estreia');

// soltar a peca num lugar livre que nao fecha a linha: nao vale
await drag({ i: 1, c: 0, r: 0, w: 3, h: 1 });
await page.waitForTimeout(300);
s = await state();
check('estreia: soltar em outro lugar nao e aceito', s.moves === 0 && s.tray === 1, JSON.stringify(s));

// a jogada guiada
await drag({ i: 1, c: 5, r: 6, w: 3, h: 1 }, { hold: true });
await page.waitForTimeout(150);
await shot('02_estreia_arrastando');
await page.mouse.up();
await page.waitForTimeout(1500);
s = await state();
check('estreia: a linha some e as 3 capivaras de cima ficam', s.moves === 1 && s.occ === 3 && s.oranges === 1 && s.tray === 3, JSON.stringify(s));
check('estreia: aparece a frase da regra', s.tutorial === 'explain' && s.caption.startsWith('Linha ou coluna cheia some'), JSON.stringify(s.caption));
await shot('03_regra');

// ---- 2) botao Como jogar ----
await page.mouse.click(68, 72);
await page.waitForTimeout(500);
s = await state();
check('como jogar: painel abre', s.overlay > 0);
await shot('04_como_jogar');
await page.mouse.click(195, 586);
await page.waitForTimeout(300);
s = await state();
check('como jogar: Entendi fecha o painel', s.overlay === 0);

// ---- 3) jogadas normais ate ver uma limpeza ----
let cleared = false;
for (let n = 0; n < 40; n++) {
  const m = await pick();
  if (!m) break;
  const s0 = await state();
  await drag(m);
  const s1 = await state();
  if (s1.moves !== s0.moves + 1) { check('jogada arrastada aplicada', false, JSON.stringify(m)); break; }
  if (m.lines > 0 && !cleared) { await page.waitForTimeout(330); await shot('05_limpeza'); cleared = true; }
  if (cleared && s1.moves >= 12) break;
}
await page.waitForTimeout(900);
const mid = await state();
check('partida normal: jogadas e limpeza', cleared && mid.moves >= 12 && mid.tutorial === null && mid.caption === '', JSON.stringify(mid));

// ---- 4) recarregar retoma a partida e nao repete a estreia ----
await page.reload();
await ready();
s = await state();
check('recarregar retoma a partida', s.score === mid.score && s.moves === mid.moves && s.tutorial === null, JSON.stringify(s));

// ---- 5) fim de partida e jogar de novo ----
await page.evaluate(() => {
  const snap = window.capivara.view.game.snapshot();
  snap.board = Array.from({ length: 8 }, (_, r) => Array.from({ length: 8 }, (_, c) => ((r + c) % 2 === 0 ? { tone: (r + c) % 4, orange: false } : null)));
  snap.tray = [{ shape: { id: 'um' }, tone: 1, oranges: [false] }, { shape: { id: 'quadrado3' }, tone: 2, oranges: Array(9).fill(false) }, null];
  snap.score = 1230;
  localStorage.setItem('capivara-blocos.partida', JSON.stringify(snap));
});
await page.reload();
await ready();
await drag({ i: 0, c: 1, r: 0, w: 1, h: 1 });
await page.waitForTimeout(1500);
s = await state();
check('fim de partida aparece', s.over && s.overlay > 0, JSON.stringify(s));
await shot('06_fim_de_partida');
await page.mouse.click(195, 492);
await page.waitForTimeout(800);
s = await state();
check('jogar de novo comeca partida normal, sem estreia', s.score === 0 && s.occ === 0 && s.tray === 3 && s.tutorial === null && s.overlay === 0, JSON.stringify(s));

// ---- 6) rever a jogada guiada pelo painel Como jogar ----
await page.mouse.click(68, 72);
await page.waitForTimeout(500);
await page.mouse.click(195, 638);
await page.waitForTimeout(700);
s = await state();
check('ver a jogada guiada recomeca na estreia', s.tutorial === 'drag' && s.tray === 1 && s.occ === 8 && s.overlay === 0 && s.caption.startsWith('Arraste'), JSON.stringify(s));
await drag({ i: 1, c: 5, r: 6, w: 3, h: 1 });
await page.waitForTimeout(1200);
s = await state();
check('jogada guiada revista limpa a linha', s.moves === 1 && s.occ === 3 && s.tutorial === 'explain', JSON.stringify(s));

check('sem erros no console', errors.length === 0, JSON.stringify(errors));
console.log(failed === 0 ? 'TUDO OK' : `${failed} FALHA(S)`);
await browser.close();
process.exit(failed === 0 ? 0 : 1);
