"""Exporta as figuras da capivara (768x768, uma por pose e tom), dos acessorios e dos amigos em versoes reduzidas para o jogo.

Uso (a partir da pasta do prototipo):
    python ferramentas/exportar_figuras.py                      # usa os padroes abaixo
    python ferramentas/exportar_figuras.py --lados 44 88 132 176 --origem ../arte/capivara/tons --saida src/assets/capivara

Grava `<saida>/<lado>/capi_{pose}_{tom}.png`, `<saida-acessorios>/<lado>/acess_{nome}.png` e
`<saida-amigos>/<lado>/amigo_{nome}.png`. Os lados sao a celula de 44 pontos em 1x, 2x, 3x e 4x; o jogo escolhe, ao
carregar, o menor lado que cobre os pixels reais da celula (ver src/ui/assets.ts). O acessorio e o amigo estao na
mesma caixa de 768x768 da capivara e sao reduzidos do mesmo jeito: no jogo e so sobrepor, no mesmo lado.

A reducao e feita com alfa pre-multiplicado, para a borda nao puxar cor de pixel transparente, e em ponto
flutuante. Em 8 bits o filtro Lanczos estoura a cor na borda enquanto o alfa satura em 255, e sobra um contorno
claro em volta da figura que nao existe na arte de 768. E a mesma conta de `reduzir` em D:\\AI\\scripts\\celula.py
(que era em 8 bits e foi corrigido junto).
Os PNGs de origem nao sao alterados. Precisa de Pillow e numpy.
"""
import argparse
from pathlib import Path

import numpy as np
from PIL import Image

POSES = ["parada", "relax", "susto", "dormindo"]
TONS = ["areia", "caramelo", "canela", "castanho"]
ACESSORIOS = ["laranjinha", "chapeu", "toalhinha", "patinho", "flor", "oculos", "gorro", "coroa"]
# a ordem e a de arte/amigos/amigos_medidas.json e a de FRIENDS em src/ui/album.ts
AMIGOS = ["passaro", "tartaruga", "pato", "sapo", "tucano", "arara", "joaninha", "borboleta", "colhereiro", "caracol", "abelha", "jacare"]
AQUI = Path(__file__).resolve().parent.parent


def reduzir(rgba: Image.Image, lado: int) -> Image.Image:
    a = np.asarray(rgba.convert("RGBA")).astype(np.float32) / 255.0
    pm = np.dstack([a[..., :3] * a[..., 3:4], a[..., 3:4]])
    # canal a canal em ponto flutuante: cor e alfa estouram juntos e a divisao abaixo cancela o estouro
    r, g, b, alfa = (np.asarray(Image.fromarray(pm[..., i], "F").resize((lado, lado), Image.LANCZOS)) for i in range(4))
    # onde o alfa de saida arredonda para zero a cor fica zerada (a divisao ali so daria ruido)
    visivel = alfa[..., None] >= 0.5 / 255
    cor = np.where(visivel, np.dstack([r, g, b]) / np.maximum(alfa[..., None], 0.5 / 255), 0)
    saida = np.dstack([np.clip(cor, 0, 1), np.clip(alfa, 0, 1)])
    return Image.fromarray((saida * 255).round().astype(np.uint8), "RGBA")


def main() -> None:
    p = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    p.add_argument("--origem", type=Path, default=AQUI.parent / "arte" / "capivara" / "tons")
    p.add_argument("--saida", type=Path, default=AQUI / "src" / "assets" / "capivara")
    p.add_argument("--origem-acessorios", type=Path, default=AQUI.parent / "arte" / "acessorios")
    p.add_argument("--saida-acessorios", type=Path, default=AQUI / "src" / "assets" / "acessorios")
    p.add_argument("--origem-amigos", type=Path, default=AQUI.parent / "arte" / "amigos")
    p.add_argument("--saida-amigos", type=Path, default=AQUI / "src" / "assets" / "amigos")
    p.add_argument("--lados", type=int, nargs="+", default=[44, 88, 132, 176], help="lados dos PNGs de saida, em pixels")
    args = p.parse_args()

    for lado in args.lados:
        pasta = args.saida / str(lado)
        pasta.mkdir(parents=True, exist_ok=True)
        total = 0
        for pose in POSES:
            for tom in TONS:
                nome = f"capi_{pose}_{tom}.png"
                reduzir(Image.open(args.origem / nome), lado).save(pasta / nome, optimize=True)
                total += (pasta / nome).stat().st_size
        print(f"16 figuras de {lado}x{lado} em {pasta} ({total / 1024:.0f} KB no total)")

        pasta = args.saida_acessorios / str(lado)
        pasta.mkdir(parents=True, exist_ok=True)
        total = 0
        for acessorio in ACESSORIOS:
            nome = f"acess_{acessorio}.png"
            reduzir(Image.open(args.origem_acessorios / nome), lado).save(pasta / nome, optimize=True)
            total += (pasta / nome).stat().st_size
        print(f"{len(ACESSORIOS)} acessorios de {lado}x{lado} em {pasta} ({total / 1024:.0f} KB no total)")

        pasta = args.saida_amigos / str(lado)
        pasta.mkdir(parents=True, exist_ok=True)
        total = 0
        for amigo in AMIGOS:
            nome = f"amigo_{amigo}.png"
            reduzir(Image.open(args.origem_amigos / nome), lado).save(pasta / nome, optimize=True)
            total += (pasta / nome).stat().st_size
        print(f"{len(AMIGOS)} amigos de {lado}x{lado} em {pasta} ({total / 1024:.0f} KB no total)")


if __name__ == "__main__":
    main()
