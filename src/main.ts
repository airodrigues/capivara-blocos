import 'pixi.js/unsafe-eval';
import { Application } from 'pixi.js';
import { loadTextures } from './ui/assets';
import { GameView } from './ui/gameView';
import { COLORS, H, W } from './ui/layout';

async function start(): Promise<void> {
  const host = document.getElementById('jogo')!;
  const app = new Application();
  await app.init({
    width: W,
    height: H,
    background: COLORS.page,
    antialias: true,
    autoDensity: true,
    resolution: Math.min(window.devicePixelRatio || 1, 3),
  });
  host.appendChild(app.canvas);

  const textures = await loadTextures();
  const view = new GameView(textures, app.stage);

  // a tela-base de 390x844 e escalada para caber na janela, sem distorcer
  const fit = () => {
    const scale = Math.min(window.innerWidth / W, window.innerHeight / H);
    app.renderer.resize(Math.floor(W * scale), Math.floor(H * scale));
    view.root.scale.set(scale);
    app.stage.hitArea = app.screen;
  };
  fit();
  window.addEventListener('resize', fit);

  app.ticker.add((ticker) => view.tick(ticker.deltaMS));

  // acesso para testes automaticos e depuracao no console
  (window as unknown as { capivara: unknown }).capivara = { view };
}

void start();
