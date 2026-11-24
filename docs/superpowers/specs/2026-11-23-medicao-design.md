# Medição do M1 — desenho

2026-11-23 · aprovado na conversa com o dono, pedaço por pedaço; este documento junta o que foi combinado.

## Para que serve

O M1 termina num teste com 50 a 100 conhecidos jogando a versão web. A decisão de seguir, ajustar ou repensar sai de cinco números (plano, "Métricas e critérios de decisão"):

1. voltou no dia seguinte;
2. voltou no 7º dia;
3. duração média da sessão;
4. primeira limpeza em até 30 s;
5. jogou o Banho do Dia, entre quem voltou.

A medição existe para que esses cinco números saiam confiáveis, e o dono consiga lê-los com um comando. Eventos que não ajudam a produzir os números, ou a entender um número ruim, não são o foco.

## Metas, não metas e anti-metas

- **Metas:**
  - os eventos da tabela "Eventos registrados" do plano, menos os de anúncio, gravados no D1 do Worker do Banho;
  - mais um evento de sessão e o comando `npm run medicao`, que imprime os cinco números com o veredito do plano.
- **Não metas:**
  - painel web;
  - Firebase, que fica para o app do M2 (ver "Abordagens");
  - eventos de anúncio (o jogo não tem anúncio até o M3);
  - consentimento formal, que vem no M3 com os anúncios;
  - publicar, que é a última atividade do M1, em outra sessão.
- **Anti-metas (seria fracasso mesmo funcionando):**
  - a medição atrasar ou mudar a primeira abertura (o jogo abre direto no tabuleiro, sem pedido nenhum);
  - travar ou deixar lento o jogo sem rede;
  - mandar qualquer coisa sem `VITE_SERVIDOR`, ou mandar evento de medição com a chave "Dados de uso" desligada;
  - guardar IP, aparelho, navegador ou qualquer dado pessoal.

## Abordagens consideradas

| Abordagem | A favor | Contra |
| --- | --- | --- |
| **A. Firebase Analytics (GA4 na web)**, como diz o plano | Relatórios de retenção prontos | Com 50 a 100 pessoas, o Google esconde grupos pequenos dos relatórios ([coortes](https://support.google.com/analytics/answer/9670133?hl=en), [limites](https://support.google.com/analytics/answer/9383630?hl=en)). Bloqueadores barram o GA, e as estimativas vão de 10% a 40% das pessoas. Pede projeto na conta Google e cookies do Google. O app do M2 usaria o plugin nativo do Capacitor, não o SDK web. |
| **B. Eventos no Worker do Banho, numa tabela do D1** | Mesmo endereço do jogo na versão publicada (bloqueador não barra). Dados completos, sem terceiros e sem cookies. Reaproveita o Worker, o D1 e o código anônimo. | É preciso escrever as contas dos cinco números. Não há painel. Desvia do plano. |
| C. As duas | Treina o Firebase antes do app | O dobro do trabalho e mais terceiros, sem ganho nos números |

**O dono escolheu a B.** Os nomes dos eventos seguem o estilo do Firebase (`minusculas_com_sublinhado`, dados com nomes curtos), para o app do M2 ligar o Firebase sem mudar os pontos do jogo que registram.

## Decisões do dono

- **Destino:** o Worker do Banho, numa tabela nova do D1 (abordagem B).
- **Consentimento:**
  - o convite aos testadores avisa que o jogo registra, de forma anônima, como ele é jogado;
  - nas configurações, uma chave "Dados de uso" vem ligada, e quem desligar não manda mais nada;
  - nada aparece na primeira abertura.
- **Eventos, dados e contas:** como na proposta abaixo ("nada, pode seguir").
- **A chave vale só para a medição.** O placar do Banho (`/daily/score` e `/daily/rank`) continua igual com ela desligada, e quem desliga continua vendo a faixa.
- **Quem desliga continua nos grupos, sem aviso:**
  - desligar não manda nenhum último evento;
  - nos números, essa pessoa conta como quem não voltou;
  - a saída do comando lembra que esse desvio puxa a retenção para baixo.

## Regras gerais

- **Sem `VITE_SERVIDOR`, o jogo não grava nem envia nenhum evento.**
  - A medição nem guarda fila.
  - A chave "Dados de uso" não aparece nas configurações.
  - O `npm run dev` e o `npm run build` normais continuam mudos, como o Banho hoje.
- **Chave "Dados de uso":**
  - fica em `capivara-blocos.medicao`, com `'0'` para desligada (o padrão, sem nada guardado, é ligada);
  - desligar apaga a fila e para tudo, inclusive a sessão em andamento;
  - religar volta a registrar daí em diante, sem `primeira_abertura` nova.
- **Jogador:** o mesmo código anônimo do placar (`capivara-blocos.jogador`, `playerId()` em `gameView.ts`).
- **O servidor guarda só:** o jogador, um id do evento, o nome, os dados, a hora do aparelho e a hora de chegada. Não guarda IP, cabeçalhos, aparelho nem navegador.
- **Sem rede:**
  - os eventos ficam numa fila no aparelho (`capivara-blocos.medicao-fila`) e vão no próximo envio;
  - a hora gravada é a do momento do evento, não a do envio, e é por ela que a volta de quem jogou offline conta no dia certo;
  - a fila tem teto de 500 eventos; passando disso, os mais antigos saem, mas `primeira_abertura` e `primeira_limpeza` nunca saem.
- **Envio:**
  - em lotes de até 100 eventos, num `POST /eventos` com o corpo em JSON e `Content-Type: text/plain`, para não ter a pergunta prévia de CORS no teste local, onde o jogo e o Worker estão em portas diferentes;
  - vai ao abrir o jogo, a cada 60 s com o jogo visível e algo na fila, e ao esconder a página (`visibilitychange` para `hidden` e `pagehide`), com `keepalive`;
  - um envio de cada vez;
  - o evento só sai da fila quando o servidor responde 200;
  - recusa de formato (400 ou 413) tira o lote da fila, para ele não ficar preso; qualquer outra resposta, ou falta de rede, mantém.
- **Repetição:** cada evento tem um id sorteado no aparelho. O servidor grava com `INSERT ... ON CONFLICT DO NOTHING` na chave (jogador, id), então um reenvio não duplica.
- **Dia:** o dia de cada evento é o de Brasília (UTC−3, `brasiliaDay` de `servidor/src/regra.ts`), calculado pela hora do aparelho. Se essa hora vier mais de 24 h à frente da hora de chegada, vale a hora de chegada.

## Eventos

| Evento | Quando | Dados |
| --- | --- | --- |
| `primeira_abertura` | o tabuleiro aparece pela primeira vez num aparelho que nunca viu a estreia (sem `capivara-blocos.tutorial-visto`) e nunca mandou esse evento | nenhum |
| `primeira_limpeza` | a primeira fileira limpa depois de `primeira_abertura` (na estreia, é a jogada guiada) | `segundos`: tempo com o jogo visível desde a primeira abertura, com uma casa decimal |
| `abertura` | cada sessão que começa (ver "Sessão"), inclusive a primeira | nenhum |
| `sessao` | quando a sessão termina (ver abaixo) | `segundos` (inteiro) e `inicio` (hora em que começou) |
| `partida_inicio` | uma partida nova começa (Clássico, estreia revista ou Banho novo). Retomar uma guardada não conta. | `partida`, `modo` (`classico` ou `banho`) |
| `partida_fim` | a partida acaba (a jogada que fecha o tabuleiro) | `partida`, `modo`, `pontos`, `jogadas`, `segundos` |
| `reviver_oferecido` | o painel de fim mostra o reviver; uma vez por partida, mesmo recarregando | `partida`, `forma: 'laranjinhas'`, `falta` (laranjinhas que faltam, 0 se dá) |
| `reviver_aceito` | o reviver foi pago e usado | `partida`, `forma: 'laranjinhas'` |
| `banho_inicio` | um Banho do Dia novo começa (não ao retomar) | `dia` |
| `banho_fim` | o Banho acaba | `dia`, `pontos`, `jogadas` |
| `banho_faixa` | a faixa do Banho chega do servidor pela primeira vez para aquele dia (pode não chegar: menos de 5 jogadores, sem rede) | `dia`, `faixa`, `jogadores` |
| `compartilhar` | o toque em "Compartilhar" termina | `resultado`: `compartilhou`, `salvou` ou `cancelou`. A web não informa o destino. |
| `amigo` | um amigo é coletado | `amigo`, `novo` (true/false) |
| `compra` | laranjinhas gastas | `item` (o acessório, ou `troca`, `chuveirada`, `reviver`) e `preco` |

- **`partida`** é um código da partida: o modo e a semente (`classico-123456`, `banho-2026-11-23`).
- **Duração da partida:** é o tempo com o jogo visível e a partida na tela. Ela fica guardada no aparelho por partida e continua de onde parou quando a partida é retomada, mesmo em outro dia.
- **Depois de um reviver:** a mesma partida pode mandar um segundo `partida_fim`. Nas contas vale o último de cada `partida`.
- **No Banho:** a partida também manda `partida_inicio` e `partida_fim` com `modo: 'banho'`. `banho_inicio` e `banho_fim` são os eventos próprios do plano.

### Sessão

- **A sessão é o tempo com o jogo visível.**
- Esconder a página e voltar em menos de 5 minutos continua a mesma sessão. Com mais de 5 minutos escondida, a sessão anterior termina na hora em que a página foi escondida, e começa outra.
- Um trecho de mais de 60 s sem nenhum toque conta como 60 s, para não inflar a média com a tela esquecida ligada.
- Mais de 5 minutos sem toque com o jogo na frente também encerra a sessão: o próximo toque abre outra. Assim, a aba deixada aberta durante a noite conta a volta do dia seguinte. (Depois da revisão independente.)
- Ao esconder a página, sai um retrato da sessão (`sessao` com o tempo até ali e o mesmo `inicio`), para a última sessão de quem não volta não se perder. Nas contas vale o maior retrato de cada sessão, pelo `inicio`. (Depois da revisão independente.)
- O andamento fica guardado no aparelho (`capivara-blocos.medicao-sessao`: início, tempo contado e hora do último toque ou da última vez visível).
  - Se a aba for fechada sem aviso, como acontece no celular, a sessão é fechada e mandada na próxima abertura.
  - O fim conta até a última vez que o jogo estava visível.
- Sessão com menos de 1 s contado não é mandada.

## Os cinco números (`npm run medicao`)

- **Estreia de um jogador:** o dia de Brasília do `primeira_abertura` dele.
  - Jogadores sem `primeira_abertura` ficam fora de todos os números. São os aparelhos que já tinham o jogo antes da medição, como os do dono.
- **Só conta quem jogou:** quem estreou sem nenhuma jogada fica fora de todos os números, e o comando mostra quantos foram.
  - Jogada é ter `primeira_limpeza`, `partida_fim`, `banho_inicio` ou uma `sessao` de mais de 60 s.
  - Sem toque, o relógio da sessão para 60 s depois da abertura. Recarregar a página ou voltar à aba também reinicia esses 60 s, então uma sessão maior é quase sempre de quem tocou, mas não sempre.
  - Motivo: no dia da publicação, robôs de busca abriram o jogo e mandaram só `primeira_abertura`, `abertura` e `partida_inicio`, às vezes com uma `sessao` de poucos segundos. Cada um contava como jogador que nunca voltou.
  - Efeito colateral aceito pelo dono (24/11): quem mexeu em peças por menos de 60 s, não limpou fileira e saiu também fica fora, o que puxa um pouco para cima a retenção e a limpeza em 30 s.
- **Dia ativo:** um dia em que o jogador começou uma sessão, ou seja, o dia de um `abertura` (ou do `primeira_abertura`).
  - Só o começo conta: quem estreia às 23h50 e joga sem parar até 0h20 não "voltou no dia seguinte".
  - `abertura` vai na fila logo que a sessão começa, e não depende do fim da sessão ser mandado.
  - (Escolha minha, depois da leitura independente.)

| Número | Conta | Quem entra |
| --- | --- | --- |
| Voltou no dia seguinte | parte de quem teve dia ativo em estreia + 1 | quem estreou até anteontem (o dia seguinte já acabou) |
| Voltou no 7º dia | parte de quem teve dia ativo em estreia + 7, exatamente | quem estreou há pelo menos 8 dias |
| Duração média da sessão | média dos `segundos` de `sessao` | todas as sessões dos jogadores com estreia |
| Primeira limpeza em até 30 s | parte com `primeira_limpeza.segundos` ≤ 30; sem `primeira_limpeza` conta como "não" | todos com estreia |
| Banho do Dia entre quem voltou | parte com pelo menos um `banho_inicio` em qualquer dia | quem teve algum dia ativo depois da estreia |

- **O comando imprime, para cada número:** o valor, o tamanho do grupo e o veredito pelas faixas do plano (seguir, ajustar e testar de novo, repensar).
  - Também imprime, como apoio: jogadores com estreia, quantos estrearam sem jogada, a duração mediana da sessão, a parte que concluiu o Banho entre quem voltou e os resultados do `compartilhar`.
- **De onde lê:** por padrão, o D1 local (`--local`). Com `--remote`, o publicado.
- **Robôs:** jogadores com código começando por `robo-teste-` ficam de fora, para os robôs da publicação não contarem.
- **`--ignorar <código>[,<código>...]`** tira das contas os aparelhos do dono ou de quem ajuda, quando abertos num navegador limpo. O código está em `localStorage['capivara-blocos.jogador']`. (Escolha minha.)
- **A conta fica numa função pura testada** (eventos em lista, data de hoje, números de saída). O comando só busca as linhas e imprime.

## Partes técnicas

- **Cliente:** `src/ui/medicao.ts`, sem DOM nem PixiJS, como `placar.ts`.
  - O armazenamento, o relógio, o `fetch` e o sorteio de ids entram por parâmetro.
  - Cuida da fila, do envio, da sessão, da primeira abertura e limpeza e das durações de partida.
  - O `gameView.ts` só chama `registrar(nome, dados)` e os ganchos de visível, escondido e toque.
  - O `main.ts` ou o `gameView.ts` liga `visibilitychange` e `pagehide`.
  - Sem `VITE_SERVIDOR`, é um objeto que não faz nada.
- **Servidor:**
  - rota `POST /eventos` em `servidor/src/regra.ts`, com uma interface `Eventos` (D1 no Worker, memória nos testes), como `Placar`;
  - migração `servidor/migrations/0002_eventos.sql` com a tabela `eventos`: `jogador`, `id`, `nome`, `dados` em JSON texto, `hora` do aparelho, `chegada` e `dia` de Brasília, com a chave (jogador, id) e índice por nome;
  - um lote é gravado com `batch` do D1;
  - **o que o servidor confere:**
    - jogador no formato do placar;
    - até 100 eventos e 64 KB;
    - nome numa lista fechada;
    - dados como objeto de até 1 KB;
    - id de 8 a 64 caracteres;
    - hora como número.
  - **Respostas:** 200 `{ gravados }`; 400 fora do formato; 413 grande demais; 503 se o D1 falhar, que o jogo trata como sem rede.
- **Comando:** `npm run medicao` roda um script que pede as linhas ao D1 com `wrangler d1 execute ... --json` e passa para a função pura.
- **Configurações:** a linha "Dados de uso" com a mesma chave das linhas de Música e Efeitos, só quando há servidor. O painel cresce para caber.
- **Limites do plano gratuito:**
  - 100 pessoas × uns 150 eventos por dia dão perto de 15 mil linhas gravadas, contra 100 mil;
  - com lotes, são poucas requisições por pessoa.

## Testes e conferência

- `tests/ui/medicao.test.ts`: fila, lotes, ids, teto, sem servidor sem nada, chave desligada, sessão (5 min, 60 s sem toque, fechada na próxima abertura), primeira abertura e limpeza, duração de partida retomada.
- `tests/servidor/eventos.test.ts`: a rota (formatos, limites, repetição, 503) e a função dos cinco números com jogadores inventados.
- No navegador (Edge sem tela, wrangler local). O modelo é `placar.mjs`, fora do repositório, em `side-session-notes\local_b3a9b446-...\scripts-servidor\`. Confere:
  - estreia, primeira limpeza, partida, Banho, compartilhar e sessão chegam ao D1;
  - sem rede, ficam na fila e chegam depois;
  - sem `VITE_SERVIDOR`, nenhum pedido;
  - com a chave desligada, nenhum `/eventos`, e o placar do Banho igual;
  - console sem erro.
- `npm test`, `npx tsc --noEmit` e `npm run build` passando, e o build `SINGLE=1` também.

## O que fica para quem constrói

- Os nomes de funções e o desenho interno de `medicao.ts`.
- O texto exato da linha nas configurações ("Dados de uso") e o tamanho novo do painel, combinando com as linhas que já existem.
- O formato da saída de `npm run medicao`, desde que mostre o valor, o grupo e o veredito.
