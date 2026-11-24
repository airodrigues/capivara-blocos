"""Exporta os icones de vinil do ChatGPT (arte/icones/icone_*.png, escolha do dono em 24/11/2026) para o jogo.

Uso (a partir da pasta do prototipo):
    python ferramentas/exportar_icones.py

Cada icone e recortado justo na figura, centrado num quadrado com 4% de margem e reduzido (alfa pre-multiplicado,
como em exportar_figuras.py) para 128 px em `src/assets/icones/`. O jogo os mostra entre 14 e 24 pontos e o Pixi
gera mipmaps (ver src/ui/assets.ts), entao um lado so basta. O logo vai em `src/assets/logo/` com 900 px de largura.
"""
from pathlib import Path

import numpy as np
from PIL import Image

from exportar_figuras import reduzir

AQUI = Path(__file__).resolve().parent.parent
ORIGEM = AQUI.parent / "arte" / "icones"
SAIDA = AQUI / "src" / "assets" / "icones"
LOGO = AQUI.parent / "arte" / "logo" / "logo_completo_chatgpt_01.png"
SAIDA_LOGO = AQUI / "src" / "assets" / "logo"
LADO = 128


def justo(img: Image.Image, margem: float) -> Image.Image:
    a = np.asarray(img)[..., 3]
    ys, xs = np.where(a > 8)
    fig = img.crop((xs.min(), ys.min(), xs.max() + 1, ys.max() + 1))
    lado = round(max(fig.size) * (1 + 2 * margem))
    q = Image.new("RGBA", (lado, lado), (0, 0, 0, 0))
    q.paste(fig, ((lado - fig.width) // 2, (lado - fig.height) // 2))
    return q


def main() -> None:
    SAIDA.mkdir(parents=True, exist_ok=True)
    for arq in sorted(ORIGEM.glob("icone_*.png")):
        reduzir(justo(Image.open(arq).convert("RGBA"), 0.04), LADO).save(SAIDA / arq.name, optimize=True)
        print(SAIDA / arq.name)
    SAIDA_LOGO.mkdir(parents=True, exist_ok=True)
    logo = Image.open(LOGO).convert("RGBA")
    a = np.asarray(logo)[..., 3]
    ys, xs = np.where(a > 8)
    logo = logo.crop((xs.min(), ys.min(), xs.max() + 1, ys.max() + 1))
    larg = 900
    alt = round(logo.height * larg / logo.width)
    # reduzir() e para quadrados: reduz num quadrado e recorta de volta
    q = Image.new("RGBA", (logo.width, logo.width), (0, 0, 0, 0))
    q.paste(logo, (0, 0))
    reduzir(q, larg).crop((0, 0, larg, alt)).save(SAIDA_LOGO / "logo.png", optimize=True)
    print(SAIDA_LOGO / "logo.png", larg, alt)


if __name__ == "__main__":
    main()
