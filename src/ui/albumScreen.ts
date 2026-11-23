import './album.css';
import { FRIENDS, FRIEND_TITLES, type Friend } from './album';
import { CAPY_SIZES, albumFigureUrls } from './assets';
import { H, TONE_NAMES, W } from './layout';

/** A capivara do album e sempre a de tom caramelo, como a da fileira do bando no painel de configuracoes. */
const ALBUM_TONE = TONE_NAMES[1];

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text?: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

/**
 * A tela do album de amigos: HTML e CSS por cima do jogo, como o plano pede para loja, album e menus.
 * Ocupa a mesma tela-base de 390x844 do jogo e acompanha a escala dele (`setScale`).
 * Cada vaga mostra o amigo sobre a capivara, na celula inteira (agua, capivara, amigo, linha d'agua): a figura do
 * amigo sozinha nao serve de icone, porque traz a sombra de contato e o recorte por onde a cabeca passa na frente.
 * O amigo que falta aparece como silhueta, com "???" no lugar do nome.
 */
export class AlbumScreen {
  private root = el('div', 'album');
  private screen = el('div', 'album-tela');
  private count = el('p', 'album-conta');
  private grid = el('ul', 'album-grade');
  private closeButton = el('button', 'album-fechar', 'Fechar');
  /** O toque em andamento comecou na area escura, fora do painel, com o album ja aberto. */
  private pressedOutside = false;

  /** `onTap` toca o som de botao; quem cria a tela decide como. */
  constructor(host: HTMLElement, private onTap: () => void = () => {}) {
    const panel = el('div', 'album-painel');
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-modal', 'true');
    panel.setAttribute('aria-label', 'Álbum de amigos');
    this.closeButton.type = 'button';
    panel.append(el('h2', 'album-titulo', 'Álbum de amigos'), this.count, this.grid, this.closeButton);
    this.screen.append(panel);
    this.root.append(this.screen);
    this.root.hidden = true;
    host.append(this.root);

    this.closeButton.addEventListener('click', () => this.close());
    // Tocar fora do painel tambem fecha, mas so o toque que comecou ali com o album aberto. O toque que abre o album
    // termina no botao do jogo, que fica embaixo da area escura: o `click` dele chega depois, ja em cima desta tela,
    // e sem esta conferencia o album abriria e fecharia na hora.
    this.screen.addEventListener('pointerdown', (e) => {
      this.pressedOutside = e.target === this.screen;
    });
    this.screen.addEventListener('click', (e) => {
      const outside = this.pressedOutside && e.target === this.screen;
      this.pressedOutside = false;
      if (outside) this.close();
    });
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && this.isOpen) this.close();
    });
  }

  get isOpen(): boolean {
    return !this.root.hidden;
  }

  /** A mesma escala que o jogo aplica na tela-base de 390x844 para caber na janela. */
  setScale(scale: number): void {
    this.screen.style.width = `${W}px`;
    this.screen.style.height = `${H}px`;
    this.screen.style.transform = `translate(-50%, -50%) scale(${scale})`;
  }

  open(collected: readonly Friend[]): void {
    // a celula do album tem o dobro do lado da celula do jogo: usa a maior figura que existe (em tela de densidade 3
    // ela e ampliada 1,5 vez)
    const urls = albumFigureUrls(CAPY_SIZES[CAPY_SIZES.length - 1], ALBUM_TONE);
    const have = FRIENDS.filter((friend) => collected.includes(friend)).length;
    this.count.textContent = `${have} de ${FRIENDS.length}`;
    this.grid.replaceChildren(
      ...FRIENDS.map((friend) => {
        const got = collected.includes(friend);
        const slot = el('li', got ? 'album-vaga' : 'album-vaga album-falta');
        const cell = el('div', 'album-celula');
        for (const [src, layer] of [[urls.water, 'agua'], [urls.capy, 'capivara'], [urls.friend(friend), 'amigo'], [urls.line, 'linha']]) {
          const img = el('img', `album-figura album-${layer}`);
          img.src = src;
          img.alt = '';
          img.draggable = false;
          cell.append(img);
        }
        const name = got ? FRIEND_TITLES[friend] : '???';
        slot.setAttribute('aria-label', got ? name : 'Amigo que ainda falta');
        slot.append(cell, el('span', 'album-nome', name));
        return slot;
      }),
    );
    this.pressedOutside = false;
    this.root.hidden = false;
  }

  close(): void {
    if (!this.isOpen) return;
    this.onTap();
    this.root.hidden = true;
  }
}
