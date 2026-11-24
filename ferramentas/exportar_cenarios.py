"""Cenarios do banho: exporta as 3 imagens escolhidas para o jogo e guarda as originais em arte/cenarios/.

Uso: python -I ferramentas/exportar_cenarios.py <pasta do projeto (a que tem arte/ e orientacoes/)>

- Le as candidatas de orientacoes/retorno/imagens/ (geradas no ChatGPT Plus em 24/11/2026; ver uso_comercial.txt).
- Copia as 12 candidatas, as 3 materiais e a nota de uso comercial para arte/cenarios/, sem sobrescrever nada.
- Grava em capivara-blocos/src/assets/cenarios/:
  - cenario_<id>.webp, 1170x2532 (a tela-base de 390x844 em 3x), abaixo de 400 KB;
  - mini_<id>.webp, 192x416 (o cartao da loja de 96x208 em 2x), com um tabuleirinho desenhado por cima.
"""
import io
import shutil
import sys
from pathlib import Path

from PIL import Image, ImageDraw

proj = Path(sys.argv[1])
retorno = proj / 'orientacoes' / 'retorno'
arte = proj / 'arte' / 'cenarios'
saida = proj / 'capivara-blocos' / 'src' / 'assets' / 'cenarios'

# Escolha do dono em 24/11/2026, na folha com o jogo por cima (orientacoes/retorno/folhas/).
ESCOLHA = {'pedra': 'cenario_pedra_chatgpt_01', 'lagoa': 'cenario_lagoa_chatgpt_03', 'ofuro': 'cenario_ofuro_chatgpt_02'}
# Cor da moldura de cada cenario (a mesma de SCENE_LOOKS em src/ui/cenarios.ts).
MOLDURA = {'pedra': (0x79, 0x68, 0x50), 'lagoa': (0xB5, 0x94, 0x66), 'ofuro': (0x8A, 0x5F, 0x3A)}
TETO = 400 * 1024
W, H = 390, 844
FRAME = (4, 242, 382, 382, 16)  # BOARD_FRAME
GRID = (12, 250, 44, 46)  # GRID_X, GRID_Y, CELL, STEP
AGUA = (0x8E, 0xD1, 0xE6)


def copiar(origem: Path, destino: Path) -> None:
    destino.parent.mkdir(parents=True, exist_ok=True)
    if not destino.exists():
        shutil.copy2(origem, destino)


def guardar_originais() -> None:
    for f in sorted((retorno / 'imagens').glob('cenario_*_chatgpt_*.*')):
        copiar(f, arte / 'candidatas' / f.name)
    for f in sorted((retorno / 'materiais').glob('material_*_chatgpt_*.*')):
        copiar(f, arte / 'materiais' / f.name)
    copiar(retorno / 'uso_comercial.txt', arte / 'uso_comercial.txt')


def webp_abaixo_do_teto(img: Image.Image, destino: Path) -> int:
    for q in range(90, 10, -5):
        buf = io.BytesIO()
        img.save(buf, 'WEBP', quality=q, method=6)
        if buf.tell() < TETO:
            destino.write_bytes(buf.getvalue())
            return buf.tell()
    raise SystemExit(f'{destino.name}: nao coube em {TETO} bytes')


def miniatura(img: Image.Image, cor: tuple) -> Image.Image:
    s = 4  # desenha em 4x da tela-base e reduz, para o contorno ficar liso
    m = img.resize((W * s, H * s), Image.LANCZOS)
    d = ImageDraw.Draw(m)
    x, y, w, h, r = FRAME
    d.rounded_rectangle((x * s, y * s, (x + w) * s, (y + h) * s), radius=r * s, fill=cor)
    gx, gy, cell, step = GRID
    for i in range(8):
        for j in range(8):
            cx, cy = gx + step * j, gy + step * i
            d.rounded_rectangle((cx * s, cy * s, (cx + cell) * s, (cy + cell) * s), radius=4 * s, fill=AGUA)
    return m.resize((192, 416), Image.LANCZOS)


def main() -> None:
    guardar_originais()
    saida.mkdir(parents=True, exist_ok=True)
    for cid, nome in ESCOLHA.items():
        img = Image.open(retorno / 'imagens' / f'{nome}.png').convert('RGB')
        if img.size != (1170, 2532):
            img = img.resize((1170, 2532), Image.LANCZOS)
        n = webp_abaixo_do_teto(img, saida / f'cenario_{cid}.webp')
        print(f'ok cenario_{cid}.webp {n / 1024:.0f} KB (de {nome})')
        mini = miniatura(img, MOLDURA[cid])
        buf = io.BytesIO()
        mini.save(buf, 'WEBP', quality=85, method=6)
        (saida / f'mini_{cid}.webp').write_bytes(buf.getvalue())
        print(f'ok mini_{cid}.webp {buf.tell() / 1024:.0f} KB')


main()
