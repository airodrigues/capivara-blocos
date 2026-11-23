# Capivara Blocos — protótipo M0

Puzzle de blocos 8×8 em que cada célula é uma capivara num banho termal. Este é o marco M0 do plano: uma partida completa do modo Clássico, jogável no navegador, com arte provisória.

## Como rodar

```bash
npm install
npm run dev      # abre o jogo em http://localhost:5173 (use --host para testar no celular pela rede)
npm test         # testes do núcleo
npm run build    # confere os tipos e gera a versão web em dist/
SINGLE=1 npx vite build --outDir dist-single   # gera um único index.html com tudo embutido
python ferramentas/exportar_figuras.py         # refaz as figuras da capivara a partir de ../arte/capivara/tons
```

## Estrutura

| Pasta | O que tem |
| --- | --- |
| `src/core/` | Regras do jogo em TypeScript puro: peças, tabuleiro, pontuação, gerador com semente, partida e reexecução. Não depende de PixiJS nem do navegador. |
| `src/ui/` | Tela em PixiJS: posições, capivara em camadas, arrastar e soltar, animações. |
| `src/assets/` | Água, linha d'água e laranja provisórias (300 px por célula). |
| `src/assets/capivara/` | A capivara aprovada: 4 poses × 4 tons, em pastas por lado (44, 88, 132 e 176 px). Arquivos gerados; a origem são os PNGs de 768 px em `../arte/capivara/tons/`. |
| `ferramentas/` | `exportar_figuras.py`, que gera `src/assets/capivara/` a partir da arte (Python com Pillow e numpy). |
| `tests/core/` | Testes do núcleo (Vitest). |
| `tests/e2e/` | Teste opcional que joga no navegador com Playwright. |
| `docs/superpowers/plans/` | Plano de implementação do M0. |

## O que está no M0

- Tabuleiro 8×8, bandeja de 3 peças sem rotação, 27 formas.
- Pontuação `10·n + 100·L²·M`, combo e bônus de banho vazio.
- Gerador com semente: bandejas 1 a 10 sempre cabem; depois, ao menos 1 peça cabe; peças pequenas pesam o dobro acima de 60% de ocupação; 25% das bandejas trazem uma peça que fecha fileira.
- Laranjinhas (1 em cada 8 capivaras) e contador.
- Prévia do encaixe, brilho da fileira que vai fechar, capivara que boia (em pixels inteiros da tela, para não perder nitidez), se assusta com o tabuleiro cheio e dorme após 20 s sem toque, soltando um "z".
- Recorde e partida em andamento guardados no navegador.
- `replay(seed, moves)` refaz a partida a partir da semente e das jogadas (base da conferência de placar no servidor).
- Partida de estreia: na primeira abertura, uma linha quase cheia e uma jogada guiada mostram a regra ("linha ou coluna cheia some, o resto fica onde está"). O botão "?" reabre a explicação.

## O que ficou fora

Banho do Dia, servidor, amigos, loja, missões, ajudas (reviver, troca, chuveirada), som e anúncios.

## Diferenças em relação à especificação

- Peças de 4 e 5 de comprimento aparecem um pouco menores que 0,6 na bandeja, para não invadir o espaço vizinho.
- A orelha que mexe não foi feita: cada pose é uma imagem única.
- A capivara não pisca: na arte aprovada o olho já é um traço, e as pálpebras do desenho antigo foram removidas.
- Os tons de pelagem são arquivos prontos (um PNG por pose e tom), não tintura em código.
- A figura da capivara é escolhida pelo tamanho real da célula na tela (pontos × escala da janela × densidade): o jogo usa o menor lado exportado que cobre a célula e troca de lado se a janela mudar de tamanho.
- O botão do canto superior esquerdo recomeça a partida (no plano ele será o de configurações).
