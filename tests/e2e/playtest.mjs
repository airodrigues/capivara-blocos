// Teste de ponta a ponta: joga no navegador com arrastes reais do mouse.
// Uso: npm i -D playwright && npm run build && npx vite preview --port 4173 & node tests/e2e/playtest.mjs
import { chromium } from 'playwright';
import fs from 'fs';

const browser = await chromium.launch({ args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
const page = await ctx.newPage();
const errors = [];
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push('PAGEERROR ' + e.message));
fs.mkdirSync('tests/e2e/capturas', { recursive: true });
const t0 = Date.now();
const log = (...a) => console.log(`[${((Date.now() - t0) / 1000).toFixed(1)}s]`, ...a);
const shot = (n) => page.screenshot({ path: `tests/e2e/capturas/${n}.png` });
const state = () => page.evaluate(() => { const g = window.capivara.view.game; return { score: g.score, moves: g.moves.length, over: g.over, oranges: g.oranges, tray: g.tray.filter(Boolean).length, occ: g.board.flat().filter(Boolean).length, combo: g.combo }; });
const ready = async () => { await page.waitForFunction(() => window.capivara, null, { timeout: 20000 }); await page.waitForTimeout(500); };

await page.goto('http://localhost:4173/');
await ready();
await shot('01_inicio');
log('inicio', JSON.stringify(await state()));

// escolhe a jogada: prefere a que fecha mais fileiras; senao a mais ao fundo e a esquerda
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

// 1) soltar fora do tabuleiro nao muda nada
const before = JSON.stringify(await state());
await page.mouse.move(195, 720); await page.mouse.down(); await page.mouse.move(195, 190); await page.mouse.up();
await page.waitForTimeout(250);
log('soltar fora nao muda estado:', before === JSON.stringify(await state()));

// 2) jogadas reais arrastando, ate ver uma limpeza
let cleared = false, heldShot = false;
for (let n = 0; n < 40; n++) {
  const m = await pick();
  if (!m) break;
  const s0 = await state();
  if (m.lines > 0 && !heldShot) {
    await drag(m, { hold: true });
    await page.waitForTimeout(120);
    await shot('02_previa_fileira');
    await page.mouse.up();
    heldShot = true;
  } else {
    await drag(m);
  }
  const s1 = await state();
  if (s1.moves !== s0.moves + 1) { log('JOGADA NAO APLICADA', JSON.stringify(m), JSON.stringify(s0), JSON.stringify(s1)); break; }
  if (m.lines > 0 && !cleared) { await page.waitForTimeout(330); await shot('03_limpeza'); cleared = true; }
  if (cleared && s1.moves >= 14) break;
}
await page.waitForTimeout(900);
const mid = await state();
log('apos jogadas arrastadas', JSON.stringify(mid));
await shot('04_meio');

// 3) recarregar a pagina retoma a partida
await page.reload();
await ready();
const resumed = await state();
log('retomou apos recarregar:', JSON.stringify(resumed) === JSON.stringify(mid));

// 4) fim de partida: injeta uma partida salva em que a proxima jogada encerra
await page.evaluate(() => {
  const g = window.capivara.view.game;
  const snap = g.snapshot();
  const um = { id: 'um', cells: [[0, 0]], size: 1, width: 1, height: 1 };
  const q3 = { id: 'quadrado3' };
  snap.board = Array.from({ length: 8 }, (_, r) => Array.from({ length: 8 }, (_, c) => ((r + c) % 2 === 0 ? { tone: (r + c) % 4, orange: false } : null)));
  snap.tray = [{ shape: um, tone: 1, oranges: [false] }, { shape: q3, tone: 2, oranges: Array(9).fill(false) }, null];
  snap.score = 1230; snap.over = false;
  localStorage.setItem('capivara-blocos.partida', JSON.stringify(snap));
});
await page.reload();
await ready();
await shot('05_tabuleiro_cheio');
log('antes da ultima jogada', JSON.stringify(await state()));
await drag({ i: 0, c: 1, r: 0, w: 1, h: 1 });
await page.waitForTimeout(1500);
log('depois da ultima jogada', JSON.stringify(await state()));
await shot('06_fim_de_partida');

// 5) jogar de novo
await page.mouse.click(195, 492);
await page.waitForTimeout(800);
log('apos jogar de novo', JSON.stringify(await state()));
await shot('07_nova_partida');

// 6) dormindo apos 20 s sem toque
await page.evaluate(() => { window.capivara.view.idle = 19500; });
const m = await pick();
await page.waitForTimeout(900);
log('dormindo sem toque:', await page.evaluate(() => window.capivara.view.sleeping));
log('erros de console:', JSON.stringify(errors));
await browser.close();
