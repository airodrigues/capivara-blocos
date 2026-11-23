import './loja.css';
import { CAPY_SIZES, albumFigureUrls } from './assets';
import { ACCESSORIES, BANDO_MAX, type Accessory } from './bando';
import { H, TONE_NAMES, W } from './layout';
import { ACCESSORY_PRICES, ACCESSORY_TITLES, missingOranges, type ShopActions, type ShopState } from './loja';

/** A capivara da loja e sempre a de tom caramelo, como a do album. */
const SHOP_TONE = TONE_NAMES[1];

const fmt = (n: number) => Math.round(n).toLocaleString('pt-BR');

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text?: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

/** Recomeca a animacao de chamar a atencao (CSS) num elemento. */
function nudge(node: HTMLElement, className: string): void {
  node.classList.remove(className);
  void node.offsetWidth;
  node.classList.add(className);
}

/**
 * A tela "Meu bando": a loja de acessorios e a escolha do bando, em HTML e CSS por cima do jogo, no molde do album
 * (mesma tela-base de 390x844, mesma escala por `setScale`).
 * Cada acessorio aparece sobre a capivara, na celula inteira. O que o jogador tem, ele poe ou tira do bando com um
 * toque (ate 3). O que falta mostra o preco: um toque pede a compra, outro confirma. Sem laranjinhas suficientes o
 * cartao diz quanto falta e o toque so balanca a carteira.
 * A tela nao guarda nada: pede ao jogo (`ShopActions`) e desenha o estado que ele devolve.
 */
export class ShopScreen {
  private root = el('div', 'loja');
  private screen = el('div', 'loja-tela');
  private count = el('p', 'loja-conta');
  private wallet = el('p', 'loja-carteira');
  private walletText = el('span', 'loja-saldo');
  private grid = el('ul', 'loja-grade');
  private closeButton = el('button', 'loja-fechar', 'Fechar');
  private state: ShopState = { wallet: 0, owned: [], bando: [] };
  private actions: ShopActions | null = null;
  /** O acessorio cujo preco foi tocado e espera o segundo toque, que confirma a compra. */
  private confirming: Accessory | null = null;
  /** O toque em andamento comecou nesta tela, depois de ela abrir. */
  private pressed = false;
  private pressedOutside = false;

  /** `onTap` toca o som de botao; quem cria a tela decide como. */
  constructor(host: HTMLElement, private onTap: () => void = () => {}) {
    const panel = el('div', 'loja-painel');
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-modal', 'true');
    panel.setAttribute('aria-label', 'Meu bando');
    this.closeButton.type = 'button';
    this.wallet.append(el('span', 'loja-laranja'), this.walletText);
    const bar = el('div', 'loja-barra');
    bar.append(this.count, this.wallet);
    panel.append(el('h2', 'loja-titulo', 'Meu bando'), bar, this.grid, this.closeButton);
    this.screen.append(panel);
    this.root.append(this.screen);
    this.root.hidden = true;
    host.append(this.root);

    // O toque que abre a loja termina no botao do jogo, que fica embaixo desta tela: o `click` dele chega depois, ja
    // aqui em cima, e podia cair num cartao e pedir uma compra. So vale o `click` de um toque que comecou nesta tela.
    // (O `click` do teclado, com `detail` zero, nao tem toque antes e vale sempre.)
    this.root.addEventListener('pointerdown', (e) => {
      this.pressed = true;
      this.pressedOutside = e.target === this.screen;
    }, true);
    this.root.addEventListener('click', (e) => {
      const stray = e.detail !== 0 && !this.pressed;
      this.pressed = false;
      if (stray) {
        e.stopPropagation();
        e.preventDefault();
      }
    }, true);

    this.closeButton.addEventListener('click', () => this.close());
    this.screen.addEventListener('click', (e) => {
      const outside = this.pressedOutside && e.target === this.screen;
      this.pressedOutside = false;
      if (outside) this.close();
      // tocar no painel, fora dos cartoes, desiste da compra que esperava confirmacao
      else if (this.confirming && !(e.target as Element).closest('.loja-cartao')) {
        this.confirming = null;
        this.render();
      }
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

  open(state: ShopState, actions: ShopActions): void {
    this.state = state;
    this.actions = actions;
    this.confirming = null;
    this.pressed = false;
    this.pressedOutside = false;
    this.render();
    this.root.hidden = false;
  }

  close(): void {
    if (!this.isOpen) return;
    this.onTap();
    this.root.hidden = true;
    this.actions = null;
  }

  private tap(item: Accessory): void {
    const actions = this.actions;
    if (!actions) return;
    const { wallet, owned, bando } = this.state;
    if (owned.includes(item)) {
      this.confirming = null;
      const next = actions.toggle(item);
      const full = next.bando.length === bando.length;
      this.state = next;
      this.render();
      // bando cheio: a conta pulsa para dizer que e preciso tirar um antes
      if (full) nudge(this.count, 'loja-chama');
      return;
    }
    if (missingOranges(wallet, item) > 0) {
      this.confirming = null;
      this.render();
      nudge(this.wallet, 'loja-nega');
      const short = this.grid.querySelector<HTMLElement>(`[data-item="${item}"] .loja-falta`);
      if (short) nudge(short, 'loja-chama');
      return;
    }
    if (this.confirming !== item) {
      this.confirming = item;
      this.onTap();
      this.render();
      return;
    }
    this.confirming = null;
    this.state = actions.buy(item);
    this.render(this.state.owned.includes(item) ? item : null);
    if (this.state.wallet !== wallet) nudge(this.wallet, 'loja-chama');
  }

  /** Desenha a carteira, a conta do bando e os 7 cartoes; `bought` e o acessorio que acabou de ser comprado. */
  private render(bought: Accessory | null = null): void {
    const { wallet, owned, bando } = this.state;
    // a celula da loja tem o dobro do lado da celula do jogo: usa a maior figura que existe, como o album
    const urls = albumFigureUrls(CAPY_SIZES[CAPY_SIZES.length - 1], SHOP_TONE);
    const focused = (document.activeElement as HTMLElement | null)?.dataset?.item;
    this.walletText.textContent = fmt(wallet);
    this.wallet.setAttribute('aria-label', `${fmt(wallet)} laranjinhas`);
    this.count.textContent = `No bando: ${bando.length} de ${BANDO_MAX}`;
    this.grid.replaceChildren(
      ...ACCESSORIES.map((item) => {
        const title = ACCESSORY_TITLES[item];
        const price = ACCESSORY_PRICES[item];
        const has = owned.includes(item);
        const on = bando.includes(item);
        const missing = has ? 0 : missingOranges(wallet, item);
        const state = has ? (on ? 'no-bando' : 'guardado') : missing > 0 ? 'caro' : this.confirming === item ? 'confirma' : 'a-venda';

        const card = el('button', `loja-cartao loja-${state}${item === bought ? ' loja-novo' : ''}`);
        card.type = 'button';
        card.dataset.item = item;
        const cell = el('div', 'loja-celula');
        for (const [src, layer] of [[urls.water, 'agua'], [urls.capy, 'capivara'], [urls.accessory(item), 'acessorio'], [urls.line, 'linha']]) {
          const img = el('img', `loja-figura loja-${layer}`);
          img.src = src;
          img.alt = '';
          img.draggable = false;
          cell.append(img);
        }
        const chip = el('span', 'loja-ficha');
        let note = '';
        if (state === 'no-bando') {
          chip.textContent = 'No bando';
          card.setAttribute('aria-label', `${title}, no bando. Tirar do bando`);
        } else if (state === 'guardado') {
          chip.textContent = 'Usar';
          card.setAttribute('aria-label', `${title}. Pôr no bando`);
        } else if (state === 'confirma') {
          chip.textContent = 'Comprar?';
          card.setAttribute('aria-label', `Confirmar a compra de ${title} por ${fmt(price)} laranjinhas`);
        } else {
          chip.append(el('span', 'loja-laranja'), el('span', '', fmt(price)));
          if (state === 'caro') {
            note = `faltam ${fmt(missing)}`;
            card.setAttribute('aria-label', `${title}, ${fmt(price)} laranjinhas. Faltam ${fmt(missing)}`);
          } else {
            card.setAttribute('aria-label', `Comprar ${title} por ${fmt(price)} laranjinhas`);
          }
        }
        card.setAttribute('aria-pressed', String(on));
        card.append(cell, el('span', 'loja-nome', title), chip, el('span', 'loja-falta', note));
        card.addEventListener('click', () => this.tap(item));
        const slot = el('li', 'loja-vaga');
        slot.append(card);
        return slot;
      }),
    );
    // os cartoes foram refeitos: o foco do teclado volta para o cartao em que estava
    if (focused) this.grid.querySelector<HTMLElement>(`[data-item="${focused}"]`)?.focus();
  }
}
