/**
 * O que muda quando o jogo roda dentro do app Android (Capacitor) e nao no navegador: compartilhar o cartao e o botao
 * voltar. As escolhas ficam aqui, sem DOM e sem Capacitor, para os testes; quem liga os complementos do Capacitor e
 * cartaoTela.ts (compartilhar) e main.ts (voltar).
 */
import { Capacitor } from '@capacitor/core';
import type { BanhoCard } from './cartao';
import type { ShareOutcome } from './cartaoTela';

/** O jogo esta dentro do app Android (e nao no navegador). */
export function noApp(): boolean {
  return Capacitor.isNativePlatform();
}

/** O que o compartilhar do app usa do Capacitor: gravar a imagem no cache e abrir a folha do Android. */
export interface CompartilharDeps {
  /** Grava o PNG (em base64) com o nome dado e devolve o endereco do arquivo. */
  gravar(nome: string, base64: string): Promise<string>;
  /** Abre a folha de compartilhar do Android com o arquivo e o texto. */
  compartilhar(uri: string, texto: string): Promise<void>;
}

/**
 * Compartilha o cartao dentro do app: grava a imagem e abre a folha do Android. No app nao ha "baixar" de reserva,
 * entao qualquer falha (inclusive desistir na folha) vale como desistencia.
 */
export async function compartilharNoApp(base64: string, card: Pick<BanhoCard, 'fileName' | 'shareText'>, deps: CompartilharDeps): Promise<ShareOutcome> {
  try {
    const uri = await deps.gravar(card.fileName, base64);
    await deps.compartilhar(uri, card.shareText);
    return 'shared';
  } catch {
    return 'cancelled';
  }
}

/** O que esta aberto quando o botao voltar do Android e tocado. */
export interface AbertoNoVoltar {
  album: boolean;
  loja: boolean;
  /** A tela do ranking, que pode estar por cima do painel de fim de partida. */
  ranking?: boolean;
  /** Um painel do jogo que se fecha (ver `GameView.voltar`). */
  painel: boolean;
}

/**
 * O que o voltar faz: fecha o de cima (album, loja, ranking, painel do jogo) ou, sem nada aberto, poe o app em
 * segundo plano.
 */
export function escolherVoltar(aberto: AbertoNoVoltar): 'album' | 'loja' | 'ranking' | 'painel' | 'minimizar' {
  if (aberto.album) return 'album';
  if (aberto.loja) return 'loja';
  if (aberto.ranking) return 'ranking';
  if (aberto.painel) return 'painel';
  return 'minimizar';
}
