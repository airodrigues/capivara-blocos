import './ranking.css';
import { H, W } from './layout';
import { TEXTOS_RANKING, linhasDoRanking, textoZera, type Aba, type RespostaTop } from './ranking';

/** O que a tela mostra. Quem cria a tela (o jogo) busca o top e chama `mostrar` de novo quando ele chega. */
export interface EstadoRanking {
  aba: Aba;
  carregando: boolean;
  semConexao: boolean;
  top: RespostaTop | null;
  /** O apelido guardado no aparelho (o servidor tambem manda o dele em `top`). */
  apelido: string | null;
  /** Uma partida que ficou fora do ranking (recusa, versao antiga): aparece uma vez. */
  aviso: string | null;
}

/** A taca provisoria (ate a arte T): um SVG simples, na cor do texto. */
export const TACA_SVG =
  '<svg viewBox="0 0 32 32" aria-hidden="true"><path fill="currentColor" d="M9 4h14v3h4.5v3.5c0 3.6-2.6 6.3-6 6.8-1 1.8-2.6 3-4.5 3.4V24h4.5v4h-13v-4H13v-3.3c-1.9-.4-3.5-1.6-4.5-3.4-3.4-.5-6-3.2-6-6.8V7H9V4zm0 6H5.5v.5c0 1.7 1.1 3.2 3.6 3.7C9 13.6 9 13 9 12.4V10zm14 0v2.4c0 .6 0 1.2-.1 1.8 2.5-.5 3.6-2 3.6-3.7V10H23z"/></svg>';

function el<K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text?: string): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

/**
 * A tela do ranking do Classico: HTML e CSS por cima do jogo, no molde da loja (mesma tela-base de 390x844, mesma
 * escala por `setScale`). Abas Semana e Ano, o top 10 com a linha do jogador destacada (ou uma linha a mais embaixo,
 * fora do top), quanto falta para zerar e o rodape. A tela nao busca nada: avisa o jogo (`onAba`, `onTentarDeNovo`,
 * `onFechar`) e desenha o estado que ele manda.
 */
export class RankingScreen {
  onAba: (aba: Aba) => void = () => {};
  onTentarDeNovo: () => void = () => {};
  onFechar: () => void = () => {};

  private root = el('div', 'ranking');
  private screen = el('div', 'ranking-tela');
  private abas: Record<Aba, HTMLButtonElement> = { semana: el('button', 'ranking-aba', 'Semana'), ano: el('button', 'ranking-aba', 'Ano') };
  private zera = el('p', 'ranking-zera');
  private aviso = el('p', 'ranking-aviso');
  private corpo = el('div', 'ranking-corpo');
  private closeButton = el('button', 'ranking-x', '✕');
  private aba: Aba = 'semana';
  /** O toque em andamento comecou nesta tela, depois de ela abrir. */
  private pressed = false;
  private pressedOutside = false;

  /** `onTap` toca o som de botao; quem cria a tela decide como. */
  constructor(host: HTMLElement, private onTap: () => void = () => {}) {
    const panel = el('div', 'ranking-painel');
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-modal', 'true');
    panel.setAttribute('aria-label', 'Ranking');
    const head = el('div', 'ranking-topo');
    const titulo = el('h2', 'ranking-titulo');
    const taca = el('span', 'ranking-taca');
    taca.innerHTML = TACA_SVG;
    titulo.append(taca, document.createTextNode('Ranking'));
    this.closeButton.type = 'button';
    this.closeButton.setAttribute('aria-label', 'Fechar');
    head.append(titulo, this.closeButton);
    const abas = el('div', 'ranking-abas');
    abas.setAttribute('role', 'tablist');
    for (const aba of ['semana', 'ano'] as const) {
      const button = this.abas[aba];
      button.type = 'button';
      button.setAttribute('role', 'tab');
      button.addEventListener('click', () => {
        if (aba === this.aba) return;
        this.onTap();
        this.onAba(aba);
      });
      abas.append(button);
    }
    panel.append(head, abas, this.zera, this.aviso, this.corpo, el('p', 'ranking-rodape', TEXTOS_RANKING.rodape));
    this.screen.append(panel);
    this.root.append(this.screen);
    this.root.hidden = true;
    host.append(this.root);

    // como na loja: o `click` atrasado do toque que abriu a tela (no botao do jogo, embaixo dela) nao vale aqui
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
    this.closeButton.addEventListener('click', () => this.fechar());
    this.screen.addEventListener('click', (e) => {
      const outside = this.pressedOutside && e.target === this.screen;
      this.pressedOutside = false;
      if (outside) this.fechar();
    });
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && this.isOpen) this.fechar();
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

  /** Abre a tela (se estava fechada) e desenha o estado. */
  mostrar(estado: EstadoRanking): void {
    if (!this.isOpen) {
      this.pressed = false;
      this.pressedOutside = false;
    }
    this.aba = estado.aba;
    for (const aba of ['semana', 'ano'] as const) {
      const aberta = aba === estado.aba;
      this.abas[aba].classList.toggle('ranking-aba-aberta', aberta);
      this.abas[aba].setAttribute('aria-selected', String(aberta));
    }
    this.zera.textContent = estado.top && !estado.carregando && !estado.semConexao ? textoZera(estado.top.zeraEm) : '';
    this.aviso.textContent = estado.aviso ?? '';
    this.aviso.hidden = estado.aviso === null;
    this.corpo.replaceChildren(...this.conteudo(estado));
    this.root.hidden = false;
  }

  fechar(): void {
    if (!this.isOpen) return;
    this.onTap();
    this.root.hidden = true;
    this.onFechar();
  }

  private conteudo(estado: EstadoRanking): HTMLElement[] {
    if (estado.semConexao) {
      const tentar = el('button', 'ranking-tentar', TEXTOS_RANKING.tentarDeNovo);
      tentar.type = 'button';
      tentar.addEventListener('click', () => {
        this.onTap();
        this.onTentarDeNovo();
      });
      return [el('p', 'ranking-nota', TEXTOS_RANKING.semConexao), tentar];
    }
    if (estado.carregando || !estado.top) return [el('p', 'ranking-nota', 'Carregando…')];
    const linhas = linhasDoRanking(estado.top);
    const out: HTMLElement[] = [];
    const lista = el('ol', 'ranking-lista');
    for (const l of linhas) {
      const li = el('li', `ranking-linha${l.voce ? ' ranking-voce' : ''}${l.extra ? ' ranking-extra' : ''}`);
      const nome = el('span', 'ranking-nome');
      if (l.voce) nome.append(el('span', 'ranking-voce-rotulo', 'Você'), document.createTextNode(` · ${l.apelido}`));
      else nome.textContent = l.apelido;
      li.append(el('span', 'ranking-pos', `${l.posicao}º`), nome, el('span', 'ranking-pontos', l.pontos));
      lista.append(li);
    }
    if (linhas.length === 0) out.push(el('p', 'ranking-nota', 'Ninguém no ranking ainda.'));
    else out.push(lista);
    if ((estado.top.apelido ?? estado.apelido) === null) out.push(el('p', 'ranking-nota', TEXTOS_RANKING.semApelido));
    return out;
  }
}
