"""Gera os icones do jogo instalado (PWA) a partir da capivara aprovada, sobre o fundo de agua.

Uso (a partir da pasta do prototipo):
    python ferramentas/icones.py

Le `../arte/app/icone_app.png` (o icone do ChatGPT, desde 24/11/2026; nao altera nada em arte/) e grava em `servidor/publico/icones/`.
Antes, montava a capivara sobre a agua, a partir de `../arte/capivara/capi_parada.png`:
- `icone-192.png` e `icone-512.png` (proposito "any"): a figura ocupa 80% do lado;
- `icone-maskable-512.png` (proposito "maskable"): a figura ocupa 62% do lado, dentro do circulo seguro de 80% que
  o Android pode recortar (circulo, gota, quadrado arredondado);
- `icone-apple-180.png`: o mesmo do "any", para o iPhone, que ignora o manifesto.
E grava os icones do app Android em `android/app/src/main/res/mipmap-*/` (ver `android_icones`).
O fundo turquesa foi o escolhido pelo dono (opcao A, 2026-11-24). A reducao e a de `exportar_figuras.py`
(alfa pre-multiplicado, em ponto flutuante).
"""
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

from exportar_figuras import reduzir

AQUI = Path(__file__).resolve().parent.parent
ORIGEM = AQUI.parent / "arte" / "capivara" / "capi_parada.png"
ICONE_PRONTO = AQUI.parent / "arte" / "app" / "icone_app.png"
SAIDA = AQUI / "servidor" / "publico" / "icones"
RES = AQUI / "android" / "app" / "src" / "main" / "res"
# densidades do Android: fator sobre o dp
DENSIDADES = {"mdpi": 1.0, "hdpi": 1.5, "xhdpi": 2.0, "xxhdpi": 3.0, "xxxhdpi": 4.0}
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


def frente_adaptavel(fig: Image.Image, lado: int) -> Image.Image:
    """A camada da frente do icone adaptavel (108 dp, fundo transparente). O Android so garante o circulo de 66 dp do
    centro; a figura fica na mesma proporcao do icone maskable do PWA (62% dentro do circulo de 80%), ou seja,
    0,775 x 66 dp = 51 dp de lado."""
    camada = Image.new("RGBA", (lado, lado), (0, 0, 0, 0))
    f = round(lado * 51 / 108)
    camada.alpha_composite(reduzir(fig, f), ((lado - f) // 2, (lado - f) // 2))
    return camada


def redondo(fig: Image.Image, lado: int) -> Image.Image:
    """O icone redondo antigo: o maskable recortado no circulo, com borda suave."""
    grande = icone(fig, lado * 4, 0.62).convert("RGBA")
    mascara = Image.new("L", grande.size, 0)


    ImageDraw.Draw(mascara).ellipse((0, 0, grande.width - 1, grande.height - 1), fill=255)
    grande.putalpha(mascara)
    return grande.resize((lado, lado), Image.LANCZOS)


def android_icones(fig: Image.Image) -> None:
    """Os icones do app Android: o adaptavel (frente + cor de fundo, Android 8 ou mais novo) e os antigos, quadrado e
    redondo, com 48 dp. A cor de fundo do adaptavel fica em values/ic_launcher_background.xml."""
    for nome, fator in DENSIDADES.items():
        pasta = RES / f"mipmap-{nome}"
        pasta.mkdir(parents=True, exist_ok=True)
        frente_adaptavel(fig, round(108 * fator)).save(pasta / "ic_launcher_foreground.png", optimize=True)
        icone(fig, round(48 * fator), 0.80).save(pasta / "ic_launcher.png", optimize=True)
        redondo(fig, round(48 * fator)).save(pasta / "ic_launcher_round.png", optimize=True)
        print(f"{pasta} (108 e 48 dp a {fator}x)")
    (RES / "values" / "ic_launcher_background.xml").write_text(
        '<?xml version="1.0" encoding="utf-8"?>\n<resources>\n'
        '    <color name="ic_launcher_background">#7FD0D4</color>\n</resources>\n',
        encoding="utf-8",
    )


def android_icones_quadro(quadro: Image.Image) -> None:
    """Icones do app Android a partir de um icone pronto, de fundo cheio (o do ChatGPT). A frente do adaptavel e o
    quadro inteiro em 108 dp: o Android mostra o miolo de 72 dp, e a capivara (40% da largura) fica dentro do circulo
    seguro de 66 dp. A cor de fundo e a da borda do quadro."""
    for nome, fator in DENSIDADES.items():
        pasta = RES / f"mipmap-{nome}"
        pasta.mkdir(parents=True, exist_ok=True)
        quadro.resize((round(108 * fator),) * 2, Image.LANCZOS).save(pasta / "ic_launcher_foreground.png", optimize=True)
        lado = round(48 * fator)
        quadro.resize((lado, lado), Image.LANCZOS).convert("RGB").save(pasta / "ic_launcher.png", optimize=True)
        grande = quadro.resize((lado * 4, lado * 4), Image.LANCZOS).convert("RGBA")
        mascara = Image.new("L", grande.size, 0)
        ImageDraw.Draw(mascara).ellipse((0, 0, grande.width - 1, grande.height - 1), fill=255)
        grande.putalpha(mascara)
        grande.resize((lado, lado), Image.LANCZOS).save(pasta / "ic_launcher_round.png", optimize=True)
        print(f"{pasta} (108 e 48 dp a {fator}x)")
    (RES / "values" / "ic_launcher_background.xml").write_text(
        '<?xml version="1.0" encoding="utf-8"?>\n<resources>\n'
        '    <color name="ic_launcher_background">#67CDD0</color>\n</resources>\n',
        encoding="utf-8",
    )


def main() -> None:
    """Desde 24/11/2026 o icone e o do ChatGPT (arte/app/icone_app.png, escolha do dono), pronto e de fundo cheio:
    so e reduzido. O caminho antigo (capivara sobre a agua, `icone` e `android_icones`) fica para outra figura."""
    SAIDA.mkdir(parents=True, exist_ok=True)
    quadro = Image.open(ICONE_PRONTO).convert("RGBA")
    for nome, lado in [("icone-192.png", 192), ("icone-512.png", 512), ("icone-maskable-512.png", 512), ("icone-apple-180.png", 180)]:
        # o maskable pode ser o mesmo quadro: a capivara ocupa ~40% do meio, dentro do circulo seguro de 80%
        reduzir(quadro, lado).convert("RGB").save(SAIDA / nome, optimize=True)
        print(f"{SAIDA / nome} ({(SAIDA / nome).stat().st_size / 1024:.0f} KB)")
    if RES.exists():
        android_icones_quadro(quadro)


if __name__ == "__main__":
    main()
