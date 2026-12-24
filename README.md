# ![Capivara Blocos](./.github/capa.jpg)

<p align="center">
  <a href="https://capivara.maonarodaweb.com.br/"><img src="./.github/botao.svg" alt="Jogar agora" width="168"></a>
</p>

Um banho termal, um tabuleiro de 8×8 e três peças por vez. Cada casa ocupada é uma capivara. Complete uma linha ou coluna para liberar espaço sem deslocar as outras peças.

**TypeScript · PixiJS · Capacitor · Cloudflare Workers · D1**

## Dois jeitos de jogar

- **Clássico** — Encaixe as peças sem girá-las e tente superar seu recorde. O navegador guarda a partida em andamento.
- **Banho do Dia** — Encare o desafio diário. Com o servidor configurado, o placar pode conferir a partida reproduzindo as jogadas.

A [lógica do tabuleiro](src/core/) é independente da [interface em PixiJS](src/ui/). Isso permite que o [servidor](servidor/) confira as jogadas e que os [robôs de teste](src/robo/) simulem partidas sem abrir o navegador.

## Como rodar

```bash
npm install
npm run dev      # abre o jogo em http://localhost:5173 (use --host para testar no celular pela rede)
npm test         # testes do núcleo
npm run build    # confere os tipos e gera a versão web em dist/
SINGLE=1 npx vite build --outDir dist-single   # gera um único index.html com tudo embutido
python ferramentas/exportar_figuras.py         # refaz as figuras da capivara a partir de ../arte/capivara/tons
```

### Servidor do Banho do Dia (local, sem conta da Cloudflare)

```bash
npm run servidor:banco   # cria a tabela do placar no D1 local (servidor/.wrangler)
npm run servidor         # o Worker em http://127.0.0.1:8787 (wrangler dev --local)
npm run dev:servidor     # o jogo com VITE_SERVIDOR (.env.servidor) apontando para ele
```

Sem `VITE_SERVIDOR` (o `npm run dev` de sempre) o jogo não chama servidor nenhum e o Banho fica sem a faixa.

### Medição do M1

Com `VITE_SERVIDOR`, o jogo manda os eventos do plano (estreia, sessões, partidas, Banho, compartilhar, amigos e compras) para `POST /eventos`, na tabela `eventos` do D1. Sem rede, eles ficam numa fila no aparelho. Nas configurações, a chave "Dados de uso" desliga a medição (o placar do Banho continua). Sem `VITE_SERVIDOR`, nada é gravado nem enviado.

```bash
npm run medicao                          # os cinco números do M1, do D1 local
npm run medicao -- --remote              # do D1 publicado (ambiente publicado do wrangler.toml)
npm run medicao -- --ignorar <código>    # tira aparelhos das contas (capivara-blocos.jogador)
```

O desenho está em `docs/superpowers/specs/2026-11-23-medicao-design.md`.

### Versão publicada

O jogo e o Worker do Banho vão juntos, no mesmo deploy, em https://capivara.maonarodaweb.com.br: o jogo em `/` (os arquivos de `dist-publicado`, servidos pelos assets do Worker) e o placar e os eventos em `/daily/*` e `/eventos`. Assim o jogo e o servidor estão sempre na mesma versão (o servidor refaz o Banho com o mesmo núcleo). A configuração é o `[env.publicado]` de `servidor/wrangler.toml`, com o D1 da conta; o `database_id = "local"` do topo continua servindo ao `npm run servidor`.

```bash
npm run publicar:banco    # migrações novas no D1 da conta (--remote)
npm run publicar          # build com .env.publicado (VITE_SERVIDOR) e deploy
```

`servidor/publico/_headers` vai só no build publicado: o `no-transform` impede a Cloudflare de injetar o script do Web Analytics da zona.

### Robô de economia

Três robôs (aleatório, meio-termo e guloso) jogam o Clássico no núcleo do jogo, em cinco versões do gerador de peças. Para cada uma, o comando mostra jogadas por partida, duração estimada, partidas curtas, laranjinhas, amigos e pontos. Depois simula a semana de um testador, com o Banho do Dia, as missões e os amigos repetidos, e mostra em que dia ele junta 150, 400 e 1.100 laranjinhas. Roda direto no Node, sem servidor.

```bash
npm run robo                                          # 2.000 partidas por robô e por versão
npm run robo -- --partidas 500 --segundos 4 --por-dia 6 --testadores 100 --p 0.2
```

A lógica fica em `src/robo/`. As versões do gerador são `SpawnRules` passadas ao `Game`, e o jogo usa sempre `DEFAULT_SPAWN_RULES`. O desenho está em `docs/superpowers/specs/2026-11-23-robo-design.md`.

## Estrutura

| Pasta | O que tem |
| --- | --- |
| `src/core/` | Regras do jogo em TypeScript puro: peças, tabuleiro, pontuação, gerador com semente, partida e reexecução. Não depende de PixiJS nem do navegador. |
| `src/ui/` | Tela em PixiJS: posições, capivara em camadas, arrastar e soltar, animações. |
| `src/assets/` | Água, linha d'água e laranja provisórias (300 px por célula). |
| `src/assets/capivara/` | A capivara aprovada: 4 poses × 4 tons, em pastas por lado (44, 88, 132 e 176 px). Arquivos gerados; a origem são os PNGs de 768 px em `../arte/capivara/tons/`. |
| `ferramentas/` | `exportar_figuras.py`, que gera `src/assets/capivara/` a partir da arte (Python com Pillow e numpy). |
| `servidor/` | O Worker do Banho do Dia (`src/regra.ts` sem Cloudflare, `src/conferir.ts` que refaz o Banho gastando pouca CPU, `src/worker.ts` com o D1) e a tabela do placar (`migrations/`). Usa o mesmo núcleo para refazer as jogadas. |
| `src/robo/` | O robô de economia (`npm run robo`): robôs, partidas, resumo e a semana de um testador. Sem DOM. |
| `tests/core/` | Testes do núcleo (Vitest). |
| `tests/e2e/` | Teste opcional que joga no navegador com Playwright. |
| `docs/superpowers/plans/` | Plano de implementação do M0. |

## Registro da primeira versão (M0)

As regras abaixo descrevem o protótipo original. Veja os ajustes posteriores no final desta seção.

- Tabuleiro 8×8, bandeja de 3 peças sem rotação, 27 formas.
- Pontuação `10·n + 100·L²·M`, combo e bônus de banho vazio.
- Gerador com semente: bandejas 1 a 10 sempre cabem; depois, ao menos 1 peça cabe; peças pequenas pesam o dobro acima de 60% de ocupação; 25% das bandejas trazem uma peça que fecha fileira.
- Laranjinhas (1 em cada 8 capivaras) e contador.
- Prévia do encaixe, brilho da fileira que vai fechar, capivara que boia (em pixels inteiros da tela, para não perder nitidez), se assusta com o tabuleiro cheio e dorme após 20 s sem toque, soltando um "z".
- Recorde e partida em andamento guardados no navegador.
- `replay(seed, moves)` refaz a partida a partir da semente e das jogadas (base da conferência de placar no servidor).
- Partida de estreia: na primeira abertura, uma linha quase cheia e uma jogada guiada mostram a regra ("linha ou coluna cheia some, o resto fica onde está"). O botão "?" reabre a explicação.

### Fora do escopo inicial do M0

Banho do Dia, servidor, amigos, loja, missões, ajudas (reviver, troca, chuveirada), som e anúncios.

### Ajustes posteriores ao protótipo

- Peças de 4 e 5 de comprimento aparecem um pouco menores que 0,6 na bandeja, para não invadir o espaço vizinho.
- A orelha que mexe não foi feita: cada pose é uma imagem única.
- A capivara não pisca: na arte aprovada o olho já é um traço, e as pálpebras do desenho antigo foram removidas.
- Os tons de pelagem são arquivos prontos (um PNG por pose e tom), não tintura em código.
- A figura da capivara é escolhida pelo tamanho real da célula na tela (pontos × escala da janela × densidade): o jogo usa o menor lado exportado que cobre a célula e troca de lado se a janela mudar de tamanho.
- O botão do canto superior esquerdo recomeça a partida (no plano ele será o de configurações).
- Depois do robô de economia (2026-11-24), o dono aprovou mudanças no gerador e na renda:
  - as bandejas 1 a **20** sempre cabem;
  - as peças pequenas pesam o dobro acima de **50%** de ocupação;
  - **40%** das bandejas trazem uma peça que fecha fileira;
  - a laranjinha vem em **1 em cada 10** capivaras;
  - o amigo repetido vale **5**.

  Os valores do plano ficam em `PLAN_SPAWN_RULES`, para o robô comparar.

---

[Mais projetos de Alexandre Iglesias Rodrigues](https://github.com/airodrigues)
