# Robô de economia (pequeno) — desenho

Data: 2026-11-23. Tamanho: mudança pequena.

## Por quê
O dono diz que a partida do Clássico "acaba rápido, poucos minutos no máximo". A duração da sessão é um dos cinco números
do M1 (meta: 5 min ou mais), e o teste com 50 a 100 pessoas só mostra uma versão do jogo. O robô responde, antes do
teste e em minutos:

1. Quanto dura uma partida para jogadores de três níveis.
2. Quantas laranjinhas saem por partida e em quantos dias um testador compra cada coisa da loja.
3. Quanto cada versão do gerador de peças muda os dois números acima.

## Não é
- As 10 mil partidas e a tabela inteira de preços do plano. Isso fica para depois do teste, com dados de gente.
- Um robô que compra ajudas. Os robôs não gastam laranjinhas.
- Uma previsão de retenção.
- Uma mudança no jogo. Pesos do gerador e preços só mudam com o OK do dono, depois de ver os números.

## Jeito escolhido (entre 3)
1. **Escolhido:** as regras do gerador viram um parâmetro do núcleo, com os valores de hoje como padrão. O robô usa o
   mesmo código que o jogo.
2. Descartado: o robô ter uma cópia do gerador. A cópia se afasta do original sem ninguém ver.
3. Descartado: medir só o gerador de hoje. Cada versão pediria editar o jogo e desfazer, com muito trabalho de outras
   sessões ainda sem commit.

## Como fica
- **Regras do gerador (`src/core/spawner.ts`):** `SpawnRules` com `guaranteedTrays` (10), `crowdedOccupancy` (0,6),
  `smallPieceWeight` (2) e `lineCompleterChance` (0,25). `DEFAULT_SPAWN_RULES` guarda esses valores. `nextTray` e
  `drawTray` recebem as regras como último parâmetro opcional. `new Game(seed, mode, rules?)`: o jogo nunca passa
  `rules`, então partidas, partidas salvas, `replay` e o Banho do Dia ficam iguais. O Banho não usa essas regras, e a
  partida salva não guarda as regras.
- **Os robôs (`src/robo/`, sem DOM):**
  - **Aleatório:** qualquer jogada válida.
  - **Guloso:** olha só a jogada atual. Cada linha que a jogada fecha vale 100, e cada lado da peça que encosta em
    capivara ou na borda vale 1. O desempate é sorteado.
  - **Meio-termo:** o guloso que, com chance `p`, faz uma jogada aleatória. `p` é ajustado uma vez, no gerador de hoje,
    para a mediana ficar perto de 50 jogadas, e depois não muda entre as versões. Assim a comparação vale.
  - Cada robô tem um sorteio próprio, com semente. A mesma rodada dá sempre os mesmos números.
- **As versões do gerador:** hoje; garantia até a bandeja 20; peças pequenas a partir de 50%; peça que fecha fileira
  em 40% das bandejas; as três juntas.
- **As partidas:** 2.000 por robô e por versão, nas mesmas sementes em todas as versões. Dá para mudar com `--partidas`.
- **A semana de um testador:** 7 dias com 4 partidas do Clássico por dia (`--por-dia`), mais o Banho do Dia jogado pelo
  mesmo robô (+20) e as missões de verdade (`drawMissions` e `advanceMissions`, contadas nas jogadas, +10 cada). O álbum
  começa vazio: amigo novo vai para o álbum, amigo repetido rende +15. Feito para centenas de testadores, só na versão
  de hoje. Não há anúncio e não há compra.
- **O que sai (`npm run robo`, no terminal):**
  - por robô e por versão: jogadas por partida (mediana, 10% e 90%), duração estimada a 3 s por jogada
    (`--segundos`), quantas partidas ficam abaixo de 30 jogadas, laranjinhas e amigos por partida, e pontos (mediana);
  - na semana: laranjinhas por dia e em que dia o testador típico junta 150 (um comum), 400 (um raro) e 1.100 (a loja
    toda), além de quantos testadores chegam a cada valor em 7 dias.
- **Como roda:** `node ferramentas/robo.ts` direto no Node, sem instalar nada. Um gancho pequeno de importação
  completa o `.ts` que falta nos imports do núcleo.
- **No jogo:** `partida_fim` passa a levar `laranjas` (as laranjinhas daquela partida, o mesmo "+N nesta partida").
  Assim o teste com pessoas confere a economia de verdade.
- **Testes:**
  - com as regras padrão, a mesma semente dá as mesmas bandejas de antes;
  - uma regra diferente muda a garantia;
  - os robôs só fazem jogadas válidas e repetem a partida com a mesma semente;
  - as contas do resumo, com números pequenos feitos à mão;
  - o campo `laranjas` no `partida_fim`.
  - `npm test`, `npx tsc --noEmit` e `npm run build` continuam passando.

## Fica para quem constrói
Nomes internos, o formato exato da tabela, quantos testadores simular (o bastante para a rodada inteira levar no
máximo uns 2 minutos) e o valor de `p`.

## Atualização (2026-11-24, depois dos números)
- O dono aprovou mudanças no jogo:
  - as regras do gerador agora são as três juntas: 20 bandejas, 50% e 40% (`DEFAULT_SPAWN_RULES`). As do plano ficaram
    em `PLAN_SPAWN_RULES`;
  - a laranja vem em 1 de cada 10 capivaras;
  - o amigo repetido vale 5.
- A revisão final mostrou que a chance de laranja muda também as peças do Banho do Dia, não só as laranjas. Então o
  Banho **não** fica igual, ao contrário do que diz "Como fica": um Banho jogado antes da mudança deixa de conferir, e
  cliente e servidor precisam ser publicados juntos. Os testes com bandejas gravadas (Clássico e Banho) avisam a
  próxima mudança.
