"""Gera os icones do jogo instalado (PWA) a partir da capivara aprovada, sobre o fundo de agua.

Uso (a partir da pasta do prototipo):
    python ferramentas/icones.py

Le `../arte/capivara/capi_parada.png` (nao altera nada em arte/) e grava em `servidor/publico/icones/`:
- `icone-192.png` e `icone-512.png` (proposito "any"): a figura ocupa 80% do lado;
- `icone-maskable-512.png` (proposito "maskable"): a figura ocupa 62% do lado, dentro do circulo seguro de 80% que
  o Android pode recortar (circulo, gota, quadrado arredondado);
- `icone-apple-180.png`: o mesmo do "any", para o iPhone, que ignora o manifesto.
O fundo turquesa foi o escolhido pelo dono (opcao A, 2026-11-24). A reducao e a de `exportar_figuras.py`
(alfa pre-multiplicado, em ponto flutuante).
"""
from pathlib import Path

import numpy as np
from PIL import Image

from exportar_figuras import reduzir

AQUI = Path(__file__).resolve().parent.parent
ORIGEM = AQUI.parent / "arte" / "capivara" / "capi_parada.png"
SAIDA = AQUI / "servidor" / "publico" / "icones"
AGUA = (127, 208, 212, 255)


def figura_quadrada() -> Image.Image:
    """A capivara recortada justo na figura e centrada numa caixa quadrada transparente."""
    img = Image.open(ORIGEM).convert("RGBA")
    alfa = np.asarray(img)[..., 3]
    ys, xs = np.where(alfa > 5)
    fig = img.crop((xs.min(), ys.min(), xs.max() + 1, ys.max() + 1))
    lado = max(fig.size)
    caixa = Image.new("RGBA", (lado, lado), (0, 0, 0, 0))
    caixa.paste(fig, ((lado - fig.width) // 2, (lado - fig.height) // 2))
    return caixa


def icone(fig: Image.Image, lado: int, fracao: float) -> Image.Image:
    fundo = Image.new("RGBA", (lado, lado), AGUA)
    f = round(lado * fracao)
    fundo.alpha_composite(reduzir(fig, f), ((lado - f) // 2, (lado - f) // 2))
    return fundo.convert("RGB")


def main() -> None:
    SAIDA.mkdir(parents=True, exist_ok=True)
    fig = figura_quadrada()
    for nome, lado, fracao in [
        ("icone-192.png", 192, 0.80),
        ("icone-512.png", 512, 0.80),
        ("icone-maskable-512.png", 512, 0.62),
        ("icone-apple-180.png", 180, 0.80),
    ]:
        icone(fig, lado, fracao).save(SAIDA / nome, optimize=True)
        print(f"{SAIDA / nome} ({(SAIDA / nome).stat().st_size / 1024:.0f} KB)")


if __name__ == "__main__":
    main()
