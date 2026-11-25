"""Exporta a arte da festa do 1o lugar (poses A, B, C e a taca T do Gemini, escolha do dono em 25/11/2026) para o jogo.

Uso (a partir da pasta do prototipo):
    python ferramentas/exportar_festa.py ..        # a pasta do projeto, onde ficam orientacoes/ e arte/

O que faz:
1. Copia as originais e os .txt de `orientacoes/retorno/imagens/festa_*_gemini_01.*` (e `uso_comercial_gemini.txt`)
   para `arte/festa/`, sem sobrescrever.
2. Tira o fundo cinza liso pelo croma (o dourado, a faixa turquesa, o caramelo e o chocolate tem cor; o fundo e a
   sombra de contato sao cinza). Pixel muito escuro tambem e figura (a sombra propria do pe). Buraco claro e cinza
   dentro da figura (alca da taca, vao entre os pes) volta a ser fundo.
3. Alinha as poses pela base dos pes e pelo tamanho do corpo: a B (e a C, que e a B editada) e reduzida em relacao
   a A pela largura dos pes, e o centro dos pes fica no mesmo ponto.
4. Puxa a pelagem (caramelo e chocolate) para o tom da `capi_parada` do jogo; a taca nao muda.
5. Grava `src/assets/festa/festa_{a,b,c}.webp` na mesma tela, com a capivara A de ~360 px de altura (2x de 180
   pontos), e `src/assets/festa/festa.json` com o ponto de apoio e a caixa da taca erguida da B (para o brilho).
6. Grava a taca T recortada em `arte/icones/icone_taca.png` (se nao existir) e o icone de 128 px em
   `src/assets/icones/icone_taca.png`, pelo mesmo caminho de `exportar_icones.py`.
7. Grava uma folha de conferencia em `arte/festa/conferencia_festa.png` (poses sobre fundo escuro e contornos
   sobrepostos).
Precisa de Pillow, numpy e scipy.
"""
import json
import shutil
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as ndi

from exportar_figuras import reduzir
from exportar_icones import LADO as LADO_ICONE, justo

AQUI = Path(__file__).resolve().parent.parent
POSES = ["A", "B", "C"]
ALTURA = 360  # pixels da capivara A, dos pes ao alto das orelhas (180 pontos em 2x)
# tom da capi_parada do jogo e do Gemini (medianas medidas em 25/11/2026), em caramelo (claro) e chocolate (escuro)
JOGO = {"caramelo": (185, 118, 79), "chocolate": (97, 56, 39)}
GEMINI = {"caramelo": (198, 137, 82), "chocolate": (115, 63, 33)}


def copiar(origem: Path, destino: Path) -> None:
    destino.parent.mkdir(parents=True, exist_ok=True)
    if not destino.exists():
        shutil.copy2(origem, destino)


def _conv_norm(valor, peso, sigma):
    num = ndi.gaussian_filter(valor * peso, sigma)
    den = ndi.gaussian_filter(peso, sigma)
    return num / np.maximum(den, 1e-6)


def recortar(img: Image.Image, faixa: int = 3) -> Image.Image:
    """Fundo cinza liso -> RGBA, com alfa suave na borda e a cor da borda descontaminada do cinza."""
    rgb = np.asarray(img.convert("RGB")).astype(np.float32)
    croma = rgb.max(-1) - rgb.min(-1)
    luma = rgb.mean(-1)
    solido = (croma > 22) | (luma < 100)
    solido = ndi.binary_opening(solido, iterations=2)
    rot, n = ndi.label(solido)
    if n > 1:
        tam = ndi.sum(solido, rot, range(1, n + 1))
        solido = np.isin(rot, [i + 1 for i, t in enumerate(tam) if t > 0.02 * tam.max()])
    cheio = ndi.binary_fill_holes(solido)
    buracos, nb = ndi.label(cheio & ~solido)
    if nb:
        idx = range(1, nb + 1)
        lm, cm = ndi.mean(luma, buracos, idx), ndi.mean(croma, buracos, idx)
        solido |= np.isin(buracos, [i + 1 for i in range(nb) if not (lm[i] > 170 and cm[i] < 18)])
    fg = ndi.binary_erosion(solido, iterations=faixa)
    bg = ~ndi.binary_dilation(solido, iterations=faixa)
    c_fg = _conv_norm(croma, fg.astype(np.float32), faixa * 1.2)
    c_bg = _conv_norm(croma, bg.astype(np.float32), faixa * 1.2)
    alfa = np.clip((croma - c_bg) / np.maximum(c_fg - c_bg, 8.0), 0.0, 1.0)
    alfa = np.where(fg, 1.0, np.where(bg, 0.0, alfa))
    alfa = np.where(ndi.binary_erosion(solido, iterations=2), 1.0, alfa).astype(np.float32)
    # descontaminacao: tira o cinza do fundo dos pixels da borda
    fundo_ok = (alfa < 0.02).astype(np.float32)
    fundo = np.stack([_conv_norm(rgb[..., c], fundo_ok, 8.0) for c in range(3)], axis=-1)
    a = alfa[..., None]
    cor = np.where(a > 0.02, (rgb - (1.0 - a) * fundo) / np.maximum(a, 0.02), rgb)
    cor = np.where(a >= 0.999, rgb, cor)
    viz = np.stack([_conv_norm(cor[..., c], (alfa > 0.6).astype(np.float32), 3.0) for c in range(3)], axis=-1)
    mistura = np.clip((alfa - 0.15) / 0.45, 0.0, 1.0)[..., None]
    cor = np.clip(viz * (1 - mistura) + cor * mistura, 0, 255)
    return Image.fromarray(np.dstack([cor, alfa * 255.0]).round().astype(np.uint8), "RGBA")


def matiz(rgb: np.ndarray) -> np.ndarray:
    mx, mn = rgb.max(-1), rgb.min(-1)
    return np.where(mx - mn > 1, 60 * (rgb[..., 1] - rgb[..., 2]) / np.maximum(mx - mn, 1), 0)


def recolorir(img: Image.Image) -> Image.Image:
    """Ganho por canal na pelagem (matiz de 3 a ~37 graus), do chocolate ao caramelo conforme a luz do pixel.
    O dourado da taca (~41 graus), a faixa turquesa e a lingua rosa ficam fora."""
    a = np.asarray(img).astype(np.float32)
    rgb = a[..., :3]
    h = matiz(rgb)
    sat = (rgb.max(-1) - rgb.min(-1)) / np.maximum(rgb.max(-1), 1)
    peso = np.clip((37.0 - h) / 3.0, 0, 1) * np.clip((h - 3.0) / 2.0, 0, 1) * np.clip((sat - 0.15) / 0.1, 0, 1)
    g_car = np.array(JOGO["caramelo"]) / np.array(GEMINI["caramelo"])
    g_cho = np.array(JOGO["chocolate"]) / np.array(GEMINI["chocolate"])
    t = np.clip((rgb.mean(-1) - 80.0) / 50.0, 0, 1)[..., None]
    ganho = g_cho * (1 - t) + g_car * t
    novo = rgb * (1 + (ganho - 1) * peso[..., None])
    return Image.fromarray(np.dstack([np.clip(novo, 0, 255), a[..., 3]]).round().astype(np.uint8), "RGBA")


def pes(alfa: np.ndarray) -> tuple[float, float, int]:
    """Centro x, largura e base dos pes (faixa de 30 px acima do ponto mais baixo da figura)."""
    m = alfa > 128
    base = int(np.nonzero(m.any(1))[0].max())
    cols = np.nonzero(m[base - 30:base - 5].any(0))[0]
    return (cols.min() + cols.max()) / 2, float(cols.max() - cols.min()), base


def transformar(img: Image.Image, k: float, de: tuple[float, float], para: tuple[float, float], tela: tuple[int, int, int, int]) -> Image.Image:
    """Escala `k` em volta do ponto `de`, que vai para `para`; devolve so a caixa `tela` (x0, y0, x1, y1)."""
    w, h = img.size
    grande = img.resize((round(w * k), round(h * k)), Image.LANCZOS) if k != 1 else img
    x0, y0, x1, y1 = tela
    out = Image.new("RGBA", (x1 - x0, y1 - y0), (0, 0, 0, 0))
    ox = round(para[0] - de[0] * k) - x0
    oy = round(para[1] - de[1] * k) - y0
    out.alpha_composite(grande, (max(ox, 0), max(oy, 0)), (max(-ox, 0), max(-oy, 0)))
    return out


def reduzir_ret(img: Image.Image, larg: int, alt: int) -> Image.Image:
    """reduzir() e para quadrados: poe num quadrado, reduz e recorta de volta."""
    lado = max(img.size)
    q = Image.new("RGBA", (lado, lado), (0, 0, 0, 0))
    q.paste(img, (0, 0))
    lado_saida = round(lado * larg / img.width)
    return reduzir(q, lado_saida).crop((0, 0, larg, alt))


def main() -> None:
    raiz = Path(sys.argv[1] if len(sys.argv) > 1 else AQUI.parent).resolve()
    origem = raiz / "orientacoes" / "retorno" / "imagens"
    arte = raiz / "arte" / "festa"
    saida = AQUI / "src" / "assets" / "festa"
    saida.mkdir(parents=True, exist_ok=True)
    for f in sorted(origem.glob("festa_*_gemini_01.*")):
        copiar(f, arte / f.name)
    copiar(raiz / "orientacoes" / "retorno" / "uso_comercial_gemini.txt", arte / "uso_comercial_gemini.txt")

    rec = {p: recolorir(recortar(Image.open(arte / f"festa_{p}_gemini_01.png"))) for p in POSES}
    alfa = {p: np.asarray(rec[p])[..., 3] for p in POSES}
    ax, aw, ab = pes(alfa["A"])
    bx, bw, bb = pes(alfa["B"])
    k_b = aw / bw
    # alto das orelhas da A (para a altura da capivara): o ponto mais alto da figura A fora da taca e a orelha
    topo_a = int(np.nonzero((alfa["A"] > 128).any(1))[0].min())
    escala = {"A": 1.0, "B": k_b, "C": k_b}
    apoio = {"A": (ax, ab), "B": (bx, bb), "C": (bx, bb)}  # a C e a B editada: mesmo enquadramento
    alvo = (ax, ab)
    # caixa que cobre as tres poses ja alinhadas, com 8 px de folga
    caixas = []
    for p in POSES:
        ys, xs = np.nonzero(alfa[p] > 8)
        k, (px, py) = escala[p], apoio[p]
        caixas.append((alvo[0] + (xs.min() - px) * k, alvo[1] + (ys.min() - py) * k,
                       alvo[0] + (xs.max() - px) * k, alvo[1] + (ys.max() - py) * k))
    tela = (int(min(c[0] for c in caixas)) - 8, int(min(c[1] for c in caixas)) - 8,
            int(max(c[2] for c in caixas)) + 9, int(max(c[3] for c in caixas)) + 9)
    alinhadas = {p: transformar(rec[p], escala[p], apoio[p], alvo, tela) for p in POSES}

    f = ALTURA / (ab - topo_a)
    larg, alt = round((tela[2] - tela[0]) * f), round((tela[3] - tela[1]) * f)
    finais = {p: reduzir_ret(alinhadas[p], larg, alt) for p in POSES}
    for p in POSES:
        finais[p].save(saida / f"festa_{p.lower()}.webp", "WEBP", lossless=False, quality=90, method=6, exact=False)

    # a taca erguida da B: dourado e turquesa acima do meio da figura
    b = np.asarray(finais["B"]).astype(np.float32)
    h = matiz(b[..., :3])
    ouro = (b[..., 3] > 128) & (((h > 37) & (h < 55)) | ((b[..., 2] > b[..., 0] + 20) & (b[..., 1] > b[..., 0] + 20)))
    ouro[alt // 2:] = False
    ys, xs = np.nonzero(ouro)
    medidas = {
        "largura": larg, "altura": alt,
        "peX": round((alvo[0] - tela[0]) * f, 1), "peY": round((alvo[1] - tela[1]) * f, 1),
        "alturaCapivara": ALTURA,
        "taca": {"x": int(xs.min()), "y": int(ys.min()), "w": int(xs.max() - xs.min() + 1), "h": int(ys.max() - ys.min() + 1)},
        "escalaB": round(k_b, 4),
    }
    (saida / "festa.json").write_text(json.dumps(medidas, indent=1) + "\n", encoding="utf-8")
    print(json.dumps(medidas))

    # a taca T: icone de 128 px, pelo caminho de exportar_icones.py
    taca = recortar(Image.open(arte / "festa_taca_gemini_01.png"))
    icone_arte = raiz / "arte" / "icones" / "icone_taca.png"
    if not icone_arte.exists():
        taca.save(icone_arte, optimize=True)
        copiar(arte / "festa_taca_gemini_01.txt", icone_arte.with_suffix(".txt"))
    reduzir(justo(Image.open(icone_arte).convert("RGBA"), 0.04), LADO_ICONE).save(AQUI / "src" / "assets" / "icones" / "icone_taca.png", optimize=True)

    # folha de conferencia: as tres poses sobre fundo escuro e os contornos sobrepostos
    folha = Image.new("RGBA", (larg * 4 + 50, alt + 20), (28, 34, 46, 255))
    for i, p in enumerate(POSES):
        folha.alpha_composite(finais[p], (10 + i * (larg + 10), 10))
    cores = {"A": (255, 90, 90), "B": (90, 200, 255), "C": (255, 230, 90)}
    sobre = Image.new("RGBA", (larg, alt), (0, 0, 0, 0))
    for p in POSES:
        m = np.asarray(finais[p])[..., 3] > 128
        borda = m & ~ndi.binary_erosion(m, iterations=2)
        camada = np.zeros((alt, larg, 4), np.uint8)
        camada[borda] = cores[p] + (255,)
        sobre.alpha_composite(Image.fromarray(camada, "RGBA"))
    folha.alpha_composite(sobre, (10 + 3 * (larg + 10), 10))
    d = ImageDraw.Draw(folha)
    y = 10 + medidas["peY"]
    d.line([(0, y), (folha.width, y)], fill=(255, 255, 255, 90))
    folha.convert("RGB").save(arte / "conferencia_festa.png")
    print(arte / "conferencia_festa.png")


if __name__ == "__main__":
    main()
