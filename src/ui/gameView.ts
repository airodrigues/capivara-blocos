import { Container, Graphics, Rectangle, Sprite, Text, Texture, type FederatedPointerEvent } from 'pixi.js';
import { createRng } from '../core/rng';
import { Game, SIZE, TUTORIAL_MOVE, fullLines, occupancy, place, showerArea, tutorialSnapshot, type Area, type ClearedCell, type GameSnapshot, type Lines, type MoveResult, type Piece } from '../core';
import type { Music } from '../audio/music';
import type { Sfx } from '../audio/sfx';
import { FRIEND_CENTERS, FRIEND_TITLES, REPEAT_ORANGES, collectFriend, friendByNumber, parseAlbum, type Friend } from './album';
import { FESTA_MEDIDAS, loadFestaTextures, sceneImageUrl, type Textures } from './assets';
import { BANHO_REWARD, banhoSeed, finishBanho, isBand, longDay, parseBanho, parseBanhoGame, playedOn, serializeBanho, serializeBanhoGame, settleBanho, shortDay, streakOn, type BanhoState } from './banho';
import { accessoryFor, parseBando, type Accessory } from './bando';
import { bandText, banhoCard, type BanhoCard } from './cartao';
import { drawBanhoCard, shareBanhoCard } from './cartaoTela';
import { CapyTile } from './capyTile';
import { SCENE_FX_EVERY, SCENE_LOOKS, SCENE_PRICES, buyScene, chooseScene, parseActiveScene, parseOwnedScenes, sceneParticle, type SceneId } from './cenarios';
import { burstPlan, cascadeDelay, clamp, lineWord, shakeAmp, shakeOffset, squashSpring, wobble } from './fxMath';
import { HAPTIC, buzz } from './haptics';
import { ACCESSORY_PRICES, HELP_PRICES, buyAccessory, earnOranges, missingForHelp, ownedBando, parseOwned, parseWallet, payHelp, toggleOwned, type ShopActions, type ShopState } from './loja';
import {
  ALBUM_BUTTON, BANHO_BUTTON, BOARD_FRAME, RANKING_BUTTON, CAPTION_POS, CELL, COLORS, DRAG_LIFT, GRID_X, GRID_Y, H, HELP_BUTTON, MISSION_BUTTON, ORANGE_CENTER, ORANGE_COUNTER, RECORD_POS, SCORE_POS, SETTINGS_BUTTON, SHOP_BUTTON, SHOWER_BUTTON, STEP,
  SWAP_BUTTON, TRAY, TRAY_CENTERS, TRAY_SCALE, W, cellX, cellY, type Pose,
} from './layout';
import { MISSION_GOALS, MISSION_REWARD, MISSION_TITLES, advanceMissions, dayKey, parseMissions, serializeMissions, type MissionDay } from './missoes';
import { Medicao, dadosDoFimDePartida, partidaId } from './medicao';
import { FestaView } from './festaView';
import { Particles } from './particles';
import { conferirNucleo, esperaAtualizar } from './nucleo';
import { fetchRank, isPlayerId, newPlayerId, sendBanho, type PlacarOutcome } from './placar';
import {
  APELIDO_KEY, AVISO_KEY, FILA_KEY, REGISTRO_KEY, TEXTOS_RANKING, enfileirar, festejar, lerFila, lerRegistro, mensagemDaRecusa, proximoEnvio,
  naFila, textoPosicao, textoReviver, valeParaRanking, type Aba, type EnvioRanking, type RegistroDaPartida,
} from './ranking';
import { buscarTop, enviarRanking, type RankingOutcome } from './rankingRede';
import type { RankingScreen } from './rankingScreen';
import { Tweens, ease } from './tween';

const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
const SAVE_KEY = 'capivara-blocos.partida';
const RECORD_KEY = 'capivara-blocos.recorde';
const TUTORIAL_KEY = 'capivara-blocos.tutorial-visto';
const BANDO_KEY = 'capivara-blocos.bando';
/** Os amigos coletados, na ordem da coleta. */
const ALBUM_KEY = 'capivara-blocos.album';
/** Marca que o botao do album ja apareceu neste aparelho (a primeira partida acabou ou o primeiro amigo chegou). */
const ALBUM_OPEN_KEY = 'capivara-blocos.album-liberado';
/** A carteira: as laranjinhas do jogador, que ficam guardadas de uma partida para a outra. */
const WALLET_KEY = 'capivara-blocos.laranjinhas';
/** Os acessorios que o jogador tem (os de graca e os comprados). */
const OWNED_KEY = 'capivara-blocos.acessorios';
/** Os cenarios do banho que o jogador tem (o banho de pedra e os comprados; ver cenarios.ts). */
const SCENES_KEY = 'capivara-blocos.cenarios';
/** O cenario em uso. */
const SCENE_KEY = 'capivara-blocos.cenario';
/** Quanto dura o esmaecimento na troca de cenario, em milissegundos. */
const SCENE_FADE_MS = 300;
/** Marca que o botao da loja ja apareceu neste aparelho (a primeira partida acabou). */
const SHOP_OPEN_KEY = 'capivara-blocos.loja-liberada';
/** As missoes do dia: a data, os 3 tipos, o progresso e o que ja foi pago (ver missoes.ts). */
const MISSIONS_KEY = 'capivara-blocos.missoes';
/** O Banho do Dia: o ultimo terminado, o melhor e os dias seguidos (ver banho.ts). */
const BANHO_KEY = 'capivara-blocos.banho';
/** O Banho do Dia em andamento, com o dia em que comecou. Fica separado da partida do Classico. */
const BANHO_GAME_KEY = 'capivara-blocos.banho-partida';
/** O codigo anonimo do jogador para o placar do Banho (ver placar.ts). */
const PLAYER_KEY = 'capivara-blocos.jogador';
/** O endereco do servidor do Banho (`VITE_SERVIDOR`). Sem ele o jogo nao chama ninguem e o Banho fica sem faixa. */
const SERVER: string | null = typeof import.meta.env.VITE_SERVIDOR === 'string' && import.meta.env.VITE_SERVIDOR !== '' ? import.meta.env.VITE_SERVIDOR : null;
/** De quanto em quanto tempo o jogo confere se o dia virou, com a tela parada. */
const DAY_CHECK_MS = 1000;
/** Uma missao cumprida na jogada que acaba a partida atrasa o painel de fim, para o aviso dela ser visto. */
const MISSION_GAME_OVER_DELAY_MS = 1200;
/** Onde sai o aviso "Missao cumprida", entre o placar e o banho. */
const MISSION_NOTE_Y = 226;
const CAPTION_DRAG = 'Arraste a peça até completar a linha';
const CAPTION_RULE = 'Linha ou coluna cheia some.\nO resto fica onde está.';
/** A legenda da mira da chuveirada, enquanto o jogador escolhe a area. */
const CAPTION_SHOWER = 'Toque onde quer a chuveirada';
const SLEEP_AFTER_MS = 20000;
const SCARED_OCCUPANCY = 0.75;
/** Tempo que a peca solta leva do dedo ate a agua; o som de encaixar e o respingo entram no fim dele. */
const FALL_MS = 90;
/** Quanto dura o amassar e quicar de quem caiu na agua. */
const LAND_MS = 460;
/** Tempo entre soltar a peca e a fileira limpa comecar a saltar; o som de eliminar entra junto. */
const CLEAR_DELAY_MS = 380;
/** Quanto dura o salto de cada capivara limpa. */
const POP_MS = 430;
/** Altura do salto da capivara limpa, em pontos. */
const POP_JUMP = 36;
/** A peca no ar fica um pouco maior e esta altura acima da sombra, em pontos. */
const DRAG_SCALE = 1.06;
const DRAG_HEIGHT = 9;
/** Inclinacao maxima da peca carregada, em radianos. */
const DRAG_TILT = 0.13;
/** Maior passo do relogio de uma vez so, em milissegundos; um salto maior e dividido em passos deste tamanho. */
const MAX_STEP_MS = 50;
/** Meio do tabuleiro, de cima a baixo: onde sai a palavra grande. */
const BOARD_MID_Y = GRID_Y + (STEP * (SIZE - 1) + CELL) / 2;
const GLOW = 0xffd75e;
const GOLD = 0xf2a03d;
/** A altura da linha da faixa nos paineis do Banho: a parte de cima do painel sobe isso para ela caber. */
const BAND_ROW = 28;
/** Intervalo entre a saida de uma laranjinha e a da seguinte, na mesma limpeza. */
const ORANGE_STAGGER_MS = 90;
/** Quanto dura o voo do amigo novo, da cabeca da capivara ate o botao do album. */
const FRIEND_FLY_MS = 820;
/** Maior lado, em pontos, que uma peca pode ter na bandeja. */
const TRAY_SLOT = 112;
/** O primeiro toque na troca de bandeja pede confirmacao; sem o segundo toque neste tempo, o pedido some. */
const SWAP_CONFIRM_MS = 3000;
/** De onde parte a cascata do reviver: o meio do tabuleiro, em casas. */
const BOARD_CENTER = { col: (SIZE - 1) / 2, row: (SIZE - 1) / 2 };
/** Lado dos icones de vinil nos botoes de 32 pontos do topo. */
const HUD_ICON = 25;
/** Os icones antes do texto dos botoes de painel (ver `panelButton`). */
const PANEL_BUTTON_ICONS: Record<string, string> = { Fechar: 'fechar', Compartilhar: 'compartilhar', 'Fazer o Banho do Dia': 'banho', 'Continuar o Banho do Dia': 'banho' };
/** Os icones das chaves do painel de configuracoes. */
const SWITCH_ICONS: Record<string, string> = { 'Música': 'musica', Efeitos: 'efeitos' };

/** Quanto o painel de fim do Classico cresce para cima com a linha do ranking e o "Ver ranking". */
const RANKING_LINES = 80;

/** O verde da barra de missao cumprida. */
const LEAF = 0x5e9e3a;

/** As partes de uma pilula de ajuda (ver `paintPill`). */
interface HelpPill {
  back: Graphics;
  art: Graphics;
  /** O icone de vinil da ajuda e a laranjinha do preco (ver `GameView.icon`). */
  icon: Sprite;
  coin: Sprite;
  name: Text;
  price: Text;
}

function label(text: string, size: number, color: number, weight: '400' | '600' | '700' = '600'): Text {
  const t = new Text({ text, style: { fontFamily: FONT, fontSize: size, fill: color, fontWeight: weight } });
  t.resolution = 3;
  t.anchor.set(0.5);
  // texto nunca recebe toque: sem isso ele taparia o botao que fica atras dele
  t.eventMode = 'none';
  return t;
}

/** Como o compartilhar terminou, nas palavras dos eventos da medicao (a web nao diz o destino). */
const SHARE_RESULTS = { shared: 'compartilhou', saved: 'salvou', cancelled: 'cancelou' } as const;

const fmt = (n: number) => Math.round(n).toLocaleString('pt-BR');
const newSeed = () => (Date.now() ^ Math.floor(Math.random() * 0xffffffff)) >>> 0;

/** Texto de varias linhas, centralizado, que quebra na largura dada. */
function paragraph(text: string, size: number, color: number, width: number, weight: '400' | '600' | '700' = '600'): Text {
  const t = label(text, size, color, weight);
  t.style.wordWrap = true;
  t.style.wordWrapWidth = width;
  t.style.align = 'center';
  t.style.lineHeight = Math.round(size * 1.3);
  return t;
}

function storageGet(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}
function storageSet(key: string, value: string | null): void {
  try {
    if (value === null) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, value);
  } catch {
    /* sem armazenamento: o jogo segue sem salvar */
  }
}

/** Uma peca desenhada como grupo de capivaras; o pivo fica no centro para escalar na bandeja. */
class PieceView extends Container {
  readonly tiles: CapyTile[] = [];
  readonly pxW: number;
  readonly pxH: number;
  readonly trayScale: number;
  /** Sombra na agua, embaixo da peca carregada. */
  private shadow = new Graphics();
  /** As capivaras da peca: sobem e inclinam juntas quando a peca esta no ar. */
  private body = new Container();
  /** Quanto a peca esta no ar: 0 na bandeja, 1 carregada. */
  lift = 0;

  constructor(readonly piece: Piece, tex: Textures, bando: readonly Accessory[]) {
    super();
    this.pxW = (piece.shape.width - 1) * STEP + CELL;
    this.pxH = (piece.shape.height - 1) * STEP + CELL;
    piece.shape.cells.forEach(([dx, dy]) => {
      const tile = new CapyTile(tex, true);
      tile.position.set(dx * STEP, dy * STEP);
      this.tiles.push(tile);
      this.body.addChild(tile);
      this.shadow.ellipse(dx * STEP + CELL / 2 + 2, dy * STEP + CELL - 5, 16, 6.5).fill(COLORS.ink);
    });
    this.dress(bando);
    this.shadow.alpha = 0;
    this.body.pivot.set(this.pxW / 2, this.pxH / 2);
    this.body.position.set(this.pxW / 2, this.pxH / 2);
    this.addChild(this.shadow, this.body);
    this.pivot.set(this.pxW / 2, this.pxH / 2);
    // pecas de 4 e 5 de comprimento encolhem um pouco mais para caber no espaco da bandeja
    this.trayScale = Math.min(TRAY_SCALE, TRAY_SLOT / Math.max(this.pxW, this.pxH));
  }

  /** Veste as capivaras da peca: tom, laranjinha, o acessorio que o bando da a cada uma e o amigo de carona. */
  dress(bando: readonly Accessory[]): void {
    this.tiles.forEach((tile, i) =>
      tile.setLook(this.piece.tone, this.piece.oranges[i] === true, accessoryFor(bando, this.piece.visuals[i] ?? null), friendByNumber(this.piece.friends[i])),
    );
  }

  /** Levanta a peca da agua (k de 0 a 1): as capivaras sobem, a agua da bandeja some e a sombra aparece. */
  setLift(k: number): void {
    this.lift = k;
    this.shadow.alpha = 0.24 * k;
    this.body.y = this.pxH / 2 - DRAG_HEIGHT * k;
    for (const tile of this.tiles) tile.setLift(k);
  }

  /** Inclina as capivaras para o lado do movimento; a sombra fica no chao. */
  setTilt(rad: number): void {
    this.body.rotation = rad;
  }

  get tilt(): number {
    return this.body.rotation;
  }

  setPose(pose: Pose): void {
    for (const tile of this.tiles) tile.setPose(pose);
  }
}

/** O audio do jogo: a musica e os efeitos, cada um com sua chave no painel de configuracoes. */
export interface GameAudio {
  music: Pick<Music, 'enabled' | 'setEnabled' | 'setDucked'>;
  sfx: Pick<Sfx, 'enabled' | 'setEnabled' | 'play' | 'clear' | 'tick' | 'parar'>;
}

/** A tela do album, que e HTML e CSS por cima do jogo (ver albumScreen.ts). */
export interface AlbumOpener {
  open(collected: readonly Friend[]): void;
}

/** A tela "Meu bando" (loja e escolha do bando), tambem HTML e CSS por cima do jogo (ver lojaScreen.ts). */
export interface ShopOpener {
  open(state: ShopState, actions: ShopActions): void;
}

interface Drag {
  index: number;
  view: PieceView;
  col: number;
  row: number;
  valid: boolean;
  /** Altura do dedo na tela-base; a peca fica desenhada acima dele. */
  fingerY: number;
  /** Fileiras que fecham se a peca for solta agora; vazio quando nenhuma. */
  lines: Lines;
  /** Quanto a peca andou para o lado desde o ultimo quadro, em pontos: da a inclinacao. */
  movedX: number;
  lastX: number | null;
}

/** Uma capivara limpa que ainda esta saltando; some quando o relogio passa de `end`. */
interface Leaving {
  tile: CapyTile;
  end: number;
}

export class GameView {
  readonly root = new Container();
  game: Game;
  private tweens = new Tweens();
  private time = 0;
  private idle = 0;
  private sleeping = false;
  /** O tabuleiro estava cheio a ponto de assustar as capivaras na ultima jogada; o guincho toca so na virada. */
  private scared = false;
  private record = 0;
  private shownScore = 0;
  /** O placar na tela fica parado ate este instante do relogio: os pontos da limpeza sobem quando a fileira salta. */
  private scoreHoldUntil = 0;
  /** Laranjinhas ja ganhas que ainda estao voando para o contador. */
  private orangesFlying = 0;

  /** Tudo o que treme junto numa limpeza grande: moldura, agua, marcas na agua e capivaras. */
  private board = new Container();
  private waterLayer = new Container();
  /** Marcas na agua, embaixo das capivaras: destino da peca, fileira que vai fechar, faixas da limpeza e ondas. */
  private ghost = new Graphics();
  private bands = new Container();
  private ripples = new Particles(120);
  private tileLayer = new Container();
  private leavingLayer = new Container();
  private flash = new Graphics();
  private trayLayer = new Container();
  private fxLayer = new Container();
  /** Gotas, brilhos e vapor, na frente das capivaras. */
  private sparks = new Particles(300);
  private dragLayer = new Container();
  private overlay = new Container();

  private leaving: Leaving[] = [];
  /** Capivaras do tabuleiro animadas porque a fileira delas vai fechar. */
  private excited: CapyTile[] = [];
  private shake = { start: 0, duration: 0, amp: 0 };
  /** Muda a cada partida nova: efeito agendado na partida anterior nao dispara na seguinte. */
  private generation = 0;

  private tiles: CapyTile[][] = [];
  private trayViews: (PieceView | null)[] = [null, null, null];
  private drag: Drag | null = null;
  /** Os acessorios que o jogador escolheu (ate 3); a vaga de cada capivara vem do nucleo. Fica guardado no aparelho. */
  private bando: Accessory[] = parseBando(storageGet(BANDO_KEY));
  /** Os acessorios que o jogador tem: os de graca e os comprados na loja. Fica guardado no aparelho. */
  private owned: Accessory[] = parseOwned(storageGet(OWNED_KEY), this.bando);
  /** A carteira de laranjinhas, que passa de uma partida para a outra. Fica guardada no aparelho. */
  private wallet = parseWallet(storageGet(WALLET_KEY));
  /** Os cenarios que o jogador tem e o que esta em uso. Ficam guardados no aparelho. */
  private scenesOwned: SceneId[] = parseOwnedScenes(storageGet(SCENES_KEY));
  private scene: SceneId = parseActiveScene(storageGet(SCENE_KEY), this.scenesOwned);
  /** O fundo creme da tela inteira, que aparece enquanto a imagem do cenario carrega. */
  private backdrop = new Graphics();
  /** A imagem do cenario em uso; na troca, a nova entra por cima e esmaece ate aparecer. */
  private sceneLayer = new Container();
  /** O efeito leve do cenario (vapor, ondinha), acima do fundo e abaixo do tabuleiro e dos botoes. */
  private sceneFx = new Particles(12);
  private sceneFxClock = 0;
  private sceneFxNext = SCENE_FX_EVERY[0];
  /** Cada troca de cenario ganha um numero: a imagem que termina de carregar depois de outra troca e descartada. */
  private sceneAsk = 0;
  /** A imagem que esta esmaecendo para aparecer. */
  private sceneFading: Sprite | null = null;
  private trayPanel = new Graphics();
  private frame = new Graphics();
  private shopButton = new Container();
  private orangePill = new Graphics();
  /** Ajuda "troca de bandeja": a pilula embaixo da bandeja. */
  private swapButton = new Container();
  private swapBack = new Graphics();
  private swapArt = new Graphics();
  private swapIcon = new Sprite();
  private swapCoin = new Sprite();
  private swapLabel = label('Trocar', 15, COLORS.ink, '700');
  private swapPrice = label('', 14, COLORS.ink, '700');
  /** O primeiro toque na troca pede confirmacao ate este instante do relogio; zero quando nao ha pedido. */
  private swapArmedUntil = 0;
  /** Ajuda "chuveirada": a pilula ao lado da troca. */
  private showerButton = new Container();
  private showerBack = new Graphics();
  private showerArt = new Graphics();
  private showerIcon = new Sprite();
  private showerCoin = new Sprite();
  private showerLabel = label('Chuveirada', 15, COLORS.ink, '700');
  private showerPrice = label('', 14, COLORS.ink, '700');
  /** A mira da chuveirada esta ligada: o proximo toque no banho escolhe a area. */
  private aiming = false;
  /** A area sob o dedo (ou o ponteiro) com a mira ligada, e se ha capivara nela; null fora do banho. */
  private aim: { area: Area; wet: boolean } | null = null;
  /** O dedo que escolhe a area da chuveirada esta encostado no banho. */
  private aimDown = false;
  /** Os amigos que o jogador ja coletou, na ordem da coleta. Fica guardado no aparelho. */
  private album: Friend[] = parseAlbum(storageGet(ALBUM_KEY));
  private albumButton = new Container();
  /**
   * O relogio das missoes diarias. Os testes e as conferencias trocam por outro para virar o dia; o jogo usa o do
   * aparelho.
   */
  now: () => Date = () => new Date();
  private missions!: MissionDay;
  private missionButton = new Container();
  private missionIcon = new Graphics();
  private missionClock = 0;
  /** O Banho do Dia guardado: o ultimo terminado, o melhor e os dias seguidos. */
  private banho: BanhoState = parseBanho(storageGet(BANHO_KEY));
  /** O dia do Banho que esta na tela; null no Classico. */
  private banhoDay: string | null = null;
  /** O melhor Banho antes do que acabou de terminar: diz se ele bateu o melhor. */
  private banhoBestBefore = 0;
  /** O cartao do painel aberto e o PNG dele, que fica pronto antes do toque em "Compartilhar" (ver `prepareCard`). */
  private card: BanhoCard | null = null;
  private cardBlob: Blob | null = null;
  /** Conta os cartoes pedidos: um desenho que termina depois de outro pedido e descartado. */
  private cardJob = 0;
  /** Um compartilhar em andamento: outro toque no botao espera ele terminar. */
  private sharing = false;
  /** Uma conversa com o servidor do Banho em andamento: so uma por vez. */
  private placarBusy = false;
  /** A medicao do M1 (ver medicao.ts). Sem `VITE_SERVIDOR`, nao grava nem envia nada. */
  readonly medicao = new Medicao({
    base: SERVER,
    get: storageGet,
    set: storageSet,
    now: () => Date.now(),
    fetch: (url, init) => window.fetch(url, init),
    player: () => this.playerId(),
    randomId: () => (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function' ? crypto.randomUUID() : newPlayerId()),
    // separa os testadores do app Android de quem joga no site
    ...(import.meta.env.MODE === 'app' ? { abertura: { app: true } } : {}),
  });
  /** A partida da abertura e nova (estreia ou partida comecada agora), nao uma guardada que continua. */
  private freshStart = false;
  /** O painel aberto que mostra a faixa, para ser refeito quando ela chegar. */
  private bandPanel: 'end' | 'played' | null = null;
  /** O painel aberto se fecha pelo botao voltar do Android (tem um botao que so o fecha: Fechar, Agora nao...). */
  private backClosable = false;
  /** No app: o site ja tem outro nucleo, e o Banho pendente espera o app ser atualizado (ver ui/nucleo.ts). */
  private precisaAtualizar = false;

  // ---------- o ranking do Classico (ver ranking.ts); sem `VITE_SERVIDOR`, nada disto aparece ----------
  /** Uma conversa com o servidor do ranking em andamento: so uma por vez. */
  private rankingBusy = false;
  /**
   * A partida do painel de fim aberto (ou que vai abrir: a resposta pode chegar antes dele). Fecha quando outra
   * partida comeca ou com o reviver. A festa so sai para ela (ver `festejar`), e nunca no painel da continuacao
   * revivida, que tem a mesma semente.
   */
  private painelAberto: { seed: number; revivida: boolean } | null = null;
  /** O que o painel de fim diz do ranking para a partida `seed`, e se os pontos dela contam (enviada ou na fila). */
  private rankingFim: { seed: number; texto: string; conta: boolean } | null = null;
  /** A linha do ranking no painel de fim aberto, trocada quando a resposta chega. */
  private rankingTexto: Text | null = null;
  /** O aviso "Esta partida sai do ranking" ja foi aceito nesta partida (so na memoria). */
  private avisoAjudaAceito = false;
  /** A festa do 1o lugar da semana (so com servidor): toca por cima do painel de fim (ver `tocarFesta`). */
  private festa: ((partida: string) => void) | null = SERVER ? (partida) => this.tocarFesta(partida) : null;
  /** A festa na tela, criada na primeira vez que toca (as poses so carregam quando ha partida para o ranking). */
  private festaView: FestaView | null = null;
  /** O `painelAberto` cujo painel de fim ja esta desenhado (ele abre ~900 ms depois do fim da partida). */
  private painelNaTela: { seed: number; revivida: boolean } | null = null;
  /** A festa que chegou antes do painel: toca quando ele abrir (ver `showGameOver`). */
  private festaPendente: { painel: { seed: number; revivida: boolean }; partida: string } | null = null;
  private rankingButton = new Container();
  /** A aba aberta na tela do ranking e o numero do ultimo pedido (a resposta de um pedido velho e descartada). */
  private rankingAba: Aba = 'semana';
  private rankingPedido = 0;
  private banhoButton = new Container();
  private banhoBack = new Graphics();
  private banhoIcon = new Graphics();
  /** Embaixo da bandeja, no lugar das pilulas das ajudas, durante o Banho. */
  private banhoNote = label('Banho do Dia: sem ajudas', 14, COLORS.inkSoft, '700');

  private scoreText = label('0', 40, COLORS.ink, '700');
  private recordText = label('', 14, COLORS.inkSoft);
  private orangeText = label('0', 16, COLORS.ink, '700');
  private comboText = label('', 16, COLORS.orange, '700');

  /** Partida de estreia: 'drag' espera a jogada guiada; 'explain' mostra a regra logo depois dela. */
  private tutorial: 'drag' | 'explain' | null = null;
  private hintLayer = new Container();
  private hand = new Graphics();
  private targetHint = new Graphics();
  private caption = paragraph('', 17, COLORS.ink, 330, '700');
  private handClock = 0;

  constructor(
    private tex: Textures,
    stage: Container,
    private audio: GameAudio | null = null,
    private albumScreen: AlbumOpener | null = null,
    private shopScreen: ShopOpener | null = null,
    private rankingScreen: RankingScreen | null = null,
  ) {
    this.record = Number(storageGet(RECORD_KEY) ?? 0) || 0;
    // a estreia: o aparelho nunca fez a jogada guiada (lido antes dela marcar o aparelho)
    const estreia = storageGet(TUTORIAL_KEY) !== '1';
    this.game = this.loadOrNew();
    this.medicao.abrir(estreia);
    this.medicao.naTela(this.matchId);
    if (this.freshStart) this.logMatchStart();
    if (storageGet(WALLET_KEY) === null) {
      // o jogo ainda nao tinha carteira neste aparelho: as laranjinhas da partida em andamento entram nela, e quem
      // ja via o album (ja terminou uma partida ou ja coletou um amigo) ja ve a loja
      this.wallet = this.game.oranges;
      storageSet(WALLET_KEY, String(this.wallet));
      if (storageGet(ALBUM_OPEN_KEY) === '1') storageSet(SHOP_OPEN_KEY, '1');
    }
    // o que o jogador tem fica escrito: dai em diante o bando ja nao da acessorio a ninguem (ver `parseOwned`)
    storageSet(OWNED_KEY, JSON.stringify(this.owned));
    this.bando = ownedBando(this.bando, this.owned);
    storageSet(SCENES_KEY, JSON.stringify(this.scenesOwned));
    storageSet(SCENE_KEY, this.scene);
    this.missions = parseMissions(storageGet(MISSIONS_KEY), dayKey(this.now()));
    // um Banho terminado sem rede: o envio tenta de novo ao abrir o jogo; as partidas na fila do ranking tambem
    this.syncPlacar(false);
    this.syncRanking();
    if (rankingScreen) {
      rankingScreen.onAba = (aba) => this.abrirRanking(aba);
      rankingScreen.onTentarDeNovo = () => this.abrirRanking(this.rankingAba, false);
    }
    this.shownScore = this.game.score;
    this.scared = occupancy(this.game.board) > SCARED_OCCUPANCY;

    this.buildBackground();
    this.buildBoard();
    this.buildHud();
    this.buildTrayZones();
    // camadas so de desenho nao participam do toque; sem isso uma capivara taparia a zona de arrastar atras dela
    this.buildHints();
    this.fxLayer.addChild(this.sparks);
    for (const layer of [this.board, this.trayLayer, this.fxLayer, this.dragLayer, this.hintLayer]) layer.eventMode = 'none';
    this.root.addChild(this.board, this.trayLayer, this.fxLayer, this.dragLayer, this.hintLayer, this.overlay);
    // a festa so carrega as poses quando precisa; o atalho de conferencia (npm run dev) esta em main.ts
    stage.addChild(this.root);

    stage.eventMode = 'static';
    stage.on('pointermove', (e) => this.onMove(e));
    stage.on('pointerup', (e: FederatedPointerEvent) => this.onUp(e));
    stage.on('pointerupoutside', () => this.onUp(null));
    stage.on('pointerdown', (e: FederatedPointerEvent) => {
      this.wake();
      this.medicao.toque();
      // tocar em qualquer outro lugar desiste da troca de bandeja que esperava confirmacao
      if (e.target !== this.swapButton) this.disarmSwap();
      // com a mira da chuveirada ligada, o toque no banho comeca a escolher a area; em outro lugar, desiste
      if (this.aiming && e.target !== this.showerButton) this.pressAim(e);
    });

    this.syncBoard();
    this.fillTray(false);
    this.refreshHud();
    if (this.tutorial === 'drag') this.setCaption(CAPTION_DRAG);
    if (this.game.over) this.showGameOver();
  }

  // ---------- montagem da tela ----------

  private loadOrNew(): Game {
    // um Banho do Dia em andamento: o jogo abre nele (a tentativa continua de onde parou)
    const banho = parseBanhoGame(storageGet(BANHO_GAME_KEY));
    if (banho) {
      this.banhoDay = banho.day;
      return banho.game;
    }
    const saved = this.savedClassic();
    if (saved) return saved;
    // primeira vez neste aparelho: partida de estreia, com uma jogada guiada
    this.freshStart = true;
    if (storageGet(TUTORIAL_KEY) !== '1') {
      this.tutorial = 'drag';
      return Game.restore(tutorialSnapshot(newSeed()));
    }
    return new Game(newSeed());
  }

  /** A partida do Classico guardada, se houver uma em andamento. */
  private savedClassic(): Game | null {
    const saved = storageGet(SAVE_KEY);
    if (!saved) return null;
    try {
      const g = Game.restore(JSON.parse(saved) as GameSnapshot);
      if (!g.over && g.mode === 'classico') return g;
    } catch {
      /* partida salva invalida: comeca outra */
    }
    return null;
  }

  /**
   * O fundo: o creme da tela inteira, a imagem do cenario em uso, o efeito leve e o painel da bandeja. A moldura fica
   * com o tabuleiro, para tremer junto com ele. Moldura e bandeja tem as cores do cenario (ver `applySceneLook`).
   */
  private buildBackground(): void {
    this.backdrop.rect(0, 0, W, H).fill(COLORS.background);
    for (const layer of [this.backdrop, this.sceneLayer, this.sceneFx, this.trayPanel]) layer.eventMode = 'none';
    this.root.addChild(this.backdrop, this.sceneLayer, this.sceneFx, this.trayPanel);
    this.flash.roundRect(BOARD_FRAME.x, BOARD_FRAME.y, BOARD_FRAME.w, BOARD_FRAME.h, BOARD_FRAME.r).fill(COLORS.white);
    this.flash.alpha = 0;
    this.board.addChild(this.frame, this.waterLayer, this.bands, this.ghost, this.ripples, this.tileLayer, this.leavingLayer, this.flash);
    this.applySceneLook(this.scene);
    this.showScene(this.scene);
  }

  /** Redesenha a moldura e o painel da bandeja nas cores do cenario. */
  private applySceneLook(id: SceneId): void {
    const look = SCENE_LOOKS[id];
    this.frame.clear().roundRect(BOARD_FRAME.x, BOARD_FRAME.y, BOARD_FRAME.w, BOARD_FRAME.h, BOARD_FRAME.r).fill(look.frame);
    this.trayPanel.clear().roundRect(TRAY.x, TRAY.y, TRAY.w, TRAY.h, 16).fill({ color: look.tray, alpha: look.trayAlpha });
  }

  /**
   * Carrega a imagem do cenario e a poe por cima da atual, esmaecendo (ver `step`). Se outra troca vier antes de a
   * imagem carregar, ela e descartada: fica sempre o ultimo cenario escolhido. Sem a imagem, fica o fundo que estava.
   */
  private showScene(id: SceneId): void {
    const ask = ++this.sceneAsk;
    const img = new Image();
    img.src = sceneImageUrl(id);
    img
      .decode()
      .then(() => {
        if (ask !== this.sceneAsk) return;
        const sprite = new Sprite(Texture.from(img));
        sprite.width = W;
        sprite.height = H;
        sprite.alpha = 0;
        this.sceneLayer.addChild(sprite);
        this.sceneFading = sprite;
      })
      .catch(() => undefined);
  }

  /** Esmaece a imagem nova do cenario; quando ela cobre tudo, as de antes saem. */
  private fadeScene(ms: number): void {
    const sprite = this.sceneFading;
    if (!sprite) return;
    sprite.alpha = Math.min(1, sprite.alpha + ms / SCENE_FADE_MS);
    if (sprite.alpha < 1) return;
    this.sceneFading = null;
    for (const old of this.sceneLayer.children.filter((child) => child !== sprite)) old.destroy({ texture: true, textureSource: true });
  }

  /** Solta uma particula do efeito leve do cenario a cada 1 a 2 segundos. */
  private sceneEffect(ms: number): void {
    this.sceneFx.tick(ms);
    this.sceneFxClock += ms;
    if (this.sceneFxClock < this.sceneFxNext) return;
    this.sceneFxClock = 0;
    const [min, max] = SCENE_FX_EVERY;
    this.sceneFxNext = min + (max - min) * Math.random();
    const { kind, options } = sceneParticle(this.scene, Math.random);
    this.sceneFx.spawn(kind, options);
  }

  private buildBoard(): void {
    for (let r = 0; r < SIZE; r++) {
      const row: CapyTile[] = [];
      for (let c = 0; c < SIZE; c++) {
        const water = new Sprite(this.tex['agua_celula']);
        water.scale.set(CELL / 300);
        water.position.set(cellX(c), cellY(r));
        this.waterLayer.addChild(water);
        const tile = new CapyTile(this.tex, false);
        tile.position.set(cellX(c), cellY(r));
        tile.visible = false;
        row.push(tile);
      }
      this.tiles.push(row);
    }
    // as capivaras entram depois de toda a agua, para nenhuma ficar atras da celula vizinha
    for (const row of this.tiles) for (const tile of row) this.tileLayer.addChild(tile);
  }

  /** Um icone de vinil (`icone_{nome}`) com `size` pontos de lado, centrado na posicao; nao recebe toque. */
  private icon(name: string, size: number): Sprite {
    const s = new Sprite();
    this.iconInto(s, name, size);
    return s;
  }

  /** Poe o icone `name` num Sprite que ja existe (os das pilulas sao criados antes das texturas). */
  private iconInto(s: Sprite, name: string, size: number): void {
    s.texture = this.tex[`icone_${name}`];
    s.anchor.set(0.5);
    s.width = s.height = size;
    s.eventMode = 'none';
  }

  /** O icone antes do texto de um botao de painel: o par fica centrado onde o texto estava. */
  private buttonIcon(name: string, text: Text): Sprite {
    const size = 20;
    const icon = this.icon(name, size);
    const gap = 6;
    const total = size + gap + text.width;
    const left = text.x - total / 2;
    icon.position.set(left + size / 2, text.y);
    text.x = left + size + gap + text.width / 2;
    return icon;
  }

  private buildHud(): void {
    this.scoreText.position.set(SCORE_POS.x, SCORE_POS.y);
    this.recordText.position.set(RECORD_POS.x, RECORD_POS.y);
    this.comboText.position.set(SCORE_POS.x, RECORD_POS.y + 28);
    this.comboText.alpha = 0;

    const pill = this.orangePill;
    pill.roundRect(ORANGE_COUNTER.x, ORANGE_COUNTER.y, ORANGE_COUNTER.w, ORANGE_COUNTER.h, 16).fill(COLORS.white);
    pill.eventMode = 'none';
    const pillOrange = this.icon('laranjinha', 23);
    pillOrange.position.set(ORANGE_COUNTER.x + 18, ORANGE_COUNTER.y + 16);
    this.orangeText.position.set(ORANGE_COUNTER.x + 50, ORANGE_COUNTER.y + 16);

    const settings = new Graphics();
    settings.roundRect(SETTINGS_BUTTON.x, SETTINGS_BUTTON.y, SETTINGS_BUTTON.w, SETTINGS_BUTTON.h, 10).fill(COLORS.white);
    settings.eventMode = 'static';
    settings.cursor = 'pointer';
    settings.hitArea = new Rectangle(SETTINGS_BUTTON.x - 6, SETTINGS_BUTTON.y - 6, SETTINGS_BUTTON.w + 12, SETTINGS_BUTTON.h + 12);
    settings.on('pointertap', () => this.showSettings());
    // os icones dos botoes sao os de vinil do ChatGPT (escolha do dono, 24/11/2026; ver ferramentas/exportar_icones.py)
    const settingsIcon = this.icon('config', HUD_ICON);
    settingsIcon.position.set(SETTINGS_BUTTON.x + SETTINGS_BUTTON.w / 2, SETTINGS_BUTTON.y + SETTINGS_BUTTON.h / 2);

    const help = new Graphics();
    help.roundRect(HELP_BUTTON.x, HELP_BUTTON.y, HELP_BUTTON.w, HELP_BUTTON.h, 10).fill(COLORS.white);
    help.eventMode = 'static';
    help.cursor = 'pointer';
    help.hitArea = new Rectangle(HELP_BUTTON.x - 2, HELP_BUTTON.y - 6, HELP_BUTTON.w + 8, HELP_BUTTON.h + 12);
    help.on('pointertap', () => this.showHelp());
    const helpIcon = this.icon('ajuda', HUD_ICON);
    helpIcon.position.set(HELP_BUTTON.x + HELP_BUTTON.w / 2, HELP_BUTTON.y + HELP_BUTTON.h / 2);

    // album: a pata. O botao gira em torno do meio dele, para pulsar quando chega um amigo
    const album = this.albumButton;
    album.position.set(ALBUM_BUTTON.x + ALBUM_BUTTON.w / 2, ALBUM_BUTTON.y + ALBUM_BUTTON.h / 2);
    const paw = new Graphics();
    paw.roundRect(-ALBUM_BUTTON.w / 2, -ALBUM_BUTTON.h / 2, ALBUM_BUTTON.w, ALBUM_BUTTON.h, 10).fill(COLORS.white);
    album.addChild(paw, this.icon('album', HUD_ICON));
    album.eventMode = 'static';
    album.cursor = 'pointer';
    album.hitArea = new Rectangle(-ALBUM_BUTTON.w / 2 - 2, -ALBUM_BUTTON.h / 2 - 6, ALBUM_BUTTON.w + 8, ALBUM_BUTTON.h + 12);
    album.on('pointertap', () => this.showAlbum());
    // o plano pede que o album so apareca depois da primeira partida; o primeiro amigo coletado tambem o traz
    album.visible = this.album.length > 0 || storageGet(ALBUM_OPEN_KEY) === '1';

    // loja ("Meu bando"): o chapeu (uma sacola deste tamanho parecia um cadeado). So aparece depois da primeira partida
    const shop = this.shopButton;
    shop.position.set(SHOP_BUTTON.x + SHOP_BUTTON.w / 2, SHOP_BUTTON.y + SHOP_BUTTON.h / 2);
    const hat = new Graphics();
    hat.roundRect(-SHOP_BUTTON.w / 2, -SHOP_BUTTON.h / 2, SHOP_BUTTON.w, SHOP_BUTTON.h, 10).fill(COLORS.white);
    shop.addChild(hat, this.icon('loja', HUD_ICON));
    shop.eventMode = 'static';
    shop.cursor = 'pointer';
    shop.hitArea = new Rectangle(-SHOP_BUTTON.w / 2 - 2, -SHOP_BUTTON.h / 2 - 6, SHOP_BUTTON.w + 8, SHOP_BUTTON.h + 12);
    shop.on('pointertap', () => this.showShop());
    shop.visible = storageGet(SHOP_OPEN_KEY) === '1';

    // missoes diarias: uma lista de tres itens, com o quadradinho marcado em cada missao cumprida hoje (ver
    // `drawMissionIcon`). Aparece junto com a loja e some na jogada guiada
    const missions = this.missionButton;
    missions.position.set(MISSION_BUTTON.x + MISSION_BUTTON.w / 2, MISSION_BUTTON.y + MISSION_BUTTON.h / 2);
    const missionBack = new Graphics();
    missionBack.roundRect(-MISSION_BUTTON.w / 2, -MISSION_BUTTON.h / 2, MISSION_BUTTON.w, MISSION_BUTTON.h, 10).fill(COLORS.white);
    const missionArt = this.icon('missoes', HUD_ICON - 2);
    missionArt.position.set(0, -2);
    missions.addChild(missionBack, missionArt, this.missionIcon);
    missions.eventMode = 'static';
    missions.cursor = 'pointer';
    missions.hitArea = new Rectangle(-MISSION_BUTTON.w / 2 - 2, -MISSION_BUTTON.h / 2 - 6, MISSION_BUTTON.w + 8, MISSION_BUTTON.h + 12);
    missions.on('pointertap', () => this.showMissions());

    // Banho do Dia: uma gota desenhada, com um pontinho laranja enquanto o de hoje nao foi jogado ate o fim (ver
    // `refreshBanhoButton`). Aparece junto com a loja e some na jogada guiada; durante o Banho fica laranja
    const banho = this.banhoButton;
    banho.position.set(BANHO_BUTTON.x + BANHO_BUTTON.w / 2, BANHO_BUTTON.y + BANHO_BUTTON.h / 2);
    banho.addChild(this.banhoBack, this.icon('banho', HUD_ICON), this.banhoIcon);
    banho.eventMode = 'static';
    banho.cursor = 'pointer';
    banho.hitArea = new Rectangle(-BANHO_BUTTON.w / 2 - 2, -BANHO_BUTTON.h / 2 - 6, BANHO_BUTTON.w + 8, BANHO_BUTTON.h + 12);
    banho.on('pointertap', () => this.showBanho());

    // o ranking: a taca T (arte do Gemini), depois do Banho. Aparece junto com a loja, so com servidor
    const ranking = this.rankingButton;
    ranking.position.set(RANKING_BUTTON.x + RANKING_BUTTON.w / 2, RANKING_BUTTON.y + RANKING_BUTTON.h / 2);
    const rankingBack = new Graphics();
    rankingBack.roundRect(-RANKING_BUTTON.w / 2, -RANKING_BUTTON.h / 2, RANKING_BUTTON.w, RANKING_BUTTON.h, 10).fill(COLORS.white);
    ranking.addChild(rankingBack, this.icon('taca', HUD_ICON));
    ranking.eventMode = 'static';
    ranking.cursor = 'pointer';
    ranking.hitArea = new Rectangle(-RANKING_BUTTON.w / 2 - 2, -RANKING_BUTTON.h / 2 - 6, RANKING_BUTTON.w + 8, RANKING_BUTTON.h + 12);
    ranking.on('pointertap', () => this.tocarTaca());
    ranking.visible = false;
    this.banhoNote.position.set(SWAP_BUTTON.x + (SHOWER_BUTTON.x + SHOWER_BUTTON.w - SWAP_BUTTON.x) / 2, SWAP_BUTTON.y + SWAP_BUTTON.h / 2);
    this.banhoNote.visible = false;

    // ajuda "troca de bandeja": uma pilula embaixo da bandeja, com o preco em laranjinhas. Aparece junto com a loja
    const swap = this.swapButton;
    swap.position.set(SWAP_BUTTON.x + SWAP_BUTTON.w / 2, SWAP_BUTTON.y + SWAP_BUTTON.h / 2);
    this.swapLabel.anchor.set(0, 0.5);
    this.swapPrice.anchor.set(0, 0.5);
    this.iconInto(this.swapIcon, 'troca', 20);
    this.iconInto(this.swapCoin, 'laranjinha', 17);
    swap.addChild(this.swapBack, this.swapArt, this.swapIcon, this.swapCoin, this.swapLabel, this.swapPrice);
    swap.eventMode = 'static';
    swap.cursor = 'pointer';
    swap.hitArea = new Rectangle(-SWAP_BUTTON.w / 2 - 4, -SWAP_BUTTON.h / 2 - 4, SWAP_BUTTON.w + 8, SWAP_BUTTON.h + 8);
    swap.on('pointertap', () => this.tapSwap());

    // ajuda "chuveirada": a pilula ao lado da troca; o toque nela liga a mira
    const shower = this.showerButton;
    shower.position.set(SHOWER_BUTTON.x + SHOWER_BUTTON.w / 2, SHOWER_BUTTON.y + SHOWER_BUTTON.h / 2);
    this.showerLabel.anchor.set(0, 0.5);
    this.showerPrice.anchor.set(0, 0.5);
    this.iconInto(this.showerIcon, 'chuveirada', 20);
    this.iconInto(this.showerCoin, 'laranjinha', 17);
    shower.addChild(this.showerBack, this.showerArt, this.showerIcon, this.showerCoin, this.showerLabel, this.showerPrice);
    shower.eventMode = 'static';
    shower.cursor = 'pointer';
    shower.hitArea = new Rectangle(-SHOWER_BUTTON.w / 2 - 4, -SHOWER_BUTTON.h / 2 - 4, SHOWER_BUTTON.w + 8, SHOWER_BUTTON.h + 8);
    shower.on('pointertap', () => this.tapShower());

    this.root.addChild(this.scoreText, this.recordText, this.comboText, pill, pillOrange, this.orangeText, settings, settingsIcon, help, helpIcon, album, shop, missions, banho, ranking, this.banhoNote, swap, shower);
  }

  private buildHints(): void {
    this.caption.position.set(CAPTION_POS.x, CAPTION_POS.y);
    this.caption.alpha = 0;
    // "dedo": um circulo branco com contorno, que mostra o caminho do arrasto
    this.hand.circle(0, 0, 14).fill({ color: COLORS.white, alpha: 0.95 }).stroke({ width: 3, color: COLORS.ink });
    this.hand.circle(0, 0, 4).fill(COLORS.ink);
    this.hand.visible = false;
    this.hintLayer.addChild(this.targetHint, this.caption, this.hand);
  }

  private setCaption(text: string): void {
    if (text === '') {
      const a0 = this.caption.alpha;
      this.tweens.add(250, (p) => (this.caption.alpha = a0 * (1 - p)));
      return;
    }
    this.caption.text = text;
    this.tweens.add(250, (p) => (this.caption.alpha = p));
  }

  private buildTrayZones(): void {
    TRAY_CENTERS.forEach(([x, y], i) => {
      const zone = new Graphics();
      zone.rect(x - 60, y - 68, 120, 136).fill({ color: COLORS.white, alpha: 0.001 });
      zone.eventMode = 'static';
      zone.cursor = 'grab';
      zone.on('pointerdown', (e: FederatedPointerEvent) => this.startDrag(i, e));
      this.root.addChild(zone);
    });
  }

  // ---------- estado -> tela ----------

  private currentPose(): Pose {
    if (this.sleeping) return 'dormindo';
    return occupancy(this.game.board) > SCARED_OCCUPANCY ? 'susto' : 'parada';
  }

  private syncBoard(): void {
    const pose = this.currentPose();
    for (let r = 0; r < SIZE; r++) {
      for (let c = 0; c < SIZE; c++) {
        const cell = this.game.board[r][c];
        const tile = this.tiles[r][c];
        tile.visible = cell !== null;
        if (cell) {
          tile.setLook(cell.tone, cell.orange, accessoryFor(this.bando, cell.visual), friendByNumber(cell.friend));
          tile.setPose(pose);
        } else {
          tile.clearMotions();
        }
      }
    }
  }

  /** As figuras da capivara foram trocadas (outro tamanho de tela): reaplica em todas as capivaras. */
  refreshCapys(): void {
    for (const row of this.tiles) for (const tile of row) tile.refresh();
    for (const view of [...this.trayViews, this.drag?.view]) if (view && !view.destroyed) for (const tile of view.tiles) tile.refresh();
  }

  get currentBando(): readonly Accessory[] {
    return this.bando;
  }

  /** Os amigos ja coletados, na ordem da coleta. */
  get collectedFriends(): readonly Friend[] {
    return this.album;
  }

  /** As laranjinhas na carteira do jogador (as desta partida e as de antes, menos o que ele gastou na loja). */
  get walletOranges(): number {
    return this.wallet;
  }

  /** Os acessorios que o jogador tem. */
  get ownedAccessories(): readonly Accessory[] {
    return this.owned;
  }

  /** O cenario em uso. */
  get activeScene(): SceneId {
    return this.scene;
  }

  /** Os cenarios que o jogador tem. */
  get ownedScenes(): readonly SceneId[] {
    return this.scenesOwned;
  }

  /**
   * Troca o bando: as capivaras do tabuleiro, da bandeja e da peca carregada mudam de acessorio na hora.
   * So entra no bando o que o jogador tem.
   */
  setBando(bando: readonly Accessory[]): void {
    this.bando = ownedBando(parseBando(JSON.stringify(bando)), this.owned);
    storageSet(BANDO_KEY, JSON.stringify(this.bando));
    for (let r = 0; r < SIZE; r++) {
      for (let c = 0; c < SIZE; c++) {
        const cell = this.game.board[r][c];
        if (cell) this.tiles[r][c].setLook(cell.tone, cell.orange, accessoryFor(this.bando, cell.visual), friendByNumber(cell.friend));
      }
    }
    for (const view of [...this.trayViews, this.drag?.view]) if (view && !view.destroyed) view.dress(this.bando);
  }

  private fillTray(animate: boolean): void {
    this.game.tray.forEach((piece, i) => {
      this.trayViews[i]?.destroy({ children: true });
      this.trayViews[i] = null;
      if (!piece) return;
      const view = new PieceView(piece, this.tex, this.bando);
      view.position.set(...TRAY_CENTERS[i]);
      view.scale.set(animate ? 0 : view.trayScale);
      this.trayLayer.addChild(view);
      this.trayViews[i] = view;
      // a peca pode ser pega, encaixada ou trocada antes de a animacao acabar: ai a animacao para (ver `alive` em tween.ts)
      if (animate) this.tweens.add(260, (p) => view.scale.set(view.trayScale * ease.backOut(p)), { delay: 120 + i * 70, alive: () => !view.destroyed && this.drag?.view !== view });
    });
  }

  private refreshHud(): void {
    // o contador mostra a carteira; a laranjinha que ainda esta voando so entra na conta quando chega
    const oranges = fmt(Math.max(0, this.wallet - this.orangesFlying));
    this.orangeText.text = oranges;
    // a carteira passa de mil: a letra diminui para o numero nao encostar na laranja do contador
    this.orangeText.style.fontSize = oranges.length <= 4 ? 16 : oranges.length === 5 ? 14 : 12;
    this.recordText.text = this.inBanho ? `Banho do Dia · ${shortDay(this.banhoDay!)}` : `Recorde ${fmt(Math.max(this.record, this.game.score))}`;
    this.refreshSwap();
    this.refreshShower();
    this.refreshMissionButton();
    this.refreshBanhoButton();
  }

  private save(): void {
    // o Banho tem a partida dele e nao mexe no recorde do Classico
    if (this.inBanho) {
      storageSet(BANHO_GAME_KEY, this.game.over ? null : serializeBanhoGame(this.banhoDay!, this.game));
      return;
    }
    storageSet(SAVE_KEY, this.game.over ? null : JSON.stringify(this.game.snapshot()));
    if (this.game.score > this.record) {
      this.record = this.game.score;
      storageSet(RECORD_KEY, String(this.record));
    }
  }

  // ---------- arrastar e soltar ----------

  private wake(): void {
    this.idle = 0;
    if (this.sleeping) {
      this.sleeping = false;
      this.syncBoard();
    }
  }

  private startDrag(index: number, e: FederatedPointerEvent): void {
    const view = this.trayViews[index];
    // com o dedo da chuveirada encostado no banho, outro dedo nao pega peca
    if (!view || this.drag || this.game.over || this.aimDown) return;
    this.wake();
    this.disarmSwap();
    this.cancelAim();
    this.drag = { index, view, col: -1, row: -1, valid: false, fingerY: H, lines: { rows: [], cols: [] }, movedX: 0, lastX: null };
    this.sound('pegar');
    this.buzz(HAPTIC.pick);
    this.dragLayer.addChild(view);
    // a peca sai da agua da bandeja com um pulinho: passa um pouco do tamanho e assenta
    // (encaixada antes do fim, ela e destruida com esta animacao ainda rodando)
    const s0 = Math.max(view.scale.x, view.trayScale * 0.5);
    const lift0 = view.lift;
    this.tweens.add(190, (p) => {
      view.scale.set(s0 + (DRAG_SCALE - s0) * ease.backOut(p));
      view.setLift(lift0 + (1 - lift0) * ease.out(Math.min(1, p * 1.6)));
    }, { alive: () => !view.destroyed && this.drag?.view === view });
    const [tx, ty] = TRAY_CENTERS[index];
    this.splash(tx, ty + 8, 4, 0.8);
    this.onMove(e);
  }

  private onMove(e: FederatedPointerEvent): void {
    if (this.aiming) {
      // a mira acompanha o dedo encostado no banho; com mouse, acompanha o ponteiro mesmo sem apertar
      this.pointAim(this.boardCell(e));
      return;
    }
    const d = this.drag;
    if (!d) return;
    const p = this.root.toLocal(e.global);
    d.fingerY = p.y;
    const cx = p.x;
    const cy = p.y - DRAG_LIFT - d.view.pxH / 2;
    if (d.lastX !== null) d.movedX += cx - d.lastX;
    d.lastX = cx;
    d.view.position.set(cx, cy);
    const col = Math.round((cx - d.view.pxW / 2 - GRID_X) / STEP);
    const row = Math.round((cy - d.view.pxH / 2 - GRID_Y) / STEP);
    const changed = col !== d.col || row !== d.row;
    d.col = col;
    d.row = row;
    const wasValid = d.valid;
    d.valid = this.game.canPlay(d.index, d.col, d.row);
    // na jogada guiada so vale o lugar que fecha a linha
    if (this.tutorial === 'drag' && (d.col !== TUTORIAL_MOVE.col || d.row !== TUTORIAL_MOVE.row)) d.valid = false;
    if (!changed && wasValid === d.valid) return;

    // a cada casa do tabuleiro que a peca cruza: um tique e uma ondinha na agua livre embaixo dela
    if (changed && this.insideBoard(d.view.piece, col, row)) {
      this.audio?.sfx.tick();
      for (const [dx, dy] of d.view.piece.shape.cells) {
        if (this.game.board[row + dy][col + dx] === null) this.ripple(col + dx, row + dy, 0.75, 360);
      }
    }
    this.updateTarget();
  }

  /** Recalcula o que acontece se a peca for solta agora: fileiras que fecham e capivaras que se animam com isso. */
  private updateTarget(): void {
    const d = this.drag;
    this.calmDown();
    if (d) {
      d.lines = d.valid ? fullLines(place(this.game.board, d.view.piece.shape, d.col, d.row, 0, [])) : { rows: [], cols: [] };
      // quem esta na fileira que vai fechar relaxa e da pulinhos, em onda ao longo da fileira
      const cheer = (c: number, r: number, along: number) => {
        const tile = this.tiles[r][c];
        if (!tile.visible || this.excited.includes(tile)) return;
        tile.setPose('relax');
        tile.setExcited(along * 0.7);
        this.excited.push(tile);
      };
      for (const r of d.lines.rows) for (let c = 0; c < SIZE; c++) cheer(c, r, c);
      for (const c of d.lines.cols) for (let r = 0; r < SIZE; r++) cheer(c, r, r);
      d.view.setPose(d.lines.rows.length + d.lines.cols.length > 0 ? 'relax' : 'parada');
    }
    this.drawGhost();
  }

  /** As capivaras animadas pela fileira prestes a fechar voltam ao normal. */
  private calmDown(): void {
    const pose = this.currentPose();
    for (const tile of this.excited) {
      tile.setExcited(null);
      tile.setPose(pose);
    }
    this.excited.length = 0;
  }

  /**
   * Desenha na agua, embaixo das capivaras, onde a peca vai cair e a fileira que vai fechar.
   * A fileira pulsa: enquanto houver uma, o desenho e refeito a cada quadro.
   */
  private drawGhost(): void {
    const g = this.ghost;
    g.clear();
    const pulse = 0.5 + 0.5 * Math.sin((this.time / 520) * Math.PI * 2);
    if (this.aim) {
      // a mira da chuveirada: o quadrado acende como a fileira prestes a fechar; sem capivara dentro, fica apagado
      const { area, wet } = this.aim;
      const side = STEP * (area.size - 1) + CELL + 6;
      const box = g.roundRect(cellX(area.col) - 3, cellY(area.row) - 3, side, side, 9);
      if (wet) box.fill({ color: GLOW, alpha: 0.8 + 0.18 * pulse }).stroke({ width: 2.5, color: COLORS.white, alpha: 0.55 + 0.45 * pulse });
      else box.fill({ color: COLORS.white, alpha: 0.2 }).stroke({ width: 2.5, color: COLORS.white, alpha: 0.55 });
      return;
    }
    const d = this.drag;
    if (!d || !d.valid) return;
    for (const r of d.lines.rows) {
      g.roundRect(GRID_X - 3, cellY(r) - 3, STEP * (SIZE - 1) + CELL + 6, CELL + 6, 9)
        .fill({ color: GLOW, alpha: 0.8 + 0.18 * pulse })
        .stroke({ width: 2.5, color: COLORS.white, alpha: 0.55 + 0.45 * pulse });
    }
    for (const c of d.lines.cols) {
      g.roundRect(cellX(c) - 3, GRID_Y - 3, CELL + 6, STEP * (SIZE - 1) + CELL + 6, 9)
        .fill({ color: GLOW, alpha: 0.8 + 0.18 * pulse })
        .stroke({ width: 2.5, color: COLORS.white, alpha: 0.55 + 0.45 * pulse });
    }
    // o destino: casas claras com contorno, que aparecem em volta das capivaras carregadas
    for (const [dx, dy] of d.view.piece.shape.cells) {
      g.roundRect(cellX(d.col + dx) + 1.5, cellY(d.row + dy) + 1.5, CELL - 3, CELL - 3, 6)
        .fill({ color: COLORS.white, alpha: 0.5 })
        .stroke({ width: 3, color: COLORS.white, alpha: 0.95 });
    }
  }

  /** A peca carregada inclina para o lado em que vai e endireita quando para. */
  private swayDrag(ms: number): void {
    const d = this.drag;
    if (!d || ms <= 0) return;
    const speed = (d.movedX / ms) * 1000;
    d.movedX = 0;
    const want = clamp(speed * 0.00022, -DRAG_TILT, DRAG_TILT);
    d.view.setTilt(d.view.tilt + (want - d.view.tilt) * (1 - Math.exp(-ms / 70)));
    if (d.lines.rows.length + d.lines.cols.length > 0) this.drawGhost();
  }

  /** O dedo saiu da tela. `e` e null quando ele saiu fora do jogo (`pointerupoutside`). */
  private onUp(e: FederatedPointerEvent | null): void {
    if (this.aiming) {
      this.releaseAim(e);
      return;
    }
    const d = this.drag;
    if (!d) return;
    this.drag = null;
    this.calmDown();
    this.ghost.clear();
    const result = d.valid ? this.game.play(d.index, d.col, d.row) : null;
    if (!result) {
      // solta fora da bandeja onde nao cabe; com o dedo ainda na bandeja a peca so foi devolvida e volta em silencio
      if (d.fingerY < TRAY.y) this.sound('invalido');
      const [tx, ty] = TRAY_CENTERS[d.index];
      const { x, y } = d.view.position;
      const s0 = d.view.scale.x;
      const lift0 = d.view.lift;
      const tilt0 = d.view.tilt;
      d.view.setPose('parada');
      this.trayLayer.addChild(d.view);
      this.tweens.add(200, (p) => {
        const k = ease.out(p);
        d.view.position.set(x + (tx - x) * k, y + (ty - y) * k);
        d.view.scale.set(s0 + (d.view.trayScale - s0) * k);
        d.view.setLift(lift0 * (1 - k));
        d.view.setTilt(tilt0 * (1 - k));
      }, { alive: () => !d.view.destroyed && this.drag?.view !== d.view });
      return;
    }
    const center = { x: cellX(d.col) + d.view.pxW / 2, y: cellY(d.row) + d.view.pxH / 2 };
    // de onde as capivaras caem: a peca estava no ar, deslocada do lugar em que encaixa
    const from = { x: d.view.x - center.x, y: d.view.y - DRAG_HEIGHT * d.view.lift - center.y };
    d.view.destroy({ children: true });
    this.trayViews[d.index] = null;
    // o som e a vibracao entram quando a peca bate na agua
    this.sound('encaixar', FALL_MS);
    this.applyResult(result, center, from);
  }

  /** A peca inteira esta sobre casas do tabuleiro. */
  private insideBoard(piece: Piece, col: number, row: number): boolean {
    return col >= 0 && row >= 0 && col + piece.shape.width <= SIZE && row + piece.shape.height <= SIZE;
  }

  /** Toca um efeito pelo nome; sem audio (testes) nao faz nada. */
  private sound(id: string, delayMs = 0): void {
    this.audio?.sfx.play(id, { delay: delayMs / 1000 });
  }

  /** Vibra o aparelho; a chave Efeitos do painel desliga a vibracao junto com os sons. */
  private buzz(pattern: number | number[]): void {
    if (this.audio && !this.audio.sfx.enabled) return;
    buzz(pattern);
  }

  /** Chama `fn` depois de `ms`, a nao ser que outra partida tenha comecado no meio do caminho. */
  private later(ms: number, fn: () => void): void {
    const generation = this.generation;
    this.tweens.after(ms, () => {
      if (generation === this.generation) fn();
    });
  }

  // ---------- resultado da jogada ----------

  private applyResult(result: MoveResult, center: { x: number; y: number }, from: { x: number; y: number }): void {
    this.syncBoard();
    // a jogada guiada nao conta para as missoes (senao cada revisao dela renderia uma fileira); as seguintes contam
    const guidedMove = this.tutorial === 'drag';

    if (this.tutorial === 'explain') {
      this.tutorial = null;
      this.setCaption('');
    } else if (this.tutorial === 'drag') {
      // a jogada guiada foi feita: mostra a regra e nao repete a estreia neste aparelho
      this.tutorial = 'explain';
      storageSet(TUTORIAL_KEY, '1');
      this.targetHint.clear();
      this.hand.visible = false;
      this.tweens.after(550, () => this.setCaption(CAPTION_RULE));
    }

    const lineCount = result.lines.rows.length + result.lines.cols.length;
    if (lineCount > 0) this.medicao.limpou();
    const placedAt = new Set(result.placed.map((c) => c.row * SIZE + c.col));
    // centro da peca em casas: dele partem o balanco das vizinhas e a cascata da limpeza
    const origin = { col: (center.x - GRID_X - CELL / 2) / STEP, row: (center.y - GRID_Y - CELL / 2) / STEP };

    // --- encaixar: as capivaras caem do dedo ate a agua, amassam e quicam ---
    for (const cell of result.placed) {
      const tile = this.tiles[cell.row][cell.col];
      // a capivara que encaixou numa fileira completada ja saiu do tabuleiro: quem cai e a copia que vai saltar
      if (tile.visible) this.dropIn(tile, from);
    }
    this.later(FALL_MS, () => {
      this.buzz(HAPTIC.place);
      for (const cell of result.placed) {
        const x = cellX(cell.col) + CELL / 2;
        this.splash(x, cellY(cell.row) + CELL - 9, 5);
        this.ripple(cell.col, cell.row, 1.1, 480);
      }
      if (lineCount === 0) this.popup(`+${fmt(result.scoreGained)}`, center.x, center.y - 18, 17, COLORS.ink);
    });
    // as capivaras encostadas na peca levam um empurrao e balancam
    for (let r = 0; r < SIZE; r++) {
      for (let c = 0; c < SIZE; c++) {
        const tile = this.tiles[r][c];
        if (!tile.visible || placedAt.has(r * SIZE + c)) continue;
        let px = 0;
        let py = 0;
        for (const cell of result.placed) {
          if (Math.abs(cell.col - c) <= 1 && Math.abs(cell.row - r) <= 1) {
            px += c - cell.col;
            py += r - cell.row;
          }
        }
        const len = Math.hypot(px, py);
        if (len > 0) this.nudge(tile, px / len, py / len, 3.2, FALL_MS + 20);
      }
    }

    // --- eliminar: a fileira acende, as capivaras incham e saltam da agua em cascata a partir da peca ---
    if (lineCount > 0) {
      this.scoreHoldUntil = this.time + CLEAR_DELAY_MS;
      this.popCleared(result.cleared, result.lines, result.orangesGained, origin, { at: placedAt, from });

      // fileira limpa: o arpejo sobe com o combo, a agua respinga e as capivaras relaxam
      this.audio?.sfx.clear(result.combo, CLEAR_DELAY_MS / 1000);
      this.sound('respingo', CLEAR_DELAY_MS);
      this.sound('capi_suspiro', CLEAR_DELAY_MS);
      this.later(CLEAR_DELAY_MS, () => {
        this.buzz(HAPTIC.clear(lineCount));
        const word = lineWord(lineCount);
        const points = `+${fmt(result.scoreGained)}`;
        const size = 24 + 3 * Math.min(lineCount, 4);
        this.tweens.add(260, (p) => this.scoreText.scale.set(1 + 0.16 * Math.sin(Math.PI * p)));
        if (!word) {
          this.popup(points, center.x, center.y - 22, size, GOLD);
          return;
        }
        // varias fileiras de uma vez: o tabuleiro treme, um clarao passa e uma palavra grande comemora,
        // com os pontos logo abaixo dela
        this.shake = { start: this.time, duration: 420, amp: shakeAmp(lineCount) };
        this.tweens.add(300, (p) => (this.flash.alpha = 0.38 * (1 - ease.out(p))));
        this.bigWord(word);
        this.popup(points, W / 2, BOARD_MID_Y + 62, size, GOLD, 1100);
      });
    }

    // o guincho toca quando o tabuleiro passa a assustar as capivaras, nao a cada jogada com ele cheio
    const scared = occupancy(this.game.board) > SCARED_OCCUPANCY;
    if (scared && !this.scared) this.sound('capi_guincho');
    this.scared = scared;

    if (result.combo >= 2 && result.cleared.length > 0) this.showCombo(`Combo ×${result.combo}`);
    if (result.emptyBoardBonus) this.showCombo('Banho vazio! +1.000');

    const missionsDone = guidedMove ? 0 : this.countMissions(result, lineCount > 0);

    if (result.newTray) this.fillTray(true);
    if (result.over) {
      const partida = this.matchId;
      this.medicao.registrar('partida_fim', dadosDoFimDePartida(partida, this.game, this.medicao.segundosDaPartida(partida)));
      // a partida que vale para o ranking entra na fila antes do `save`: fica guardada antes de o painel abrir
      this.entrarNoRanking();
    }
    // o Banho que acabou fica guardado e paga ja nesta jogada: recarregar antes do painel nao perde nem repete nada
    if (result.over && this.inBanho) this.endBanho();
    this.save();
    this.refreshHud();
    if (result.over) this.syncRanking();
    if (result.over) {
      // `later`: uma partida nova comecada nessa espera (pelas configuracoes) nao recebe o painel de fim da anterior
      this.later(900 + (missionsDone > 0 ? MISSION_GAME_OVER_DELAY_MS : 0), () => {
        // com recorde batido (no Banho, o melhor Banho), o som do recorde entra no lugar do de fim de partida
        this.sound(this.isRecord() ? 'recorde' : 'fim_partida');
        this.showGameOver();
      });
    }
  }

  /**
   * As capivaras que sairam do tabuleiro (numa jogada ou numa ajuda): as fileiras acendem, elas incham e saltam da
   * agua em cascata a partir de `origin` (em casas), e as laranjinhas e os amigos que levavam sao coletados.
   * `dropped` sao as capivaras da peca que acabou de encaixar: essas ainda caem do dedo antes de saltar.
   */
  private popCleared(
    cleared: ClearedCell[], lines: Lines, orangesGained: number, origin: { col: number; row: number },
    dropped: { at: Set<number>; from: { x: number; y: number } } | null = null,
  ): void {
    const lineCount = lines.rows.length + lines.cols.length;
    const plan = burstPlan(cleared.length, lineCount);
    // as laranjinhas ja valem aqui, na hora da jogada: a animacao so mostra
    this.earn(orangesGained);
    this.orangesFlying += orangesGained;
    this.lightBands(lines, lineCount);
    let flying = 0;
    let friendsOut = 0;
    // as laranjinhas saem na ordem da cascata, uma depois da outra, para o som de cada uma nao cair em cima do da outra
    const ordered = cleared
      .map((cell) => ({ cell, delay: CLEAR_DELAY_MS + cascadeDelay(cell.col - origin.col, cell.row - origin.row) }))
      .sort((a, b) => a.delay - b.delay);
    for (const { cell, delay } of ordered) {
      const tile = new CapyTile(this.tex, false);
      const friend = friendByNumber(cell.friend);
      tile.setLook(cell.tone, cell.orange, accessoryFor(this.bando, cell.visual), friend);
      tile.setPose('relax');
      tile.position.set(cellX(cell.col), cellY(cell.row));
      this.leavingLayer.addChild(tile);
      this.leaving.push({ tile, end: this.time + delay + POP_MS });
      if (dropped?.at.has(cell.row * SIZE + cell.col)) this.dropIn(tile, dropped.from);
      this.popOut(tile, delay, cell.col < origin.col ? -1 : 1);
      this.later(delay, () => this.burst(cellX(cell.col) + CELL / 2, cellY(cell.row) + CELL / 2, plan.drops, plan.sparks, cell.col, cell.row));
      if (cell.orange) this.flyOrange(cellX(cell.col) + ORANGE_CENTER.x, cellY(cell.row) + ORANGE_CENTER.y - POP_JUMP / 2, delay + 120 + ORANGE_STAGGER_MS * flying++);
      // a capivara que sai com um amigo na cabeca: e a coleta
      if (friend && this.collect(friend, cell, tile, delay, delay + 120 + ORANGE_STAGGER_MS * flying, friendsOut++)) flying++;
    }
    // a onda da limpeza balanca quem ficou, mais forte perto da origem e com varias fileiras
    for (let r = 0; r < SIZE; r++) {
      for (let c = 0; c < SIZE; c++) {
        const tile = this.tiles[r][c];
        if (!tile.visible) continue;
        const dc = c - origin.col;
        const dr = r - origin.row;
        const dist = Math.hypot(dc, dr) || 1;
        const amp = Math.max(0.9, 3.6 - 0.35 * dist) * (1 + 0.25 * (lineCount - 1));
        this.nudge(tile, dc / dist, dr / dist, amp, CLEAR_DELAY_MS + cascadeDelay(dc, dr));
      }
    }
  }

  // ---------- efeitos ----------

  /** A capivara cai de onde a peca estava no ar ate a casa e, ao bater na agua, amassa e quica. */
  private dropIn(tile: CapyTile, from: { x: number; y: number }): void {
    tile.clearMotions();
    tile.move(this.time, FALL_MS, (p, o) => {
      const k = 1 - ease.in(p);
      o.x += from.x * k;
      o.y += from.y * k;
    }, true);
    tile.move(this.time + FALL_MS, LAND_MS, (p, o) => {
      const q = squashSpring(p);
      o.sy *= 1 - 0.16 * q;
      o.sx *= 1 + 0.13 * q;
    });
  }

  /** Empurrao: a capivara vai para o lado (dx, dy), volta e para. */
  private nudge(tile: CapyTile, dx: number, dy: number, amp: number, delay: number): void {
    tile.move(this.time + delay, 420, (p, o) => {
      const w = wobble(p) * amp;
      o.x += dx * w;
      o.y += dy * w * 0.7;
      o.rot += dx * w * 0.02;
    });
  }

  /**
   * A capivara limpa incha enquanto a fileira acende e, no instante `delay`, salta da agua girando e some no alto.
   * `side` e o lado para onde ela gira.
   */
  private popOut(tile: CapyTile, delay: number, side: number): void {
    const total = delay + POP_MS;
    tile.move(this.time, total, (p, o) => {
      const ms = p * total;
      const swell = 1 + 0.12 * ease.out(clamp((ms - FALL_MS) / (delay - FALL_MS), 0, 1));
      if (ms < delay) {
        o.sx *= swell;
        o.sy *= swell;
        return;
      }
      const u = (ms - delay) / POP_MS;
      tile.setLift(1);
      // sobe rapido, incha no comeco do salto e encolhe ate sumir
      const size = (swell + 0.2 * Math.sin(Math.PI * Math.min(1, u * 2.2))) * (u < 0.5 ? 1 : 1 - ease.in((u - 0.5) / 0.5));
      o.y -= POP_JUMP * ease.out(u);
      o.sx *= size;
      o.sy *= size;
      o.rot += side * 0.55 * u;
      tile.alpha = u < 0.7 ? 1 : 1 - (u - 0.7) / 0.3;
    });
  }

  /** As fileiras limpas acendem assim que a peca bate na agua e apagam enquanto as capivaras saltam. */
  private lightBands(lines: Lines, lineCount: number): void {
    if (lineCount === 0) return;
    const g = new Graphics();
    for (const r of lines.rows) g.roundRect(GRID_X - 3, cellY(r) - 3, STEP * (SIZE - 1) + CELL + 6, CELL + 6, 9).fill(COLORS.white);
    for (const c of lines.cols) g.roundRect(cellX(c) - 3, GRID_Y - 3, CELL + 6, STEP * (SIZE - 1) + CELL + 6, 9).fill(COLORS.white);
    this.glow(g, lineCount);
  }

  /** A area da chuveirada acende como uma fileira limpa: dourada enquanto a agua cai, branca no estouro. */
  private lightArea(area: Area): void {
    const side = STEP * (area.size - 1) + CELL + 6;
    this.glow(new Graphics().roundRect(cellX(area.col) - 3, cellY(area.row) - 3, side, side, 9).fill(COLORS.white), 1);
  }

  /** Acende `g` embaixo das capivaras ate o instante da limpeza e apaga em seguida. */
  private glow(g: Graphics, lineCount: number): void {
    g.tint = GLOW;
    g.alpha = 0.8;
    this.bands.addChild(g);
    const total = CLEAR_DELAY_MS + 380 + 50 * lineCount;
    this.tweens.add(total, (p) => {
      const ms = p * total;
      // segue dourada desde o brilho do arrasto, estoura em branco no instante da limpeza e apaga
      const lit = ms < CLEAR_DELAY_MS;
      g.tint = lit ? GLOW : COLORS.white;
      g.alpha = lit ? 0.8 + 0.18 * ease.out(ms / CLEAR_DELAY_MS) : 0.9 * (1 - ease.out((ms - CLEAR_DELAY_MS) / (total - CLEAR_DELAY_MS)));
    }, { alive: () => !g.destroyed, done: () => g.destroy() });
  }

  /** Respingo: gotas que sobem em arco e caem. `power` aumenta altura e alcance. */
  private splash(x: number, y: number, count: number, power = 1): void {
    for (let i = 0; i < count; i++) {
      // abre em leque, com as gotas do meio subindo mais
      const side = count === 1 ? 0 : (i / (count - 1)) * 2 - 1;
      const size = 0.5 + Math.random() * 0.5;
      this.sparks.spawn('drop', {
        x: x + side * 11 + (Math.random() - 0.5) * 5,
        y: y + (Math.random() - 0.5) * 5,
        vx: (side * 75 + (Math.random() - 0.5) * 40) * power,
        vy: -(95 + Math.random() * 80 + 45 * (1 - Math.abs(side))) * power,
        gravity: 560,
        life: 420 + Math.random() * 220,
        delay: Math.random() * 50,
        scale: [size * 0.7, size * 0.6],
        fadeFrom: 0.65,
      });
    }
  }

  /** Onda na agua da casa (col, row), embaixo das capivaras. */
  private ripple(col: number, row: number, size: number, life: number): void {
    this.ripples.spawn('ring', {
      x: cellX(col) + CELL / 2, y: cellY(row) + CELL / 2 + 6, vx: 0, vy: 0, gravity: 0,
      life, scale: [0.2 * size, size], alpha: 0.9, fadeFrom: 0.35,
    });
  }

  /** O estouro de uma capivara limpa: onda, gotas para todo lado, brilhos dourados e um vapor que sobe. */
  private burst(x: number, y: number, drops: number, sparks: number, col: number, row: number): void {
    this.ripple(col, row, 1.25, 560);
    for (let i = 0; i < drops; i++) {
      const angle = -Math.PI / 2 + ((i + Math.random()) / drops - 0.5) * Math.PI * 1.5;
      const speed = 120 + Math.random() * 110;
      const size = 0.55 + Math.random() * 0.6;
      this.sparks.spawn('drop', {
        x, y: y + 6, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed - 40, gravity: 600,
        life: 480 + Math.random() * 280, scale: [size, size * 0.5], fadeFrom: 0.65,
      });
    }
    for (let i = 0; i < sparks; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 45 + Math.random() * 75;
      const size = 0.75 + Math.random() * 0.75;
      this.sparks.spawn('spark', {
        x: x + Math.cos(angle) * 6, y: y - 8 + Math.sin(angle) * 6, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed - 55, gravity: 90,
        life: 620 + Math.random() * 380, delay: Math.random() * 120, scale: [size, size * 0.25], fadeFrom: 0.55, spin: (Math.random() - 0.5) * 7,
      });
    }
    this.sparks.spawn('puff', {
      x: x + (Math.random() - 0.5) * 10, y: y - 4, vx: (Math.random() - 0.5) * 14, vy: -34, gravity: 0,
      life: 820, delay: 90, scale: [0.6, 1.9], alpha: 0.75, fadeFrom: 0.2,
    });
  }

  /** Palavra grande no meio do tabuleiro: estoura, segura um instante, sobe e some. */
  private bigWord(text: string): void {
    const t = label(text, 46, COLORS.white, '700');
    t.style.stroke = { color: COLORS.ink, width: 7, join: 'round' };
    t.style.dropShadow = { color: GOLD, alpha: 1, angle: Math.PI / 2, blur: 0, distance: 4 };
    const y = BOARD_MID_Y - 8;
    t.position.set(W / 2, y);
    t.scale.set(0);
    this.fxLayer.addChild(t);
    this.tweens.add(1150, (p) => {
      const ms = p * 1150;
      t.scale.set(ms < 240 ? ease.backOut(ms / 240) * 1.05 : 1.05 - 0.05 * Math.min(1, (ms - 240) / 120));
      t.rotation = -0.06 * (1 - Math.min(1, ms / 240));
      t.y = y - (ms < 700 ? 0 : 26 * ease.in((ms - 700) / 450));
      t.alpha = ms < 800 ? 1 : 1 - (ms - 800) / 350;
    }, { delay: 70, alive: () => !t.destroyed, done: () => t.destroy() });
  }

  /**
   * A capivara limpa levava um amigo. O novo entra no album e voa ate o botao dele; o repetido vira laranjinhas na
   * carteira. O album e as laranjinhas ja valem aqui, na hora da jogada: a animacao so mostra.
   * `nth` conta os amigos que sairam na mesma jogada, para o aviso de um nao cair em cima do aviso do outro.
   * Devolve verdadeiro quando a coleta soltou uma laranja (o repetido), para a fila das laranjas andar.
   */
  private collect(friend: Friend, cell: { col: number; row: number; tone: number }, tile: CapyTile, delay: number, orangeDelay: number, nth: number): boolean {
    const { album, isNew } = collectFriend(this.album, friend);
    this.medicao.registrar('amigo', { amigo: friend, novo: isNew });
    const [cx, cy] = FRIEND_CENTERS[friend];
    const x = cellX(cell.col) + cx * CELL;
    const y = cellY(cell.row) + cy * CELL - POP_JUMP / 2;
    const title = FRIEND_TITLES[friend];
    // o aviso fica acima do amigo, que cresce antes de voar
    const noteY = y - 42 - 26 * nth;
    if (!isNew) {
      this.game.grantOranges(REPEAT_ORANGES);
      this.earn(REPEAT_ORANGES);
      this.orangesFlying += REPEAT_ORANGES;
      this.flyOrange(x, y, orangeDelay, REPEAT_ORANGES);
      this.later(delay + 160, () => this.popup(`${title} repetido: +${REPEAT_ORANGES}`, x, noteY, 17, GOLD, 1500));
      return true;
    }
    this.album = album;
    storageSet(ALBUM_KEY, JSON.stringify(album));
    this.unlockAlbum();
    // o amigo desce da capivara que salta e segue sozinho para o album
    this.later(delay + 120, () => {
      if (!tile.destroyed) tile.setLook(cell.tone, false);
    });
    this.flyFriend(friend, x, y, delay + 120);
    this.later(delay + 160, () => this.popup(`Amigo novo: ${title}!`, x, noteY, 19, GOLD, 1700));
    return false;
  }

  /** O amigo novo sai da cabeca da capivara, cresce no ar e pousa no botao do album. */
  private flyFriend(friend: Friend, x: number, y: number, delay: number): void {
    const s = new Sprite(this.tex[`amigo_${friend}`]);
    // a figura ocupa a caixa inteira da capivara: o amigo gira e cresce em torno do meio dele
    s.anchor.set(...FRIEND_CENTERS[friend]);
    const base = CELL / s.texture.width;
    s.position.set(x, y);
    s.scale.set(base);
    s.visible = false;
    this.fxLayer.addChild(s);
    const tx = this.albumButton.x;
    const ty = this.albumButton.y;
    this.tweens.add(FRIEND_FLY_MS, (p) => {
      s.visible = true;
      // primeiro sobe e cresce, para ser visto; depois vai para o botao, encolhendo ate caber nele
      const up = Math.min(1, p / 0.35);
      const k = p < 0.35 ? 0 : ease.in((p - 0.35) / 0.65);
      s.position.set(x + (tx - x) * k, y + (ty - y) * k - 20 * ease.out(up) * (1 - k));
      s.scale.set(base * (1 + 1.5 * ease.backOut(up) * (1 - 0.6 * k)));
      s.rotation = 0.22 * Math.sin(Math.PI * 2 * p) * (1 - k);
    }, {
      delay,
      alive: () => !s.destroyed,
      done: () => {
        s.destroy();
        this.sound('amigo_novo');
        this.tweens.add(300, (q) => this.albumButton.scale.set(1 + 0.3 * Math.sin(Math.PI * q)));
      },
    });
  }

  /** Abre a tela do album, que e HTML por cima do jogo. */
  private showAlbum(): void {
    if (this.overlay.children.length > 0 || this.drag) return;
    this.sound('botao');
    this.albumScreen?.open(this.album);
  }

  /** Mostra o botao do album, se ainda nao estava na tela, e lembra disso no aparelho. */
  private unlockAlbum(): void {
    storageSet(ALBUM_OPEN_KEY, '1');
    if (this.albumButton.visible) return;
    this.albumButton.visible = true;
    this.tweens.add(320, (p) => this.albumButton.scale.set(ease.backOut(p)));
  }

  /** Poe laranjinhas ganhas na carteira, que fica guardada no aparelho. */
  private earn(amount: number): void {
    const wallet = earnOranges(this.wallet, amount);
    if (wallet === this.wallet) return;
    this.wallet = wallet;
    storageSet(WALLET_KEY, String(wallet));
  }

  /** O que a tela da loja mostra agora. */
  private get shopState(): ShopState {
    return { wallet: this.wallet, owned: this.owned.slice(), bando: this.bando.slice(), scenes: { owned: this.scenesOwned.slice(), active: this.scene } };
  }

  /** Abre a tela "Meu bando", que e HTML por cima do jogo. */
  private showShop(): void {
    if (this.overlay.children.length > 0 || this.drag) return;
    this.sound('botao');
    this.shopScreen?.open(this.shopState, {
      buy: (item) => this.purchase(item),
      toggle: (item) => this.wear(item),
      buyScene: (id) => this.purchaseScene(id),
      useScene: (id) => this.useScene(id),
    });
  }

  /** Compra um cenario com as laranjinhas da carteira; comprado, ele ja entra em uso. Sem saldo nada muda. */
  purchaseScene(id: SceneId): ShopState {
    const result = buyScene(this.wallet, this.scenesOwned, id);
    if (result.bought) {
      this.wallet = result.wallet;
      this.scenesOwned = result.owned;
      storageSet(WALLET_KEY, String(this.wallet));
      storageSet(SCENES_KEY, JSON.stringify(this.scenesOwned));
      this.switchScene(id);
      this.refreshHud();
      this.sound('amigo_novo');
      this.medicao.registrar('compra', { item: `cenario_${id}`, preco: SCENE_PRICES[id] });
    }
    return this.shopState;
  }

  /** Poe em uso um cenario que o jogador tem; vale na hora, ate no meio da partida. */
  useScene(id: SceneId): ShopState {
    if (this.switchScene(id)) this.sound('botao');
    return this.shopState;
  }

  /** Troca o cenario em uso, se o jogador o tem e ele nao e o atual. Diz se trocou. */
  private switchScene(id: SceneId): boolean {
    const next = chooseScene(this.scenesOwned, this.scene, id);
    if (next === this.scene) return false;
    this.scene = next;
    storageSet(SCENE_KEY, next);
    this.applySceneLook(next);
    this.sceneFx.reset();
    this.showScene(next);
    return true;
  }

  /** Compra um acessorio com as laranjinhas da carteira; com vaga no bando ele ja entra. Sem saldo nada muda. */
  purchase(item: Accessory): ShopState {
    const result = buyAccessory(this.wallet, this.owned, item);
    if (result.bought) {
      this.wallet = result.wallet;
      this.owned = result.owned;
      storageSet(WALLET_KEY, String(this.wallet));
      storageSet(OWNED_KEY, JSON.stringify(this.owned));
      this.setBando(toggleOwned(this.bando, this.owned, item));
      this.refreshHud();
      this.sound('amigo_novo');
      this.medicao.registrar('compra', { item, preco: ACCESSORY_PRICES[item] });
    }
    return this.shopState;
  }

  /** Poe no bando, ou tira dele, um acessorio que o jogador tem. Com o bando cheio, mais um nao entra. */
  wear(item: Accessory): ShopState {
    const next = toggleOwned(this.bando, this.owned, item);
    if (next.length !== this.bando.length) {
      this.setBando(next);
      this.sound('botao');
    }
    return this.shopState;
  }

  /** Mostra o botao da loja, se ainda nao estava na tela, e lembra disso no aparelho. */
  private unlockShop(): void {
    storageSet(SHOP_OPEN_KEY, '1');
    if (this.shopButton.visible) return;
    this.shopButton.visible = true;
    this.tweens.add(320, (p) => this.shopButton.scale.set(ease.backOut(p)), { delay: 120 });
    // as ajudas, as missoes e o Banho do Dia chegam junto com a loja
    this.refreshSwap();
    this.refreshShower();
    this.refreshMissionButton();
    this.refreshBanhoButton();
  }

  // ---------- missoes diarias ----------

  /** O dia virou (no relogio `now`): as missoes de ontem dao lugar as de hoje, sem progresso. */
  private syncMissionDay(): void {
    const day = dayKey(this.now());
    if (day === this.missions.day) return;
    this.missions = parseMissions(storageGet(MISSIONS_KEY), day);
    this.refreshMissionButton();
    // o Banho de hoje ainda nao foi jogado: o pontinho volta
    this.refreshBanhoButton();
  }

  /**
   * Soma a jogada nas missoes do dia e paga as que ela cumpriu. So conta depois que a loja aparece (a primeira
   * partida nao conta). Devolve quantas missoes a jogada cumpriu.
   */
  private countMissions(result: MoveResult, cleared: boolean): number {
    if (!this.shopButton.visible) return 0;
    this.syncMissionDay();
    const { state, completed } = advanceMissions(this.missions, result);
    this.missions = state;
    storageSet(MISSIONS_KEY, serializeMissions(state));
    // o aviso sai depois da limpeza; duas missoes na mesma jogada saem uma depois da outra
    const start = cleared ? CLEAR_DELAY_MS + 220 : FALL_MS + 160;
    completed.forEach((_, i) => this.payMission(start + i * 650));
    return completed.length;
  }

  /** Uma missao cumprida: as laranjinhas ja vao para a carteira; o aviso e a laranja que voa so mostram. */
  private payMission(delay: number): void {
    this.earn(MISSION_REWARD);
    this.orangesFlying += MISSION_REWARD;
    const x = W / 2;
    const y = MISSION_NOTE_Y;
    this.later(delay, () => {
      this.popup(`Missão cumprida: +${MISSION_REWARD}`, x, y, 19, GOLD, 1600);
      this.sound('amigo_novo');
      this.tweens.add(300, (p) => this.missionButton.scale.set(1 + 0.3 * Math.sin(Math.PI * p)));
    });
    this.flyOrange(x, y - 8, delay + 220, MISSION_REWARD);
  }

  /** O progresso do dia embaixo do icone das missoes: um pontinho por missao, laranja quando ja foi cumprida hoje. */
  private drawMissionIcon(): void {
    const g = this.missionIcon;
    g.clear();
    this.missions.missions.forEach((mission, i) => {
      const x = (i - 1) * 6;
      if (mission.paid) g.circle(x, 12.2, 2.3).fill(COLORS.orange);
      else g.circle(x, 12.2, 1.9).stroke({ width: 1, color: COLORS.inkSoft });
    });
  }

  /** O botao das missoes aparece junto com a loja e some na jogada guiada, como as pilulas das ajudas. */
  private refreshMissionButton(): void {
    this.missionButton.visible = this.shopButton.visible && this.tutorial === null;
    this.drawMissionIcon();
  }

  /** Painel "Missoes de hoje": as 3 do dia, com o progresso de cada uma. */
  private showMissions(): void {
    if (this.overlay.children.length > 0 || this.drag) return;
    this.syncMissionDay();
    this.sound('botao');
    const dim = new Graphics();
    dim.rect(0, 0, W, H).fill({ color: 0x1d2a30, alpha: 0.6 });
    dim.eventMode = 'static';
    const panel = new Graphics();
    panel.roundRect(45, 236, 300, 400, 24).fill(COLORS.white);
    panel.eventMode = 'none';
    const title = label('Missões de hoje', 24, COLORS.ink, '700');
    title.position.set(195, 274);
    // quanto cada missao vale, uma vez so para as tres
    const worth = label(`${MISSION_REWARD} laranjinhas cada`, 14, COLORS.inkSoft, '700');
    worth.position.set(195 + 10, 303);
    const worthIcon = this.icon('laranjinha', 17);
    worthIcon.position.set(worth.x - worth.width / 2 - 12, 303);
    this.overlay.addChild(dim, panel, title, worth, worthIcon);

    const rows = new Graphics();
    rows.eventMode = 'none';
    this.overlay.addChild(rows);
    this.missions.missions.forEach((mission, i) => {
      const y = 342 + i * 72;
      const goal = MISSION_GOALS[mission.kind];
      const name = label(MISSION_TITLES[mission.kind], 16, mission.paid ? COLORS.inkSoft : COLORS.ink, '700');
      name.anchor.set(0, 0.5);
      name.position.set(70, y);
      // o nome mais comprido cabe na largura do painel
      if (name.width > 250) name.scale.set(250 / name.width);
      // a barra: laranja enquanto anda, verde quando a missao foi cumprida
      // a barra deixa lugar para a conta mais larga ("2.990/3.000")
      const barW = 150;
      rows.roundRect(70, y + 21, barW, 10, 5).fill(0xeadfcc);
      const filled = Math.round((barW * mission.progress) / goal);
      if (filled > 0) rows.roundRect(70, y + 21, Math.max(10, filled), 10, 5).fill(mission.paid ? LEAF : COLORS.orange);
      const count = label(mission.paid ? 'Feita!' : `${fmt(mission.progress)}/${fmt(goal)}`, 14, mission.paid ? LEAF : COLORS.ink, '700');
      count.anchor.set(1, 0.5);
      count.position.set(320, y + 26);
      this.overlay.addChild(name, count);
    });

    const allDone = this.missions.missions.every((m) => m.paid);
    const note = label(allDone ? 'Todas feitas! Novas missões amanhã' : 'Novas missões amanhã', 14, COLORS.inkSoft);
    note.position.set(195, 552);

    const close = new Graphics();
    close.roundRect(95, 570, 200, 48, 24).fill(COLORS.orange);
    close.eventMode = 'static';
    close.cursor = 'pointer';
    this.backClosable = true;
    close.on('pointertap', () => {
      this.sound('botao');
      this.closeOverlay();
    });
    const closeText = label('Fechar', 18, COLORS.white, '700');
    closeText.position.set(195, 594);

    this.overlay.addChild(note, close, closeText, this.buttonIcon('fechar', closeText));
    this.overlay.alpha = 0;
    this.tweens.add(200, (p) => (this.overlay.alpha = p));
  }

  // ---------- Banho do Dia ----------

  /** A partida na tela e o Banho do Dia. */
  private get inBanho(): boolean {
    return this.game.mode === 'banho';
  }

  /** O Banho de hoje (no relogio `now`) ja foi jogado ate o fim. */
  private get banhoDoneToday(): boolean {
    return playedOn(this.banho, dayKey(this.now()));
  }

  /**
   * O botao do Banho: aparece junto com a loja e some na jogada guiada. Tem o pontinho laranja enquanto o de hoje nao
   * foi jogado ate o fim, e fica laranja durante o Banho. Embaixo da bandeja, no Banho, a linha "sem ajudas".
   */
  private refreshBanhoButton(): void {
    const button = this.banhoButton;
    button.visible = this.shopButton.visible && this.tutorial === null;
    // a taca do ranking segue o botao do Banho (aparece com a loja, some na jogada guiada), e so existe com servidor
    this.rankingButton.visible = SERVER !== null && button.visible;
    this.banhoNote.visible = this.inBanho;
    const on = this.inBanho;
    this.banhoBack.clear().roundRect(-BANHO_BUTTON.w / 2, -BANHO_BUTTON.h / 2, BANHO_BUTTON.w, BANHO_BUTTON.h, 10).fill(on ? COLORS.orange : COLORS.white);
    // a gota e o icone de vinil; aqui so o pontinho laranja enquanto o de hoje nao foi jogado ate o fim
    const g = this.banhoIcon.clear();
    if (!on && !this.banhoDoneToday) g.circle(BANHO_BUTTON.w / 2 - 3, -BANHO_BUTTON.h / 2 + 3, 5).fill(COLORS.orange).stroke({ width: 1.5, color: COLORS.white });
  }

  /** Um botao de painel: cheio (laranja) ou so com o contorno. */
  private panelButton(y: number, text: string, primary: boolean, onTap: () => void): [Graphics, Text, ...Sprite[]] {
    const h = primary ? 48 : 44;
    const button = new Graphics();
    button.roundRect(95, y, 200, h, h / 2).fill(primary ? COLORS.orange : COLORS.white);
    if (!primary) button.stroke({ width: 2, color: COLORS.inkSoft });
    button.eventMode = 'static';
    button.cursor = 'pointer';
    button.on('pointertap', () => {
      this.sound('botao');
      onTap();
    });
    const caption = label(text, primary ? 18 : 16, primary ? COLORS.white : COLORS.ink, '700');
    caption.position.set(195, y + h / 2);
    const art = PANEL_BUTTON_ICONS[text];
    return art ? [button, caption, this.buttonIcon(art, caption)] : [button, caption];
  }

  /** O fundo escuro e o painel branco, com o titulo. */
  private openPanel(y: number, h: number, title: string): void {
    const dim = new Graphics();
    dim.rect(0, 0, W, H).fill({ color: 0x1d2a30, alpha: 0.6 });
    dim.eventMode = 'static';
    const panel = new Graphics();
    panel.roundRect(45, y, 300, h, 24).fill(COLORS.white);
    panel.eventMode = 'none';
    const heading = label(title, 24, COLORS.ink, '700');
    heading.position.set(195, y + 38);
    this.overlay.addChild(dim, panel, heading);
  }

  /** Uma linha com a laranjinha antes do texto, centrada em (195, y). */
  private orangeLine(text: string, y: number, size = 15): [Text, Sprite] {
    const line = label(text, size, COLORS.ink, '700');
    line.position.set(195 + 11, y);
    const icon = this.icon('laranjinha', 17);
    icon.position.set(line.x - line.width / 2 - 13, y);
    return [line, icon];
  }

  /** "N dias seguidos" (ou "1 dia seguido"), em laranja. */
  private streakLine(days: number, y: number): Text {
    const line = label(days === 1 ? '1 dia seguido' : `${fmt(days)} dias seguidos`, 17, GOLD, '700');
    line.position.set(195, y);
    return line;
  }

  private fadeInOverlay(): void {
    this.overlay.alpha = 0;
    this.tweens.add(200, (p) => (this.overlay.alpha = p));
  }

  /**
   * Painel do Banho do Dia, aberto pelo botao do topo. No Classico: o convite para comecar, o Banho guardado para
   * continuar ou, ja jogado hoje, o resultado. Durante o Banho: continuar ou voltar ao Classico (o Banho fica guardado).
   */
  private showBanho(refresh = false): void {
    if (refresh) this.closeOverlay();
    else {
      if (this.overlay.children.length > 0 || this.drag) return;
      this.sound('botao');
    }
    const today = dayKey(this.now());
    // ja jogado hoje: o painel ganha "Compartilhar" e sobe, para "Fechar" ficar no mesmo lugar
    const played = !this.inBanho && parseBanhoGame(storageGet(BANHO_GAME_KEY)) === null && playedOn(this.banho, today);
    const card = played ? this.prepareCard() : null;
    const up = card ? 60 : 0;
    // com a faixa, a parte de cima sobe mais uma linha; "Compartilhar" e "Fechar" continuam no lugar
    const band = played ? this.bandLine() : null;
    const b = band ? BAND_ROW : 0;
    const top = 236 - up - b;
    this.openPanel(top, 400 + up + b, 'Banho do Dia');
    const text = (value: string, y: number) => {
      const t = paragraph(value, 15, COLORS.ink, 270);
      t.position.set(195, y);
      this.overlay.addChild(t);
    };

    if (this.inBanho) {
      const date = label(longDay(this.banhoDay!), 15, COLORS.inkSoft);
      date.position.set(195, top + 67);
      text('Só vale uma tentativa.\nSe você voltar ao Clássico, o Banho fica guardado e continua depois.', 420);
      this.overlay.addChild(date, ...this.panelButton(512, 'Continuar o Banho', true, () => this.closeOverlay()), ...this.panelButton(572, 'Voltar ao Clássico', false, () => this.leaveBanho()));
      this.backClosable = true;
      this.fadeInOverlay();
      return;
    }

    const saved = parseBanhoGame(storageGet(BANHO_GAME_KEY));
    if (saved) {
      const date = label(longDay(saved.day), 15, COLORS.inkSoft);
      date.position.set(195, top + 67);
      text(`Seu Banho de ${shortDay(saved.day)} está guardado.\nContinue de onde parou:\nsó vale uma tentativa.`, 420);
      this.overlay.addChild(date, ...this.panelButton(512, 'Continuar o Banho', true, () => this.enterBanho()), ...this.panelButton(572, 'Agora não', false, () => this.closeOverlay()));
      this.backClosable = true;
      this.fadeInOverlay();
      return;
    }

    const date = label(longDay(today), 15, COLORS.inkSoft);
    date.position.set(195, top + 67);
    this.overlay.addChild(date);
    const streak = streakOn(this.banho, today);
    if (playedOn(this.banho, today)) {
      // ja jogado hoje: o resultado, o melhor e a sequencia
      const mine = label('Seus pontos hoje', 15, COLORS.inkSoft);
      mine.position.set(195, 344 - up - b);
      const score = label(fmt(this.banho.last!.score), 44, COLORS.ink, '700');
      score.position.set(195, 384 - up - b);
      const best = label(`Melhor Banho ${fmt(this.banho.best)}`, 15, COLORS.inkSoft);
      best.position.set(195, 424 - up - b);
      const tomorrow = label('Novo Banho amanhã', 15, COLORS.ink, '700');
      tomorrow.position.set(195, 490 - up);
      this.overlay.addChild(mine, score, best, this.streakLine(streak, 458 - up), tomorrow);
      if (band) {
        band.position.set(195, 424 - up);
        this.overlay.addChild(band);
      }
      if (card) this.overlay.addChild(...this.shareButton(500));
      this.overlay.addChild(...this.panelButton(560, 'Fechar', !card, () => this.closeOverlay()));
      this.backClosable = true;
      this.bandPanel = 'played';
      if (!refresh) {
        this.fadeInOverlay();
        // a faixa sobe ao longo do dia: pergunta a de agora (ou manda o Banho, se ele ainda espera envio)
        this.syncPlacar(true);
      }
      return;
    }

    text('Peças iguais para todo mundo hoje.\n1 tentativa, sem ajudas.', 372);
    this.overlay.addChild(...this.orangeLine(`+${BANHO_REWARD} laranjinhas ao terminar`, 428));
    // a sequencia que o Banho de hoje continua (a de ate ontem)
    if (streak > 0) this.overlay.addChild(this.streakLine(streak, 466));
    this.overlay.addChild(...this.panelButton(512, 'Começar', true, () => this.enterBanho()), ...this.panelButton(572, 'Agora não', false, () => this.closeOverlay()));
    this.backClosable = true;
    this.fadeInOverlay();
  }

  /**
   * O convite do painel de fim do Classico, enquanto o Banho de hoje nao foi jogado ate o fim: comecar o de hoje ou
   * continuar o guardado. Fica embaixo do "Jogar de novo", que nao sai do lugar. Null quando nao ha convite.
   */
  private banhoInvite(): [Graphics, Text, ...Sprite[]] | null {
    if (this.tutorial !== null || !this.shopButton.visible) return null;
    const saved = parseBanhoGame(storageGet(BANHO_GAME_KEY)) !== null;
    if (!saved && this.banhoDoneToday) return null;
    return this.panelButton(526, saved ? 'Continuar o Banho do Dia' : 'Fazer o Banho do Dia', false, () => this.enterBanho());
  }

  /**
   * Entra no Banho do Dia: o guardado, se houver um em andamento (mesmo de outro dia), ou o de hoje. A partida do
   * Classico ja esta guardada e fica onde estava. O Banho fica guardado ja na entrada: comecou, conta.
   */
  private enterBanho(): void {
    const saved = parseBanhoGame(storageGet(BANHO_GAME_KEY));
    let day: string;
    let game: Game;
    const fresh = !saved;
    if (saved) {
      ({ day, game } = saved);
    } else {
      day = dayKey(this.now());
      if (playedOn(this.banho, day)) {
        this.closeOverlay();
        return;
      }
      game = new Game(banhoSeed(day), 'banho');
    }
    this.banhoDay = day;
    this.banhoBestBefore = this.banho.best;
    this.startGame(game, false);
    if (fresh) {
      this.medicao.registrar('banho_inicio', { dia: day });
      this.logMatchStart();
    }
  }

  /** Volta ao Classico: o Banho fica guardado (se nao acabou) e a partida do Classico continua de onde parou. */
  private leaveBanho(): void {
    this.save();
    this.banhoDay = null;
    const saved = this.savedClassic();
    this.startGame(saved ?? new Game(newSeed()), false);
    if (!saved) this.logMatchStart();
  }

  /**
   * O Banho acabou, na jogada que o terminou: o resultado (com semente e jogadas) fica guardado, o Banho em
   * andamento sai do aparelho e as laranjinhas do Banho vao para a carteira. O mesmo dia nao paga duas vezes.
   */
  private endBanho(): void {
    const day = this.banhoDay!;
    // le de novo o guardado: outra aba pode ter terminado o Banho deste dia, e entao este nao paga
    this.banho = parseBanho(storageGet(BANHO_KEY));
    this.banhoBestBefore = this.banho.best;
    const next = finishBanho(this.banho, { day, seed: this.game.seed, score: this.game.score, moves: this.game.moves });
    storageSet(BANHO_GAME_KEY, null);
    this.medicao.registrar('banho_fim', { dia: day, pontos: this.game.score, jogadas: this.game.moves.length });
    if (next !== this.banho) {
      this.banho = next;
      storageSet(BANHO_KEY, serializeBanho(next));
      this.earn(BANHO_REWARD);
    }
    // o placar vai para o servidor ja; sem rede, fica pendente e tenta de novo depois (e a fila do ranking tambem)
    this.syncPlacar(false);
    this.syncRanking();
  }

  /** O painel de fim do Banho: pontos, melhor Banho, faixa, laranjinhas, dias seguidos e "Novo Banho amanhã". */
  private showBanhoEnd(refresh = false): void {
    this.closeOverlay();
    // com o cartao o painel ganha "Compartilhar" e sobe, para "Voltar ao Clássico" ficar no mesmo lugar
    const card = this.prepareCard();
    const up = card ? 60 : 0;
    // a faixa so vale para esta partida (com duas abas, o resultado guardado pode ser o da outra)
    const last = this.banho.last;
    const band = last && last.day === this.banhoDay && last.score === this.game.score ? this.bandLine() : null;
    const b = band ? BAND_ROW : 0;
    const top = 236 - up - b;
    this.openPanel(top, 400 + up + b, 'Fim do Banho do Dia');
    const date = label(longDay(this.banhoDay!), 15, COLORS.inkSoft);
    date.position.set(195, top + 67);
    const score = label(fmt(this.game.score), 44, COLORS.ink, '700');
    score.position.set(195, 352 - up - b);
    const best = label(this.isRecord() ? 'Seu melhor Banho!' : `Melhor Banho ${fmt(this.banho.best)}`, 15, this.isRecord() ? GOLD : COLORS.inkSoft, '700');
    best.position.set(195, 392 - up - b);
    if (band) {
      band.position.set(195, 392 - up);
      this.overlay.addChild(band);
    }
    const tomorrow = label('Novo Banho amanhã', 15, COLORS.ink, '700');
    tomorrow.position.set(195, 534 - up);
    this.overlay.addChild(
      date, score, best,
      ...this.orangeLine(`+${BANHO_REWARD} do Banho do Dia`, 428 - up),
      ...this.orangeLine(`+${fmt(this.game.oranges)} nesta partida`, 456 - up),
      this.streakLine(this.banho.streak, 496 - up),
      tomorrow,
    );
    if (card) this.overlay.addChild(...this.shareButton(504));
    this.overlay.addChild(...this.panelButton(564, 'Voltar ao Clássico', !card, () => this.leaveBanho()));
    this.bandPanel = 'end';
    if (!refresh) this.fadeInOverlay();
  }

  /** A linha "Melhor que N% dos jogadores" do ultimo Banho guardado; null sem faixa. */
  private bandLine(): Text | null {
    const band = this.banho.band;
    if (isBand(band)) return label(bandText(band), 15, COLORS.ink, '700');
    // em 13 o aviso cabe nos 300 de largura do painel (em 15 passaria da borda)
    return this.precisaAtualizar ? label('Atualize o app para entrar no placar de hoje', 13, COLORS.ink, '700') : null;
  }

  /** O codigo anonimo do jogador, sorteado na primeira vez. */
  private playerId(): string {
    let id = storageGet(PLAYER_KEY);
    if (!isPlayerId(id)) {
      id = typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function' ? crypto.randomUUID() : newPlayerId();
      storageSet(PLAYER_KEY, id);
    }
    return id;
  }

  /**
   * Conversa com o servidor do Banho, se ha endereco: manda o ultimo Banho, quando ele espera envio, ou (com
   * `refresh`) pergunta a faixa de agora. Sem rede, nada muda e o envio fica pendente. A resposta entra no guardado
   * e, se a faixa mudou com o painel do Banho aberto, o painel e o cartao sao refeitos com ela.
   */
  private syncPlacar(refresh: boolean): void {
    const last = this.banho.last;
    if (!SERVER || this.placarBusy || !last) return;
    const pending = this.banho.pending === true;
    if (!pending && !refresh) return;
    this.placarBusy = true;
    const day = last.day;
    const fetcher = (url: string, init?: RequestInit) => window.fetch(url, init);
    const server = SERVER;
    // no app, o Banho so vai se o site ainda refaz as partidas com o mesmo nucleo; senao fica pendente
    const allowed = pending && import.meta.env.MODE === 'app' ? conferirNucleo(server, import.meta.env.VITE_NUCLEO as string, fetcher) : Promise.resolve(true);
    void allowed.then((ok) => {
      if (!ok) {
        this.placarBusy = false;
        if (!this.precisaAtualizar) {
          this.precisaAtualizar = true;
          this.refreshBandPanel();
        }
        return;
      }
      this.precisaAtualizar = false;
      this.answerPlacar(pending, day, pending ? sendBanho(server, this.playerId(), last, fetcher) : fetchRank(server, this.playerId(), day, fetcher));
    });
  }

  /** A resposta do servidor do Banho (o envio, ou a pergunta da faixa) entra no guardado. */
  private answerPlacar(pending: boolean, day: string, request: Promise<PlacarOutcome>): void {
    void request.then((outcome) => {
      this.placarBusy = false;
      if (outcome.kind === 'offline') return;
      // no app, partida que nao confere e nucleo diferente: o Banho fica pendente ate o app ser atualizado
      if (pending && import.meta.env.MODE === 'app' && esperaAtualizar(outcome)) {
        if (!this.precisaAtualizar) {
          this.precisaAtualizar = true;
          this.refreshBandPanel();
        }
        return;
      }
      // le de novo o guardado: outra aba pode ter mudado o Banho (sem armazenamento, vale o da memoria)
      const text = storageGet(BANHO_KEY);
      const stored = text === null ? this.banho : parseBanho(text);
      if (!pending && outcome.kind === 'refused') {
        // o servidor nao tem este Banho (o placar foi apagado, por exemplo): manda de novo
        if (stored.last?.day !== day) return;
        this.banho = { ...stored, pending: true };
        storageSet(BANHO_KEY, serializeBanho(this.banho));
        this.syncPlacar(false);
        return;
      }
      const next = settleBanho(stored, day, outcome.kind === 'ok' ? outcome.band : null);
      // a primeira faixa que chega para o dia (a que o jogador viu); as mudancas depois nao contam
      if (outcome.kind === 'ok' && outcome.band !== null) {
        this.medicao.registrarUmaVez('banho_faixa', day, { dia: day, faixa: outcome.band, jogadores: outcome.players });
      }
      const changed = next.band !== this.banho.band;
      this.banho = next;
      storageSet(BANHO_KEY, serializeBanho(next));
      if (changed) this.refreshBandPanel();
    });
  }

  /** A faixa chegou ou mudou: refaz, sem animar, o painel do Banho que estiver aberto (e o cartao dele). */
  private refreshBandPanel(): void {
    if (this.bandPanel === 'end') this.showBanhoEnd(true);
    else if (this.bandPanel === 'played') this.showBanho(true);
  }

  /**
   * O cartao do ultimo Banho terminado, tirado so do que esta guardado (o fim do Banho e o painel de "ja jogado hoje"
   * fazem o mesmo). O PNG comeca a ser desenhado ja, para estar pronto no toque: o menu de compartilhar so abre logo
   * depois de um gesto. Null quando o guardado nao se refaz: entao o painel fica sem "Compartilhar".
   */
  private prepareCard(): BanhoCard | null {
    const job = ++this.cardJob;
    this.card = banhoCard(this.banho, this.bando);
    this.cardBlob = null;
    if (this.card) {
      drawBanhoCard(this.card).then(
        (blob) => {
          if (job === this.cardJob) this.cardBlob = blob;
        },
        () => {},
      );
    }
    return this.card;
  }

  /** O botao "Compartilhar" do cartao. Sem o menu do sistema a imagem e baixada, e o botao diz "Imagem salva". */
  private shareButton(y: number): [Graphics, Text, ...Sprite[]] {
    const [button, caption, ...icon] = this.panelButton(y, 'Compartilhar', true, () => {
      const card = this.card;
      if (!card || this.sharing) return;
      this.sharing = true;
      const share = (blob: Blob) =>
        shareBanhoCard(blob, card)
          .then((outcome) => {
            this.medicao.registrar('compartilhar', { resultado: SHARE_RESULTS[outcome] });
            if (outcome !== 'saved' || caption.destroyed) return;
            caption.text = 'Imagem salva';
            // o texto muda de largura: o icone de compartilhar sai ate o texto voltar
            for (const s of icon) s.visible = false;
            this.tweens.after(2000, () => {
              if (caption.destroyed) return;
              caption.text = 'Compartilhar';
              for (const s of icon) s.visible = true;
            });
          })
          .catch(() => {})
          .finally(() => (this.sharing = false));
      // com o PNG pronto, o menu abre dentro do toque; senao espera o desenho (e, se o navegador recusar, baixa)
      if (this.cardBlob) void share(this.cardBlob);
      else drawBanhoCard(card).then(share, () => (this.sharing = false));
    });
    return [button, caption, ...icon];
  }

  // ---------- ajudas pagas com laranjinhas ----------

  /** Grava a carteira depois de um gasto. */
  private setWallet(wallet: number): void {
    this.wallet = wallet;
    storageSet(WALLET_KEY, String(wallet));
  }

  /** Gasta laranjinhas numa ajuda: o desconto aparece embaixo do contador. */
  private spend(wallet: number, price: number): void {
    this.setWallet(wallet);
    this.popup(`−${fmt(price)}`, ORANGE_COUNTER.x + ORANGE_COUNTER.w / 2, ORANGE_COUNTER.y + ORANGE_COUNTER.h + 46, 17, COLORS.ink, 1000);
    this.tweens.add(180, (p) => this.orangeText.scale.set(1 + 0.35 * Math.sin(Math.PI * p)));
  }

  /** Sem laranjinhas para a ajuda: toca o som de recusa e o contador balanca. */
  private refuse(): void {
    this.sound('invalido');
    this.tweens.add(380, (p) => {
      const dx = 5 * Math.sin(p * Math.PI * 6) * (1 - p);
      this.orangePill.x = dx;
      this.orangeText.x = ORANGE_COUNTER.x + 50 + dx;
    });
  }

  /** Uma ajuda da faixa da bandeja pode ser usada agora: partida em andamento, fora da jogada guiada, sem painel e sem peca na mao. */
  private get helpsReady(): boolean {
    return this.overlay.children.length === 0 && !this.drag && this.tutorial === null && !this.game.over;
  }

  /** A troca de bandeja pode ser usada agora (ver `helpsReady`) e da para garantir 3 pecas que cabem. */
  private get swapReady(): boolean {
    return this.helpsReady && this.game.canSwapTray();
  }

  /**
   * Desenha uma pilula de ajuda com as partes centradas: o desenho, o nome, a laranjinha e o preco. `lit` e a pilula
   * laranja, de quem espera o jogador. Sem `showName` o nome some (e o "faltam N" que nao cabe ao lado dele); sem
   * `price` somem a laranjinha e o preco.
   */
  private paintPill(
    pill: HelpPill, box: { w: number; h: number },
    name: string, showName: boolean, price: string | null, lit: boolean,
  ): void {
    const ink = lit ? COLORS.white : COLORS.ink;
    pill.name.text = name;
    pill.name.style.fill = ink;
    pill.name.visible = showName;
    pill.price.text = price ?? '';
    pill.price.style.fill = ink;
    pill.price.visible = price !== null;
    const nameW = showName ? pill.name.width : 0;
    const priceW = price !== null ? 14 + 5 + pill.price.width : 0;
    const total = 20 + (nameW > 0 ? 7 + nameW : 0) + (priceW > 0 ? (nameW > 0 ? 14 : 9) + priceW : 0);
    let x = -total / 2;
    pill.back.clear().roundRect(-box.w / 2, -box.h / 2, box.w, box.h, box.h / 2).fill(lit ? COLORS.orange : COLORS.white);
    pill.art.clear();
    // na pilula laranja o icone e a laranjinha ganham um disco branco, para nao sumirem no fundo
    if (lit) pill.art.circle(x + 10, 0, 11.5).fill(COLORS.white);
    pill.icon.position.set(x + 10, 0);
    x += 20;
    if (nameW > 0) {
      pill.name.position.set(x + 7, 0);
      x += 7 + nameW;
    }
    if (price !== null) {
      x += nameW > 0 ? 14 : 9;
      if (lit) pill.art.circle(x + 7, 0, 9.5).fill(COLORS.white);
      pill.coin.position.set(x + 7, 0);
      pill.price.position.set(x + 19, 0);
    }
    pill.coin.visible = price !== null;
  }

  /**
   * Redesenha a pilula da troca: o preco; "faltam N", apagada, quando a carteira nao cobre; laranja com "Trocar?"
   * enquanto espera a confirmacao. Ela aparece junto com a loja (depois da primeira partida) e some na jogada guiada.
   */
  private refreshSwap(): void {
    const button = this.swapButton;
    button.visible = this.shopButton.visible && this.tutorial === null && !this.inBanho;
    if (!button.visible) return;
    const missing = missingForHelp(this.wallet, 'troca');
    const armed = this.swapArmedUntil > 0 && missing === 0;
    this.paintPill(
      { back: this.swapBack, art: this.swapArt, icon: this.swapIcon, coin: this.swapCoin, name: this.swapLabel, price: this.swapPrice }, SWAP_BUTTON,
      armed ? 'Trocar?' : 'Trocar', missing === 0, missing > 0 ? `faltam ${fmt(missing)}` : fmt(HELP_PRICES.troca), armed,
    );
    button.alpha = missing > 0 ? 0.55 : 1;
  }

  /**
   * Redesenha a pilula da chuveirada: o preco; "faltam N", apagada, quando a carteira nao cobre; laranja com
   * "Cancelar" enquanto a mira esta ligada. Aparece e some junto com a da troca.
   */
  private refreshShower(): void {
    const button = this.showerButton;
    button.visible = this.shopButton.visible && this.tutorial === null && !this.inBanho;
    if (!button.visible) return;
    const missing = missingForHelp(this.wallet, 'chuveirada');
    const price = this.aiming ? null : missing > 0 ? `faltam ${fmt(missing)}` : fmt(HELP_PRICES.chuveirada);
    this.paintPill(
      { back: this.showerBack, art: this.showerArt, icon: this.showerIcon, coin: this.showerCoin, name: this.showerLabel, price: this.showerPrice }, SHOWER_BUTTON,
      this.aiming ? 'Cancelar' : 'Chuveirada', this.aiming || missing === 0, price, this.aiming,
    );
    button.alpha = missing > 0 && !this.aiming ? 0.55 : 1;
  }

  /**
   * Toque na pilula da chuveirada: sem saldo so avisa; com saldo liga a mira, e o toque seguinte no banho escolhe a
   * area. Com a mira ligada, o toque na pilula desiste. As laranjinhas so saem quando a area e aplicada.
   */
  private tapShower(): void {
    if (this.aiming) {
      this.sound('botao');
      this.cancelAim();
      return;
    }
    if (!this.helpsReady) return;
    const missing = missingForHelp(this.wallet, 'chuveirada');
    if (missing > 0) {
      this.refuse();
      this.popup(`Faltam ${fmt(missing)}`, this.showerButton.x, SHOWER_BUTTON.y - 12, 16, COLORS.ink);
      return;
    }
    if (this.precisaAvisoAjuda()) {
      this.avisoAjuda('chuveirada', () => this.ligarMira());
      return;
    }
    this.ligarMira();
  }

  /** Liga a mira da chuveirada: o toque seguinte no banho escolhe a area. */
  private ligarMira(): void {
    if (!this.helpsReady) return;
    this.aiming = true;
    this.sound('botao');
    this.setCaption(CAPTION_SHOWER);
    this.refreshShower();
    this.tweens.add(200, (p) => this.showerButton.scale.set(1 + 0.08 * Math.sin(Math.PI * p)));
  }

  /** Desliga a mira da chuveirada sem aplicar nada. */
  private cancelAim(): void {
    if (!this.aiming) return;
    this.aiming = false;
    this.aimDown = false;
    this.pointAim(null);
    this.setCaption('');
    this.refreshShower();
  }

  /** A casa do tabuleiro embaixo do ponteiro; null fora da moldura do banho. Na beira da moldura vale a casa mais perto. */
  private boardCell(e: FederatedPointerEvent): { col: number; row: number } | null {
    const p = this.root.toLocal(e.global);
    if (p.x < BOARD_FRAME.x || p.y < BOARD_FRAME.y || p.x > BOARD_FRAME.x + BOARD_FRAME.w || p.y > BOARD_FRAME.y + BOARD_FRAME.h) return null;
    const at = (v: number, origin: number) => clamp(Math.floor((v - origin + (STEP - CELL) / 2) / STEP), 0, SIZE - 1);
    return { col: at(p.x, GRID_X), row: at(p.y, GRID_Y) };
  }

  /**
   * Aponta a mira para a area em volta da casa dada (null: fora do banho). As capivaras de dentro se animam, como as
   * da fileira prestes a fechar.
   */
  private pointAim(cell: { col: number; row: number } | null): void {
    const area = cell ? showerArea(cell.col, cell.row) : null;
    const before = this.aim?.area ?? null;
    if (area?.col === before?.col && area?.row === before?.row) return;
    this.calmDown();
    this.aim = area ? { area, wet: this.game.canShower(area.col + 1, area.row + 1) } : null;
    if (area) {
      this.audio?.sfx.tick();
      for (let r = area.row; r < area.row + area.size; r++) {
        for (let c = area.col; c < area.col + area.size; c++) {
          const tile = this.tiles[r][c];
          if (!tile.visible) continue;
          tile.setPose('relax');
          tile.setExcited((c - area.col + r - area.row) * 0.7);
          this.excited.push(tile);
        }
      }
    }
    this.drawGhost();
  }

  /** Com a mira ligada, o dedo encostou: no banho, comeca a escolher a area; em outro lugar, desiste. */
  private pressAim(e: FederatedPointerEvent): void {
    const cell = this.boardCell(e);
    if (!cell) {
      this.cancelAim();
      return;
    }
    this.aimDown = true;
    this.pointAim(cell);
  }

  /**
   * Com a mira ligada, o dedo saiu: sobre uma area com capivara, a chuveirada e aplicada; sobre uma area vazia nada
   * acontece e a mira continua; fora do banho, desiste.
   */
  private releaseAim(e: FederatedPointerEvent | null): void {
    if (!this.aimDown) return;
    this.aimDown = false;
    const cell = e ? this.boardCell(e) : null;
    if (!cell) {
      this.cancelAim();
      return;
    }
    this.pointAim(cell);
    if (!this.aim?.wet) {
      this.sound('invalido');
      // o dedo foi embora e a mira some; o ponteiro do mouse continua ali, e ela fica
      if (e?.pointerType !== 'mouse') this.pointAim(null);
      return;
    }
    this.applyShower(this.aim.area);
  }

  /**
   * A chuveirada cai na area escolhida: as laranjinhas saem da carteira, a agua cai, as capivaras da area saltam do
   * banho e a partida segue com o combo como estava.
   */
  private applyShower(area: Area): void {
    const pay = payHelp(this.wallet, 'chuveirada');
    const result = pay.paid ? this.game.shower(area.col + 1, area.row + 1) : null;
    this.cancelAim();
    if (!result) return;
    this.marcarAjuda();
    this.spend(pay.wallet, HELP_PRICES.chuveirada);
    this.medicao.registrar('compra', { item: 'chuveirada', preco: HELP_PRICES.chuveirada });
    this.syncBoard();
    this.lightArea(area);
    this.rain(area);
    const middle = (area.size - 1) / 2;
    this.popCleared(result.cleared, result.lines, result.orangesGained, { col: area.col + middle, row: area.row + middle });
    this.sound('respingo');
    this.audio?.sfx.clear(1, CLEAR_DELAY_MS / 1000);
    this.sound('capi_suspiro', CLEAR_DELAY_MS);
    this.later(CLEAR_DELAY_MS, () => this.buzz(HAPTIC.clear(1)));
    this.scared = occupancy(this.game.board) > SCARED_OCCUPANCY;
    this.save();
    this.refreshHud();
  }

  /** A agua da chuveirada: gotas que caem de cima sobre a area ate o instante em que as capivaras saltam. */
  private rain(area: Area): void {
    const side = STEP * (area.size - 1) + CELL;
    for (let i = 0; i < 30; i++) {
      const size = 0.55 + Math.random() * 0.5;
      this.sparks.spawn('drop', {
        x: cellX(area.col) + Math.random() * side,
        y: cellY(area.row) - 70 + Math.random() * 50,
        vx: 0, vy: 330 + Math.random() * 120, gravity: 500,
        life: 250 + Math.random() * 120, delay: Math.random() * (CLEAR_DELAY_MS - 120),
        scale: [size, size * 0.8], fadeFrom: 0.8,
      });
    }
  }

  /** Desiste da troca de bandeja que esperava o segundo toque. */
  private disarmSwap(): void {
    if (this.swapArmedUntil === 0) return;
    this.swapArmedUntil = 0;
    this.refreshSwap();
  }

  /** Toque na pilula da troca: sem saldo so avisa; com saldo, o primeiro toque pede confirmacao e o segundo troca. */
  private tapSwap(): void {
    if (!this.swapReady) return;
    const missing = missingForHelp(this.wallet, 'troca');
    if (missing > 0) {
      this.refuse();
      this.popup(`Faltam ${fmt(missing)}`, this.swapButton.x, SWAP_BUTTON.y - 12, 16, COLORS.ink);
      return;
    }
    // a primeira ajuda de uma partida que vale para o ranking: o aviso faz as vezes da confirmacao
    if (this.precisaAvisoAjuda()) {
      this.avisoAjuda('troca', () => this.trocarBandeja());
      return;
    }
    if (this.swapArmedUntil === 0) {
      this.swapArmedUntil = this.time + SWAP_CONFIRM_MS;
      this.sound('botao');
      this.refreshSwap();
      this.tweens.add(200, (p) => this.swapButton.scale.set(1 + 0.08 * Math.sin(Math.PI * p)));
      return;
    }
    this.trocarBandeja();
  }

  /** A troca de bandeja confirmada: paga, troca as pecas e tira a partida do ranking. */
  private trocarBandeja(): void {
    this.swapArmedUntil = 0;
    const pay = payHelp(this.wallet, 'troca');
    if (!pay.paid || !this.game.swapTray()) {
      this.refreshSwap();
      return;
    }
    this.marcarAjuda();
    this.spend(pay.wallet, HELP_PRICES.troca);
    this.medicao.registrar('compra', { item: 'troca', preco: HELP_PRICES.troca });
    // as pecas antigas afundam na agua da bandeja e as novas sobem no lugar
    this.trayViews.forEach((view, i) => {
      if (!view) return;
      this.trayViews[i] = null;
      const s0 = view.scale.x;
      this.tweens.add(140, (p) => view.scale.set(s0 * (1 - ease.in(p))), { alive: () => !view.destroyed, done: () => view.destroy({ children: true }) });
    });
    for (const [x, y] of TRAY_CENTERS) this.splash(x, y + 8, 6);
    this.sound('respingo');
    this.buzz(HAPTIC.place);
    this.fillTray(true);
    this.save();
    this.refreshHud();
  }

  /**
   * Toque no "Reviver" do painel de fim de partida. Sem saldo, so balanca; com saldo, as 2 fileiras ou colunas mais
   * cheias saem do tabuleiro, a bandeja vem com 3 pecas que cabem e a partida continua.
   */
  private tapRevive(button: Container): void {
    const pay = payHelp(this.wallet, 'reviver');
    if (!pay.paid) {
      this.refuse();
      const x0 = button.x;
      this.tweens.add(380, (p) => (button.x = x0 + 5 * Math.sin(p * Math.PI * 6) * (1 - p)), { alive: () => !button.destroyed });
      return;
    }
    // os pontos ja contam no ranking (a partida foi enviada ou esta na fila): o reviver pergunta antes
    if (this.rankingFim?.seed === this.game.seed && this.rankingFim.conta && !this.game.revived) {
      this.sound('botao');
      this.confirmacao(textoReviver(this.game.score), 'Reviver', false, () => this.reviverAgora(), () => this.showGameOver());
      return;
    }
    this.reviverAgora();
  }

  /** O reviver de fato: paga, limpa as mais cheias e continua; a continuacao nao vale para o ranking. */
  private reviverAgora(): void {
    const pay = payHelp(this.wallet, 'reviver');
    if (!pay.paid) return;
    const result = this.game.revive();
    if (!result) return;
    this.marcarAjuda();
    this.painelAberto = null;
    this.festaView?.pular();
    this.closeOverlay();
    this.wake();
    this.spend(pay.wallet, HELP_PRICES.reviver);
    this.medicao.registrar('reviver_aceito', { partida: this.matchId, forma: 'laranjinhas' });
    this.medicao.registrar('compra', { item: 'reviver', preco: HELP_PRICES.reviver });
    this.syncBoard();
    this.popCleared(result.cleared, result.lines, result.orangesGained, BOARD_CENTER);
    this.audio?.sfx.clear(1, CLEAR_DELAY_MS / 1000);
    this.sound('respingo', CLEAR_DELAY_MS);
    this.sound('capi_suspiro', CLEAR_DELAY_MS);
    this.later(CLEAR_DELAY_MS, () => {
      this.buzz(HAPTIC.clear(2));
      this.shake = { start: this.time, duration: 420, amp: shakeAmp(2) };
      this.tweens.add(300, (p) => (this.flash.alpha = 0.38 * (1 - ease.out(p))));
      this.bigWord('De volta!');
    });
    this.scared = occupancy(this.game.board) > SCARED_OCCUPANCY;
    this.fillTray(true);
    this.save();
    this.refreshHud();
  }

  /** Uma laranja voa ate o contador; `amount` e quantas laranjinhas ela vale (o amigo repetido vale varias de uma vez). */
  private flyOrange(x: number, y: number, delay: number, amount = 1): void {
    const o = new Graphics();
    o.circle(0, 0, amount > 1 ? 9 : 6).fill(COLORS.orange);
    o.position.set(x, y);
    o.visible = false;
    this.fxLayer.addChild(o);
    const tx = ORANGE_COUNTER.x + 18;
    const ty = ORANGE_COUNTER.y + 16;
    this.tweens.add(520, (p) => {
      o.visible = true;
      const k = ease.in(p);
      o.position.set(x + (tx - x) * k, y + (ty - y) * k - 30 * Math.sin(Math.PI * p));
    }, {
      delay,
      done: () => {
        o.destroy();
        this.orangesFlying = Math.max(0, this.orangesFlying - amount);
        this.refreshHud();
        this.sound('laranjinha');
        this.tweens.add(180, (p) => this.orangeText.scale.set(1 + 0.35 * Math.sin(Math.PI * p)));
      },
    });
  }

  /** Pontos da jogada: estouram acima da peca, sobem e somem. Com contorno claro, para ler sobre agua e capivara. */
  private popup(text: string, x: number, y: number, size: number, color: number, life = 850): void {
    const t = label(text, size, color, '700');
    t.style.stroke = { color: color === COLORS.ink ? COLORS.white : COLORS.ink, width: size >= 22 ? 5 : 3.5, join: 'round' };
    // o texto inteiro fica dentro da tela, mesmo o aviso comprido de amigo novo perto da borda
    const half = Math.max(44, t.width / 2 + 8);
    t.position.set(Math.min(W - half, Math.max(half, x)), y);
    t.scale.set(0);
    this.fxLayer.addChild(t);
    this.tweens.add(life, (p) => {
      t.scale.set(p < 0.22 ? ease.backOut(p / 0.22) : 1);
      t.y = y - 30 * ease.out(p);
      t.alpha = p < 0.65 ? 1 : 1 - (p - 0.65) / 0.35;
    }, { alive: () => !t.destroyed, done: () => t.destroy() });
  }

  private showCombo(text: string): void {
    this.comboText.text = text;
    this.tweens.add(1300, (p) => {
      this.comboText.alpha = p < 0.75 ? 1 : 1 - (p - 0.75) / 0.25;
      this.comboText.scale.set(1 + 0.25 * Math.max(0, 1 - p * 5));
    });
  }

  // ---------- fim de partida ----------

  private showGameOver(): void {
    if (this.inBanho) {
      this.showBanhoEnd();
      return;
    }
    this.closeOverlay();
    // a primeira partida acabou: o album e a loja passam a aparecer
    this.unlockAlbum();
    this.unlockShop();
    // o reviver so e oferecido quando o jogo consegue garantir as 3 pecas que cabem, 1 vez por partida
    const offer = this.game.canRevive();
    const missing = missingForHelp(this.wallet, 'reviver');
    // recarregar com o painel aberto mostra o reviver de novo: o evento sai uma vez por partida
    if (offer) this.medicao.registrarUmaVez('reviver_oferecido', this.matchId, { partida: this.matchId, forma: 'laranjinhas', falta: missing });
    // com o reviver o painel cresce para cima: "Jogar de novo" fica sempre no mesmo lugar
    const up = offer ? 76 : 0;
    // o convite para o Banho do Dia, embaixo do "Jogar de novo", enquanto o de hoje nao foi jogado ate o fim
    const invite = this.banhoInvite();
    const down = invite ? 58 : 0;
    // a linha do ranking e o "Ver ranking" tambem fazem o painel crescer para cima
    const ranking = this.linhaRanking();
    const rk = ranking !== null ? RANKING_LINES : 0;
    const top = up + rk;
    const dim = new Graphics();
    dim.rect(0, 0, W, H).fill({ color: 0x1d2a30, alpha: 0.6 });
    dim.eventMode = 'static';
    const panel = new Graphics();
    panel.roundRect(45, 278 - top, 300, 262 + top + down, 24).fill(COLORS.white);
    panel.eventMode = 'none';
    const title = label('Fim do banho', 24, COLORS.ink, '700');
    title.position.set(195, 320 - top);
    const score = label(fmt(this.game.score), 44, COLORS.ink, '700');
    score.position.set(195, 373 - top);
    const best = label(this.isRecord() ? 'Novo recorde!' : `Recorde ${fmt(this.record)}`, 15, COLORS.inkSoft);
    best.position.set(195, 411 - top);
    // as laranjinhas desta partida, que ja estao na carteira
    const earned = label(`+${fmt(this.game.oranges)} nesta partida`, 15, COLORS.ink, '700');
    earned.position.set(195 + 11, 439 - top);
    const earnedIcon = this.icon('laranjinha', 17);
    earnedIcon.position.set(earned.x - earned.width / 2 - 13, 439 - top);
    // com o reviver ao alcance da carteira ele e o botao cheio, e "Jogar de novo" fica so com o contorno
    const primaryRevive = offer && missing === 0;
    const button = new Graphics();
    button.roundRect(95, 468, 200, 48, 24).fill(primaryRevive ? COLORS.white : COLORS.orange);
    if (primaryRevive) button.stroke({ width: 2, color: COLORS.inkSoft });
    button.eventMode = 'static';
    button.cursor = 'pointer';
    button.on('pointertap', () => {
      this.sound('botao');
      this.newGame();
    });
    const buttonText = label('Jogar de novo', 18, primaryRevive ? COLORS.ink : COLORS.white, '700');
    buttonText.position.set(195, 492);
    this.overlay.addChild(dim, panel, title, score, best, earned, earnedIcon, button, buttonText);
    if (ranking !== null) this.overlay.addChild(...this.blocoRanking(ranking, 470 - top));
    if (offer) this.overlay.addChild(this.reviveButton(missing), this.reviveNote());
    if (invite) this.overlay.addChild(...invite);
    this.overlay.alpha = 0;
    this.tweens.add(220, (p) => (this.overlay.alpha = p));
    this.painelNaTela = this.painelAberto;
    const pendente = this.festaPendente;
    if (pendente && pendente.painel === this.painelAberto) this.festaComPainel(pendente.painel, pendente.partida);
  }

  /**
   * O botao "Reviver" do painel de fim de partida, com o preco em laranjinhas. Com a carteira curta ele fica
   * apagado e diz quanto falta.
   */
  private reviveButton(missing: number): Container {
    const button = new Container();
    button.position.set(195, 414);
    const can = missing === 0;
    const ink = can ? COLORS.white : COLORS.ink;
    const back = new Graphics();
    back.roundRect(-100, -24, 200, 48, 24).fill(can ? COLORS.orange : COLORS.white);
    if (!can) back.stroke({ width: 2, color: COLORS.inkSoft });
    const name = label('Reviver', 18, ink, '700');
    name.anchor.set(0, 0.5);
    const price = label(can ? fmt(HELP_PRICES.reviver) : `faltam ${fmt(missing)}`, 15, ink, '700');
    price.anchor.set(0, 0.5);
    // o coracao do reviver antes do nome; a laranjinha antes do preco, num disco branco no botao laranja
    let x = -(22 + 6 + name.width + 14 + 18 + 5 + price.width) / 2;
    const heart = this.icon('reviver', 22);
    heart.position.set(x + 11, 0);
    x += 22 + 6;
    name.position.set(x, 0);
    x += name.width + 14;
    const art = new Graphics();
    if (can) art.circle(x + 9, 0, 10.5).fill(COLORS.white);
    const orange = this.icon('laranjinha', 18);
    orange.position.set(x + 9, 0);
    x += 23;
    price.position.set(x, 0);
    button.addChild(back, art, heart, name, orange, price);
    button.alpha = can ? 1 : 0.6;
    button.eventMode = 'static';
    button.cursor = 'pointer';
    button.hitArea = new Rectangle(-100, -24, 200, 48);
    button.on('pointertap', () => this.tapRevive(button));
    return button;
  }

  /** A linha que diz o que o reviver faz, embaixo do botao dele. */
  private reviveNote(): Text {
    const note = label('Limpa 2 linhas e troca as peças', 12, COLORS.inkSoft);
    note.position.set(195, 450);
    return note;
  }

  /** A partida bateu o recorde (vale tambem a primeira partida com pontos). */
  private isRecord(): boolean {
    if (this.inBanho) return this.game.score > this.banhoBestBefore;
    return this.game.score >= this.record && this.game.score > 0;
  }

  /** Painel de configuracoes: as chaves Musica e Efeitos, independentes, e o recomecar partida. (O bando e escolhido na loja.) */
  private showSettings(): void {
    if (this.overlay.children.length > 0) return;
    this.sound('botao');
    const dim = new Graphics();
    dim.rect(0, 0, W, H).fill({ color: 0x1d2a30, alpha: 0.6 });
    dim.eventMode = 'static';
    // com o servidor ha a terceira chave, "Dados de uso": o painel cresce uma linha, metade para cima e metade para baixo
    const medicao = this.medicao.disponivel;
    const grow = medicao ? 28 : 0;
    const panel = new Graphics();
    panel.roundRect(45, 262 - grow, 300, 320 + 2 * grow, 24).fill(COLORS.white);
    panel.eventMode = 'none';
    const title = label('Configurações', 24, COLORS.ink, '700');
    title.position.set(195, 304 - grow);
    // o logo do ChatGPT por cima do painel
    const logo = new Sprite(this.tex['logo']);
    logo.anchor.set(0.5, 1);
    logo.scale.set(230 / logo.texture.width);
    logo.position.set(195, 262 - grow + 14);
    logo.eventMode = 'none';
    this.overlay.addChild(dim, panel, logo, title);

    const audio = this.audio;
    const switches: [string, () => boolean, (on: boolean) => void][] = audio
      ? [
          ['Música', () => audio.music.enabled, (on) => audio.music.setEnabled(on)],
          ['Efeitos', () => audio.sfx.enabled, (on) => audio.sfx.setEnabled(on)],
        ]
      : [];
    if (medicao) switches.push(['Dados de uso', () => this.medicao.ligada, (on) => this.medicao.setLigada(on)]);
    switches.forEach(([name, isOn, set], i) => {
      const y = 360 - grow + i * 56;
      const text = label(name, 18, COLORS.ink, '700');
      text.anchor.set(0, 0.5);
      text.position.set(75, y);
      const art = SWITCH_ICONS[name];
      if (art) {
        text.x = 105;
        const icon = this.icon(art, 24);
        icon.position.set(87, y);
        this.overlay.addChild(icon);
      }
      // a chave: trilho laranja com o botao a direita quando ligada, cinza com o botao a esquerda quando desligada
      const toggle = new Graphics();
      const draw = () => {
        const on = isOn();
        toggle.clear();
        toggle.roundRect(263, y - 15, 52, 30, 15).fill(on ? COLORS.orange : 0xcfc4b4);
        toggle.circle(on ? 300 : 278, y, 12).fill(COLORS.white);
      };
      draw();
      toggle.eventMode = 'static';
      toggle.cursor = 'pointer';
      toggle.hitArea = new Rectangle(60, y - 26, 270, 52);
      toggle.on('pointertap', () => {
        set(!isOn());
        draw();
        // depois da troca: ligar os efeitos ja se ouve, desligar fica em silencio
        this.sound('botao');
      });
      this.overlay.addChild(text, toggle);
    });

    // no Banho do Dia nao ha recomecar: e 1 tentativa por dia
    const restart = new Graphics();
    restart.roundRect(95, 456 + grow, 200, 44, 22).fill(COLORS.white).stroke({ width: 2, color: COLORS.inkSoft });
    restart.eventMode = 'static';
    restart.cursor = 'pointer';
    restart.on('pointertap', () => {
      this.sound('botao');
      this.newGame();
    });
    const restartText = label('Recomeçar partida', 16, COLORS.ink, '700');
    restartText.position.set(195, 478 + grow);
    restart.visible = restartText.visible = !this.inBanho;

    const close = new Graphics();
    close.roundRect(95, 514 + grow, 200, 48, 24).fill(COLORS.orange);
    close.eventMode = 'static';
    close.cursor = 'pointer';
    this.backClosable = true;
    close.on('pointertap', () => {
      this.sound('botao');
      this.closeOverlay();
    });
    const closeText = label('Fechar', 18, COLORS.white, '700');
    closeText.position.set(195, 538 + grow);

    this.overlay.addChild(restart, restartText, close, closeText, this.buttonIcon('fechar', closeText));

    // no jogo publicado e no app, a versao em letra pequena no rodape: mostra que um deploy novo chegou e o testador
    // a cita ao relatar um erro (ver ui/versao.ts)
    if (import.meta.env.MODE === 'publicado' || import.meta.env.MODE === 'app') {
      const version = label(`versão ${import.meta.env.VITE_VERSAO as string}`, 11, COLORS.inkSoft, '600');
      version.position.set(195, 572 + grow);
      this.overlay.addChild(version);
    }

    this.overlay.alpha = 0;
    this.tweens.add(200, (p) => (this.overlay.alpha = p));
  }

  /** Painel "Como jogar": a regra em tres frases, com um antes e depois da limpeza. */
  private showHelp(): void {
    if (this.overlay.children.length > 0) return;
    this.sound('botao');
    const dim = new Graphics();
    dim.rect(0, 0, W, H).fill({ color: 0x1d2a30, alpha: 0.6 });
    dim.eventMode = 'static';
    const panel = new Graphics();
    panel.roundRect(30, 214, 330, 452, 24).fill(COLORS.white);
    panel.eventMode = 'none';
    const title = label('Como jogar', 24, COLORS.ink, '700');
    title.position.set(195, 252);

    // antes e depois: a linha cheia some, as capivaras de cima ficam no lugar
    const art = new Graphics();
    art.eventMode = 'none';
    const mini = (ox: number, bottomFull: boolean) => {
      for (let r = 0; r < 3; r++) {
        for (let c = 0; c < 4; c++) {
          const x = ox + c * 26;
          const y = 286 + r * 26;
          art.roundRect(x, y, 24, 24, 5).fill(r === 2 && bottomFull ? 0xfff3b0 : 0x8ed1e6);
          const capy = (r === 2 && bottomFull) || (r === 1 && (c === 1 || c === 2)) || (r === 0 && c === 2);
          if (capy) art.circle(x + 12, y + 13, 8).fill(0xb57e48);
        }
      }
    };
    mini(66, true);
    mini(222, false);
    const arrow = label('→', 26, COLORS.inkSoft, '700');
    arrow.position.set(195, 324);

    const lines = [
      'Arraste as peças para o tabuleiro.',
      'Linha ou coluna cheia some. O resto fica onde está: nada desce.',
      'A partida acaba quando nenhuma peça cabe.',
    ].map((text, i) => {
      const t = paragraph(text, 15, COLORS.ink, 280, '600');
      t.position.set(195, 400 + i * 56);
      return t;
    });

    const button = new Graphics();
    button.roundRect(95, 562, 200, 48, 24).fill(COLORS.orange);
    button.eventMode = 'static';
    button.cursor = 'pointer';
    this.backClosable = true;
    button.on('pointertap', () => {
      this.sound('botao');
      this.closeOverlay();
    });
    const buttonText = label('Entendi', 18, COLORS.white, '700');
    buttonText.position.set(195, 586);

    // recomeca com a partida de estreia, para rever a jogada guiada
    const replayZone = new Graphics();
    replayZone.roundRect(75, 620, 240, 36, 18).fill({ color: COLORS.white, alpha: 0.001 });
    replayZone.eventMode = 'static';
    replayZone.cursor = 'pointer';
    replayZone.on('pointertap', () => {
      this.sound('botao');
      this.newGame(true);
    });
    const replayText = label('Ver a jogada guiada', 15, COLORS.inkSoft, '700');
    replayText.position.set(195, 638);

    this.overlay.addChild(dim, panel, title, art, arrow, ...lines, button, buttonText, replayZone, replayText);
    this.overlay.alpha = 0;
    this.tweens.add(200, (p) => (this.overlay.alpha = p));
  }

  /**
   * O botao voltar do Android: fecha o painel aberto como o botao dele que so o fecha, e devolve true. Sem painel, ou
   * com um que so sai por uma escolha (o fim da partida, por exemplo), devolve false.
   */
  get podeVoltar(): boolean {
    return this.backClosable || this.festaView?.emAndamento === true;
  }

  voltar(): boolean {
    if (this.festaView?.emAndamento) {
      this.festaView.pular();
      return true;
    }
    if (!this.backClosable) return false;
    this.sound('botao');
    this.closeOverlay();
    return true;
  }

  // ---------- ranking do Classico ----------

  /** A partida na tela vale para o ranking e o aviso da primeira ajuda ainda nao foi aceito nela. */
  private precisaAvisoAjuda(): boolean {
    if (!SERVER || this.avisoAjudaAceito || this.inBanho || this.game.over) return false;
    const registro = lerRegistro(storageGet(REGISTRO_KEY));
    return registro !== null && registro.seed === this.game.seed && registro.vale;
  }

  /** "Esta partida sai do ranking. Usar a ajuda?": "Usar" segue para a ajuda; "Cancelar" volta a partida. */
  private avisoAjuda(item: 'troca' | 'chuveirada', usar: () => void): void {
    if (this.overlay.children.length > 0) return;
    this.sound('botao');
    this.confirmacao(TEXTOS_RANKING.aviso, TEXTOS_RANKING.usar, true, () => {
      this.closeOverlay();
      this.avisoAjudaAceito = true;
      this.medicao.registrar('ajuda_aviso', { item, aceito: true });
      usar();
    }, () => {
      this.closeOverlay();
      this.medicao.registrar('ajuda_aviso', { item, aceito: false });
    });
  }

  /** Um painel de pergunta: o texto, o botao cheio do "sim" e o "Cancelar". `voltaFecha`: o voltar do Android fecha. */
  private confirmacao(texto: string, sim: string, voltaFecha: boolean, aoSim: () => void, aoNao: () => void): void {
    this.closeOverlay();
    const y = 280;
    const dim = new Graphics();
    dim.rect(0, 0, W, H).fill({ color: 0x1d2a30, alpha: 0.6 });
    dim.eventMode = 'static';
    const panel = new Graphics();
    panel.roundRect(45, y, 300, 270, 24).fill(COLORS.white);
    panel.eventMode = 'none';
    const pergunta = paragraph(texto, 17, COLORS.ink, 256, '700');
    pergunta.position.set(195, y + 75);
    this.overlay.addChild(dim, panel, pergunta, ...this.panelButton(y + 150, sim, true, aoSim), ...this.panelButton(y + 206, TEXTOS_RANKING.cancelar, false, aoNao));
    this.backClosable = voltaFecha;
    this.overlay.alpha = 0;
    this.tweens.add(200, (p) => (this.overlay.alpha = p));
  }

  /** Uma ajuda foi aplicada: a partida na tela deixa de valer para o ranking (e isso fica guardado). */
  private marcarAjuda(): void {
    const registro = lerRegistro(storageGet(REGISTRO_KEY));
    if (!registro || registro.seed !== this.game.seed || !registro.vale) return;
    storageSet(REGISTRO_KEY, JSON.stringify({ ...registro, vale: false }));
  }

  /**
   * Uma partida do Classico comecou agora: ela vale para o ranking, com a impressao do nucleo de agora. A estreia e o
   * "Como jogar" apagam o registro: nao dao linha de ranking nem aviso. A partida retomada nao passa por aqui.
   */
  private registrarPartidaNova(): void {
    if (!SERVER || this.game.mode !== 'classico') return;
    if (this.tutorial !== null) {
      storageSet(REGISTRO_KEY, null);
      return;
    }
    const registro: RegistroDaPartida = { seed: this.game.seed, nucleo: import.meta.env.VITE_NUCLEO as string, vale: true };
    storageSet(REGISTRO_KEY, JSON.stringify(registro));
  }

  /** A partida do Classico acabou: o painel dela vai abrir, e, se ela vale, entra na fila do ranking. */
  private entrarNoRanking(): void {
    if (!SERVER || this.inBanho) return;
    this.painelAberto = { seed: this.game.seed, revivida: this.game.revived };
    const registro = lerRegistro(storageGet(REGISTRO_KEY));
    if (!registro || !valeParaRanking(registro, this.game)) return;
    const envio: EnvioRanking = {
      seed: this.game.seed, moves: this.game.moves.map((m) => ({ ...m })), pontos: this.game.score, nucleo: registro.nucleo, fim: Date.now(), tentativas: 0,
    };
    storageSet(FILA_KEY, JSON.stringify(enfileirar(lerFila(storageGet(FILA_KEY)), envio)));
    this.rankingFim = { seed: envio.seed, texto: 'Enviando ao ranking…', conta: true };
    // as poses da festa vem antes da resposta: assim ela toca sem esperar o download
    void loadFestaTextures().catch(() => undefined);
  }

  /**
   * Manda a fila do ranking, uma partida por vez, da mais antiga para a mais nova. As que vencem, mudaram de nucleo
   * ou passam do teto saem antes, com aviso e evento (a vencida so com evento, e so se ja foi tentada). No app, a
   * fila espera enquanto o site tiver outro nucleo. Sem rede, para e tenta de novo depois.
   */
  private syncRanking(): void {
    if (!SERVER || this.rankingBusy) return;
    const nucleo = import.meta.env.VITE_NUCLEO as string;
    const { envio, fila, descartes } = proximoEnvio(lerFila(storageGet(FILA_KEY)), Date.now(), nucleo);
    if (descartes.length > 0) storageSet(FILA_KEY, JSON.stringify(fila));
    for (const d of descartes) this.descartarRanking(d.envio, d.motivo);
    if (!envio) return;
    this.rankingBusy = true;
    const server = SERVER;
    const fetcher = (url: string, init?: RequestInit) => window.fetch(url, init);
    const allowed = import.meta.env.MODE === 'app' ? conferirNucleo(server, nucleo, fetcher) : Promise.resolve(true);
    void allowed.then((ok) => {
      if (!ok) {
        this.rankingBusy = false;
        this.avisarQuemEspera(TEXTOS_RANKING.atualize);
        return;
      }
      void enviarRanking(server, this.playerId(), envio, fetcher).then((outcome) => this.respostaRanking(envio, outcome));
    });
  }

  /** A resposta de um envio do ranking: a posicao, a recusa ou "sem rede". Depois, a proxima da fila. */
  private respostaRanking(envio: EnvioRanking, outcome: RankingOutcome): void {
    this.rankingBusy = false;
    if (outcome.kind === 'offline') {
      const fila = lerFila(storageGet(FILA_KEY)).map((e) => (e.seed === envio.seed ? { ...e, tentativas: e.tentativas + 1 } : e));
      storageSet(FILA_KEY, JSON.stringify(fila));
      this.avisarQuemEspera(TEXTOS_RANKING.semRede);
      return;
    }
    storageSet(FILA_KEY, JSON.stringify(lerFila(storageGet(FILA_KEY)).filter((e) => e.seed !== envio.seed)));
    if (outcome.kind === 'refused') {
      this.descartarRanking(envio, outcome.error);
    } else {
      const r = outcome.resposta;
      const partida = partidaId('classico', envio.seed, null);
      storageSet(APELIDO_KEY, r.apelido);
      this.medicao.registrar('ranking_posicao', { partida, pontos: r.pontos, semana: r.semana.posicao, ano: r.ano.posicao });
      this.mostrarLinhaRanking(envio.seed, textoPosicao(r.semana.posicao), true);
      if (festejar(r, envio, this.painelAberto)) this.festa?.(partida);
    }
    this.syncRanking();
  }

  /**
   * Toca a festa do 1o lugar da semana sobre o painel de fim de `partida`. Se as poses nao carregarem (sem rede), nao
   * ha festa: a posicao ja esta no painel. Se o painel fechar enquanto elas carregam, tambem nao.
   */
  private tocarFesta(partida: string): void {
    const painel = this.painelAberto;
    if (painel === null) return;
    void loadFestaTextures().then(
      () => {
        if (this.painelAberto !== painel) return;
        // a resposta pode chegar antes do painel abrir: a festa espera por ele
        if (this.painelNaTela !== painel) this.festaPendente = { painel, partida };
        else this.festaComPainel(painel, partida);
      },
      () => undefined,
    );
  }

  /** A festa sobre o painel de fim que ja esta na tela. */
  private festaComPainel(painel: { seed: number }, partida: string): void {
    this.festaPendente = null;
    void loadFestaTextures().then((tex) => {
      this.medicao.registrar('festa', { partida });
      this.festaAgora(tex, painel.seed);
    });
  }

  /** A festa na tela, ja com as poses carregadas. */
  private festaAgora(tex: Textures, seed: number): void {
    if (!this.festaView) {
      this.festaView = new FestaView({ A: tex.festa_a, B: tex.festa_b, C: tex.festa_c }, FESTA_MEDIDAS);
      this.root.addChild(this.festaView);
    }
    // uma festa por vez: a anterior acaba (e devolve a musica) antes da nova
    this.festaView.pular();
    // a musica da vitoria (4 s, segue a chave Efeitos) por cima do chorinho, que abaixa e volta no fim; se o jogador
    // pular a festa, ela some numa rampa curta
    this.audio?.music.setDucked(true);
    this.audio?.sfx.play('festa', { paravel: true });
    this.festaView.tocar(createRng((seed ^ Date.now()) >>> 0), () => {
      this.audio?.sfx.parar('festa', 0.25);
      this.audio?.music.setDucked(false);
    });
  }

  /** So no `npm run dev`: toca a festa por cima do que estiver na tela, para conferir (atalho em main.ts). */
  conferirFesta(): Promise<void> {
    return loadFestaTextures().then((tex) => this.festaAgora(tex, this.game.seed));
  }

  /** Uma partida que ficou fora do ranking: evento e aviso (a vencida, so o evento, e so se ja tinha sido tentada). */
  private descartarRanking(envio: EnvioRanking, motivo: string): void {
    const partida = partidaId('classico', envio.seed, null);
    if (motivo === 'vencida') {
      if (envio.tentativas > 0) this.medicao.registrar('ranking_recusa', { partida, motivo });
      return;
    }
    this.medicao.registrar('ranking_recusa', { partida, motivo });
    const texto = mensagemDaRecusa(motivo);
    storageSet(AVISO_KEY, texto);
    this.mostrarLinhaRanking(envio.seed, texto, motivo === 'repetida');
  }

  /**
   * A fila parou (sem rede, ou o app precisa ser atualizado): a partida do painel, se ainda espera na fila, diz isso,
   * mesmo quando a tentativa foi de outra partida, mais antiga.
   */
  private avisarQuemEspera(texto: string): void {
    const fim = this.rankingFim;
    if (fim && naFila(lerFila(storageGet(FILA_KEY)), fim.seed)) this.mostrarLinhaRanking(fim.seed, texto, true);
  }

  /** O que o painel de fim diz do ranking da partida `seed` (so a que acabou por ultimo tem linha no painel). */
  private mostrarLinhaRanking(seed: number, texto: string, conta: boolean): void {
    if (this.rankingFim?.seed !== seed) return;
    this.rankingFim = { seed, texto, conta };
    if (this.rankingTexto && this.painelAberto?.seed === seed && !this.game.revived) this.rankingTexto.text = texto;
  }

  /**
   * A linha do ranking no painel de fim do Classico: a posicao (ou o envio, a recusa, o sem rede), ou "Partida com
   * ajuda" quando uma ajuda foi usada (a continuacao do reviver tambem). Null sem servidor e na estreia ou no "Como
   * jogar", que nao tem registro.
   */
  private linhaRanking(): string | null {
    if (!SERVER || this.inBanho || this.game.mode !== 'classico') return null;
    if (this.game.revived) return TEXTOS_RANKING.comAjuda;
    if (this.rankingFim?.seed === this.game.seed) return this.rankingFim.texto;
    const registro = lerRegistro(storageGet(REGISTRO_KEY));
    return registro?.seed === this.game.seed && !registro.vale ? TEXTOS_RANKING.comAjuda : null;
  }

  /** A linha do ranking e o botao "Ver ranking" do painel de fim, a partir de `y` (o centro da linha). */
  private blocoRanking(texto: string, y: number): (Graphics | Text)[] {
    const linha = paragraph(texto, 14, COLORS.ink, 264, '700');
    linha.position.set(195, y);
    this.rankingTexto = linha;
    const ver = new Graphics();
    ver.roundRect(115, y + 22, 160, 36, 18).fill(COLORS.white).stroke({ width: 2, color: COLORS.inkSoft });
    ver.eventMode = 'static';
    ver.cursor = 'pointer';
    ver.on('pointertap', () => {
      this.sound('botao');
      this.abrirRanking('semana');
    });
    const verTexto = label(TEXTOS_RANKING.verRanking, 15, COLORS.ink, '700');
    verTexto.position.set(195, y + 40);
    return [linha, ver, verTexto];
  }

  /** Toque na taca do topo: abre o ranking na aba Semana. */
  private tocarTaca(): void {
    if (this.overlay.children.length > 0 || this.drag) return;
    this.sound('botao');
    this.abrirRanking('semana');
  }

  /**
   * Abre (ou atualiza) a tela do ranking na aba: mostra "carregando" e busca o top. O aviso guardado aparece uma vez.
   * Cada aba aberta registra `ranking_aberto`; o "Tentar de novo" nao (`registrar` falso).
   */
  private abrirRanking(aba: Aba, registrar = true): void {
    const screen = this.rankingScreen;
    if (!SERVER || !screen) return;
    this.rankingAba = aba;
    const pedido = ++this.rankingPedido;
    const aviso = storageGet(AVISO_KEY);
    if (aviso !== null) storageSet(AVISO_KEY, null);
    const estado = { aba, carregando: true, semConexao: false, top: null, apelido: storageGet(APELIDO_KEY), aviso };
    screen.mostrar(estado);
    if (registrar) this.medicao.registrar('ranking_aberto', { aba });
    void buscarTop(SERVER, aba, this.playerId(), (url, init) => window.fetch(url, init)).then((r) => {
      if (pedido !== this.rankingPedido || !screen.isOpen) return;
      if (r.kind === 'ok' && r.top.apelido !== null) storageSet(APELIDO_KEY, r.top.apelido);
      screen.mostrar({ ...estado, carregando: false, semConexao: r.kind === 'offline', top: r.kind === 'ok' ? r.top : null });
    });
  }

  private closeOverlay(): void {
    this.bandPanel = null;
    this.rankingTexto = null;
    this.backClosable = false;
    this.overlay.removeChildren().forEach((c) => c.destroy({ children: true }));
  }

  /**
   * Comeca outra partida do Classico. Com `guided`, comeca pela partida de estreia com a jogada guiada. Chamada no
   * meio de um Banho do Dia ("Ver a jogada guiada"), sai dele: o Banho ja esta guardado e continua depois.
   */
  /** O codigo da partida na tela, para os eventos da medicao. */
  private get matchId(): string {
    return partidaId(this.game.mode, this.game.seed, this.banhoDay);
  }

  /** Uma partida nova comecou (nao uma guardada que continua). */
  private logMatchStart(): void {
    this.medicao.registrar('partida_inicio', { partida: this.matchId, modo: this.game.mode });
    this.registrarPartidaNova();
  }

  newGame(guided = false): void {
    // a estreia revista vem sem a laranjinha da linha: senao cada revisao renderia uma para a carteira
    this.banhoDay = null;
    this.startGame(guided ? Game.restore(tutorialSnapshot(newSeed(), false)) : new Game(newSeed()), guided);
    this.logMatchStart();
  }

  /** Poe `game` na tela no lugar da partida atual (nova ou retomada), parando os efeitos da anterior. */
  private startGame(game: Game, guided: boolean): void {
    this.closeOverlay();
    this.painelAberto = null;
    this.festaView?.pular();
    this.avisoAjudaAceito = false;
    this.tutorial = guided ? 'drag' : null;
    this.handClock = 0;
    this.targetHint.clear();
    this.hand.visible = false;
    if (guided) this.setCaption(CAPTION_DRAG);
    else if (this.caption.alpha > 0) this.setCaption('');
    this.game = game;
    this.medicao.naTela(this.matchId);
    this.shownScore = game.score;
    this.scoreText.text = fmt(game.score);
    this.scared = occupancy(game.board) > SCARED_OCCUPANCY;
    this.drag = null;
    this.ghost.clear();
    // os efeitos da partida anterior param na hora
    this.generation += 1;
    this.scoreHoldUntil = 0;
    this.orangesFlying = 0;
    this.swapArmedUntil = 0;
    this.aiming = false;
    this.aim = null;
    this.aimDown = false;
    this.excited.length = 0;
    for (const { tile } of this.leaving) tile.destroy({ children: true });
    this.leaving.length = 0;
    this.bands.removeChildren().forEach((c) => c.destroy());
    this.ripples.reset();
    this.sparks.reset();
    this.shake.amp = 0;
    this.flash.alpha = 0;
    for (const row of this.tiles) for (const tile of row) tile.clearMotions();
    for (const view of this.trayViews) if (view && !view.destroyed) view.destroy({ children: true });
    this.trayViews = [null, null, null];
    this.syncBoard();
    this.fillTray(true);
    this.save();
    this.refreshHud();
  }

  // ---------- dicas da partida de estreia ----------

  /** Na jogada guiada: o lugar de destino pulsa e o "dedo" percorre o caminho do arrasto. */
  private animateHints(ms: number): void {
    if (this.tutorial !== 'drag') return;
    const pulse = 0.3 + 0.2 * Math.sin((this.time / 900) * Math.PI * 2);
    this.targetHint.clear();
    for (let i = 0; i < 3; i++) {
      this.targetHint.roundRect(cellX(TUTORIAL_MOVE.col + i), cellY(TUTORIAL_MOVE.row), CELL, CELL, 6).fill({ color: COLORS.white, alpha: pulse });
    }

    if (this.drag) {
      this.hand.visible = false;
      this.handClock = 0;
      return;
    }
    this.handClock += ms;
    const t = (this.handClock % 1800) / 1800;
    const [sx, sy] = TRAY_CENTERS[TUTORIAL_MOVE.tray];
    // o dedo termina abaixo do destino, porque a peca fica acima dele
    const ex = cellX(TUTORIAL_MOVE.col) + (2 * STEP + CELL) / 2;
    const ey = cellY(TUTORIAL_MOVE.row) + CELL + DRAG_LIFT;
    const k = t < 0.15 ? 0 : t > 0.75 ? 1 : ease.out((t - 0.15) / 0.6);
    this.hand.visible = true;
    this.hand.position.set(sx + (ex - sx) * k, sy + (ey - sy) * k);
    this.hand.alpha = t < 0.1 ? t / 0.1 : t > 0.85 ? Math.max(0, 1 - (t - 0.85) / 0.15) : 1;
  }

  // ---------- relogio ----------

  /**
   * Adianta o relogio do jogo. Um salto grande (aba que voltou do fundo, captura que pula 21 s) anda em passos
   * curtos: assim o efeito agendado para o meio do salto nasce e termina dentro dele, em vez de estourar no fim.
   */
  tick(ms: number): void {
    for (let left = ms; left > 0; left -= MAX_STEP_MS) this.step(Math.min(left, MAX_STEP_MS));
  }

  private step(ms: number): void {
    this.time += ms;
    this.ripples.tick(ms);
    this.sparks.tick(ms);
    this.festaView?.tick(ms);
    this.fadeScene(ms);
    this.sceneEffect(ms);
    this.tweens.tick(ms);
    this.swayDrag(ms);
    // a mira da chuveirada pulsa: o desenho e refeito a cada quadro
    if (this.aim) this.drawGhost();

    this.idle += ms;
    if (!this.sleeping && this.idle > SLEEP_AFTER_MS && !this.drag && !this.game.over) {
      this.sleeping = true;
      this.syncBoard();
    }

    this.animateHints(ms);
    // o dia pode virar com o jogo aberto: as missoes trocam sem esperar a proxima jogada
    this.missionClock += ms;
    if (this.missionClock >= DAY_CHECK_MS) {
      this.missionClock = 0;
      this.syncMissionDay();
    }
    if (this.swapArmedUntil > 0 && this.time >= this.swapArmedUntil) this.disarmSwap();

    for (const row of this.tiles) for (const tile of row) if (tile.visible) tile.animate(this.time);
    for (const view of this.trayViews) if (view && !view.destroyed) for (const tile of view.tiles) tile.animate(this.time);

    // capivaras limpas: saltam e, terminado o salto, saem de cena
    if (this.leaving.length > 0) {
      let kept = 0;
      for (const l of this.leaving) {
        if (this.time >= l.end) {
          l.tile.destroy({ children: true });
          continue;
        }
        l.tile.animate(this.time);
        this.leaving[kept++] = l;
      }
      this.leaving.length = kept;
    }

    const off = shakeOffset(this.time - this.shake.start, this.shake.duration, this.shake.amp);
    this.board.position.set(off.x, off.y);

    if (this.time < this.scoreHoldUntil) {
      /* os pontos da limpeza ainda nao apareceram */
    } else if (this.shownScore !== this.game.score) {
      const diff = this.game.score - this.shownScore;
      this.shownScore = Math.abs(diff) < 1 ? this.game.score : this.shownScore + diff * Math.min(1, ms / 120);
      this.scoreText.text = fmt(this.shownScore);
    } else if (this.scoreText.text !== fmt(this.game.score)) {
      this.scoreText.text = fmt(this.game.score);
    }
  }
}
