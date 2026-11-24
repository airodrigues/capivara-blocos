import { describe, expect, test } from 'vitest';
import { FRIEND_COUNT } from '../../src/core/spawner';
import { FRIENDS, FRIEND_CENTERS, FRIEND_TITLES, REPEAT_ORANGES, collectFriend, friendByNumber, parseAlbum } from '../../src/ui/album';

describe('album de amigos', () => {
  test('sao 12 amigos, um para cada numero que o nucleo sorteia, cada um com nome e meio da figura', () => {
    expect(FRIENDS).toHaveLength(FRIEND_COUNT);
    expect(new Set(FRIENDS).size).toBe(FRIEND_COUNT);
    for (const friend of FRIENDS) {
      expect(FRIEND_TITLES[friend]).not.toBe('');
      const [x, y] = FRIEND_CENTERS[friend];
      // todos ficam no topo da cabeca da capivara, na metade de cima da celula (a capivara do ChatGPT, de 24/11/2026,
      // tem a cabeca mais alta: os amigos sobem ate ~0,12)
      expect(x).toBeGreaterThan(0.3);
      expect(x).toBeLessThan(0.65);
      expect(y).toBeGreaterThan(0.1);
      expect(y).toBeLessThan(0.35);
    }
  });

  test('o numero do nucleo vira bicho; sem amigo ou com numero desconhecido nao ha bicho', () => {
    expect(friendByNumber(0)).toBe('passaro');
    expect(friendByNumber(3)).toBe('sapo');
    expect(friendByNumber(FRIEND_COUNT - 1)).toBe('jacare');
    expect(friendByNumber(null)).toBeNull();
    expect(friendByNumber(undefined)).toBeNull();
    expect(friendByNumber(FRIEND_COUNT)).toBeNull();
    expect(friendByNumber(-1)).toBeNull();
    expect(friendByNumber(1.5)).toBeNull();
  });

  test('amigo novo entra no fim do album; o repetido nao muda o album e vale 5 laranjinhas', () => {
    const first = collectFriend([], 'sapo');
    expect(first).toEqual({ album: ['sapo'], isNew: true });
    const second = collectFriend(first.album, 'pato');
    expect(second).toEqual({ album: ['sapo', 'pato'], isNew: true });
    const again = collectFriend(second.album, 'sapo');
    expect(again).toEqual({ album: ['sapo', 'pato'], isNew: false });
    expect(again.album).not.toBe(second.album);
    expect(REPEAT_ORANGES).toBe(5);
  });

  test('sem nada guardado no aparelho o album esta vazio; o guardado volta na ordem da coleta', () => {
    expect(parseAlbum(null)).toEqual([]);
    expect(parseAlbum('[]')).toEqual([]);
    expect(parseAlbum('["tucano","abelha"]')).toEqual(['tucano', 'abelha']);
    expect(parseAlbum(JSON.stringify(FRIENDS))).toEqual([...FRIENDS]);
  });

  test('texto guardado estragado nao quebra: nomes desconhecidos e repetidos sao descartados', () => {
    expect(parseAlbum('isto nao e json')).toEqual([]);
    expect(parseAlbum('{"sapo":true}')).toEqual([]);
    expect(parseAlbum('["sapo","dragao",7,null,"sapo","pato"]')).toEqual(['sapo', 'pato']);
  });
});
