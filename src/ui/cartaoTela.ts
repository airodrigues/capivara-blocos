/**
 * O cartao do Banho do Dia na tela: desenha `BanhoCard` (cartao.ts) num canvas 2D com a arte do jogo e manda a
 * imagem pelo menu de compartilhar do sistema. Onde o navegador nao compartilha arquivo, a imagem e baixada.
 */
import { albumFigureUrls } from './assets';
import { CARD, CARD_LAYOUT, cardLines, figureName, type BanhoCard } from './cartao';
import { COLORS } from './layout';
import { compartilharNoApp, noApp } from './plataforma';

const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
/** O lado das figuras usado no cartao: a casa tem 96 px, entao a figura so e reduzida, nunca ampliada. */
const FIGURE_SIZE = 132;
const GOLD = '#f2a03d';

const hex = (color: number) => `#${color.toString(16).padStart(6, '0')}`;

const images = new Map<string, Promise<HTMLImageElement>>();

/** Carrega (uma vez so) e decodifica uma figura. */
function image(url: string): Promise<HTMLImageElement> {
  let found = images.get(url);
  if (!found) {
    const img = new Image();
    img.src = url;
    found = img.decode().then(() => img);
    images.set(url, found);
    // uma falha nao fica guardada: a proxima tentativa carrega de novo
    found.catch(() => images.delete(url));
  }
  return found;
}

function text(ctx: CanvasRenderingContext2D, value: string, y: number, size: number, color: string, weight = '700'): void {
  ctx.font = `${weight} ${size}px ${FONT}`;
  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(value, CARD.w / 2, y);
}

/**
 * Desenha o cartao e devolve o PNG. As casas seguem as camadas do jogo: agua, capivara parada, o que ela leva na
 * cabeca e, por cima, a linha d'agua.
 */
export async function drawBanhoCard(card: BanhoCard): Promise<Blob> {
  const base = albumFigureUrls(FIGURE_SIZE, 'areia');
  const capyUrl = (tone: string) => albumFigureUrls(FIGURE_SIZE, tone).capy;
  const wornUrl = (worn: string) => {
    const { kind, name } = figureName(worn);
    return kind === 'amigo' ? base.friend(name) : base.accessory(name);
  };
  const cells = card.board.flat();
  const urls = new Set<string>([base.water, base.line]);
  for (const cell of cells) {
    if (!cell) continue;
    urls.add(capyUrl(cell.tone));
    if (cell.worn) urls.add(wornUrl(cell.worn));
  }
  const loaded = new Map<string, HTMLImageElement>();
  await Promise.all([...urls].map(async (url) => loaded.set(url, await image(url))));

  const canvas = document.createElement('canvas');
  canvas.width = CARD.w;
  canvas.height = CARD.h;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.fillStyle = hex(COLORS.background);
  ctx.fillRect(0, 0, CARD.w, CARD.h);

  const L = CARD_LAYOUT;
  text(ctx, 'Banho do Dia', L.title.y, L.title.size, hex(COLORS.ink));
  text(ctx, card.date, L.date.y, L.date.size, hex(COLORS.inkSoft), '600');
  text(ctx, card.score, L.score.y, L.score.size, hex(COLORS.ink));
  const lines = cardLines(card);
  if (lines.record) text(ctx, 'Seu melhor Banho!', lines.record.y, lines.record.size, GOLD);
  if (lines.band && card.band) text(ctx, card.band, lines.band.y, lines.band.size, hex(COLORS.ink));

  const { frame, cell: side, step, pad } = lines.board;
  ctx.fillStyle = hex(COLORS.stone);
  ctx.beginPath();
  ctx.roundRect(frame.x, frame.y, frame.w, frame.h, frame.r);
  ctx.fill();
  const water = loaded.get(base.water)!;
  const line = loaded.get(base.line)!;
  card.board.forEach((row, r) =>
    row.forEach((cell, c) => {
      const x = frame.x + pad + c * step;
      const y = frame.y + pad + r * step;
      ctx.drawImage(water, x, y, side, side);
      if (!cell) return;
      ctx.drawImage(loaded.get(capyUrl(cell.tone))!, x, y, side, side);
      if (cell.worn) ctx.drawImage(loaded.get(wornUrl(cell.worn))!, x, y, side, side);
      ctx.drawImage(line, x, y, side, side);
    }),
  );

  if (card.streak) text(ctx, card.streak, L.streak.y, L.streak.size, GOLD);
  text(ctx, 'Capivara Blocos', L.footer.y, L.footer.size, hex(COLORS.inkSoft), '600');

  return new Promise((resolve, reject) => canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('o cartao nao virou PNG'))), 'image/png'));
}

/** Como o compartilhar terminou: pelo menu do sistema, baixado como arquivo ou desistido no menu. */
export type ShareOutcome = 'shared' | 'saved' | 'cancelled';

/** Baixa a imagem com o nome do cartao. */
function download(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/**
 * Manda o cartao pelo menu de compartilhar do sistema. Chamar dentro do toque e com o PNG ja pronto: o navegador so
 * abre o menu logo depois de um gesto. Quem desiste no menu nao recebe nada; sem o menu (ou se ele falhar), baixa.
 */
export async function shareBanhoCard(blob: Blob, card: BanhoCard): Promise<ShareOutcome> {
  if (noApp()) return shareInApp(blob, card);
  const file = new File([blob], card.fileName, { type: 'image/png' });
  const nav = navigator as Navigator & { canShare?: (data: ShareData) => boolean };
  if (typeof nav.share === 'function' && nav.canShare?.({ files: [file] })) {
    try {
      await nav.share({ files: [file], text: card.shareText });
      return 'shared';
    } catch (error) {
      if ((error as { name?: string } | null)?.name === 'AbortError') return 'cancelled';
    }
  }
  download(blob, card.fileName);
  return 'saved';
}

/** O PNG em base64, como o Filesystem do Capacitor grava. */
function toBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).replace(/^data:[^,]*,/, ''));
    reader.onerror = () => reject(reader.error ?? new Error('o cartao nao virou base64'));
    reader.readAsDataURL(blob);
  });
}

/**
 * No app Android a WebView nao compartilha arquivo nem baixa: a imagem vai para o cache do app e a folha do Android
 * abre com ela (ver plataforma.ts). Os complementos so carregam no app.
 */
async function shareInApp(blob: Blob, card: BanhoCard): Promise<ShareOutcome> {
  const [{ Directory, Filesystem }, { Share }] = await Promise.all([import('@capacitor/filesystem'), import('@capacitor/share')]);
  return compartilharNoApp(await toBase64(blob).catch(() => ''), card, {
    gravar: async (nome, base64) => {
      if (base64 === '') throw new Error('sem imagem');
      return (await Filesystem.writeFile({ directory: Directory.Cache, path: nome, data: base64 })).uri;
    },
    compartilhar: async (uri, texto) => {
      await Share.share({ files: [uri], text: texto });
    },
  });
}
