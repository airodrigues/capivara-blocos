import 'pixi.js/unsafe-eval';
import { Application } from 'pixi.js';
import { Music } from './audio/music';
import { Sfx } from './audio/sfx';
import { AlbumScreen } from './ui/albumScreen';
import { capySizeFor, loadCapyTextures, loadTextures } from './ui/assets';
import { CapyTile } from './ui/capyTile';
import { GameView } from './ui/gameView';
import { ShopScreen } from './ui/lojaScreen';
import { RankingScreen } from './ui/rankingScreen';
import { CELL, COLORS, H, W } from './ui/layout';
import { ligarVersao } from './ui/versao';
import { escolherVoltar, noApp } from './ui/plataforma';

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

  // a tela-base de 390x844 e escalada para caber na janela, sem distorcer
  const fitScale = () => Math.min(window.innerWidth / W, window.innerHeight / H);
  /** Lado da figura da capivara que serve para a celula no tamanho atual da tela, em pixels reais. */
  const wantedCapySize = () => capySizeFor(CELL * fitScale() * app.renderer.resolution);

  const textures = await loadTextures();
  let capySize = wantedCapySize();
  Object.assign(textures, await loadCapyTextures(capySize));
  // musica e efeitos usam o mesmo contexto de audio, cada um com seu no de ganho e sua chave no painel
  const music = new Music();
  const sfx = new Sfx(music);
  // o album e HTML por cima do jogo; o som do botao Fechar sai pela mesma chave Efeitos do painel
  const album = new AlbumScreen(document.body, () => sfx.play('botao'));
  // a loja ("Meu bando") tambem e HTML por cima do jogo
  const shop = new ShopScreen(document.body, () => sfx.play('botao'));
  // o ranking do Classico tambem; sem servidor ele nunca abre
  const ranking = new RankingScreen(document.body, () => sfx.play('botao'));
  const view = new GameView(textures, app.stage, { music, sfx }, album, shop, ranking);
  // o logo da abertura (no index.html, para aparecer antes do codigo chegar) sai quando a partida aparece
  const splash = document.getElementById('abertura');
  if (splash) {
    splash.style.opacity = '0';
    setTimeout(() => splash.remove(), 350);
  }

  const fit = () => {
    const scale = fitScale();
    app.renderer.resize(Math.floor(W * scale), Math.floor(H * scale));
    view.root.scale.set(scale);
    album.setScale(scale);
    shop.setScale(scale);
    ranking.setScale(scale);
    app.stage.hitArea = app.screen;
    CapyTile.pixelsPerPoint = scale * app.renderer.resolution;

    // a janela mudou de tamanho: troca as figuras da capivara pelas do lado certo
    const size = wantedCapySize();
    if (size !== capySize) {
      capySize = size;
      void loadCapyTextures(size).then((set) => {
        if (capySize !== size) return;
        Object.assign(textures, set);
        view.refreshCapys();
      });
    }
  };
  fit();
  window.addEventListener('resize', fit);

  app.ticker.add((ticker) => view.tick(ticker.deltaMS));

  // a medicao conta o tempo com o jogo visivel e manda a fila ao esconder a pagina (sem servidor, nada acontece)
  if (document.visibilityState === 'hidden') view.medicao.escondido();
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') view.medicao.escondido();
    else view.medicao.visivel();
  });
  window.addEventListener('pagehide', () => view.medicao.escondido());
  window.setInterval(() => view.medicao.pulso(), 60_000);

  // a musica comeca no primeiro toque do jogador; antes disso o navegador nao deixa tocar
  music.arm();
  sfx.arm();

  // o jogo publicado instala como app no Android e recarrega sozinho quando sai um deploy novo (ver ui/versao.ts)
  if (import.meta.env.MODE === 'publicado') ligarVersao(import.meta.env.VITE_VERSAO as string);

  // no app Android, o botao voltar fecha o que estiver aberto por cima; sem nada aberto, poe o app em segundo plano
  if (noApp()) {
    void import('@capacitor/app').then(({ App }) =>
      App.addListener('backButton', () => {
        const acao = escolherVoltar({ album: album.isOpen, loja: shop.isOpen, ranking: ranking.isOpen, painel: view.podeVoltar });
        if (acao === 'album') album.close();
        else if (acao === 'loja') shop.close();
        else if (acao === 'ranking') ranking.fechar();
        else if (acao === 'painel') view.voltar();
        else void App.minimizeApp();
      }),
    );
  }

  // conferencia da festa do 1o lugar, so no `npm run dev`: a tecla F toca a festa por cima do que estiver na tela
  if (import.meta.env.DEV) {
    window.addEventListener('keydown', (e) => {
      if (e.key === 'f' || e.key === 'F') void view.conferirFesta();
    });
  }

  // acesso para testes automaticos e depuracao no console
  (window as unknown as { capivara: unknown }).capivara = { view, app, capySize: () => capySize, music, sfx, album, shop, ranking };
}

void start();
