# Ranking do Clássico e festa do 1º lugar: desenho

Data: 24/11/2026. Conversa de design com o dono do jogo.

- Este documento não está commitado: commit só com o OK dele.
- Passou por uma leitura independente. As três dúvidas dela estão resolvidas como decisões minhas nas seções 6 e 7:
  - o reviver no painel de fim;
  - a medição local da CPU;
  - a partida feita num núcleo antigo.

## 1. Intenção

O dono quer que as pessoas **corram atrás dos primeiros lugares**. Para isso o jogo ganha:

- uma **tela de ranking** do modo Clássico, com apelidos automáticos;
- uma **festa** quando uma partida põe o jogador em 1º lugar da semana: a capivara de pé, pulando 3 vezes e erguendo uma taça, com fogos de artifício ao fundo, por uns 4 segundos.

Hoje há uns 3 jogadores, e isso não muda o desenho: o ranking aparece com 3 ou com 300. Começa com top 10 e pode ir a top 100 se o jogo crescer, mas isso fica para depois.

## 2. Metas, não-metas e antimetas

**Metas**
- O ranking mede **habilidade**: só partidas do Clássico **sem nenhuma ajuda**.
- **Ninguém consegue mandar um placar inventado.** O servidor refaz a partida e grava os pontos que ele mesmo calculou, como já faz no Banho do Dia.
- **Nenhum dado pessoal e nada para moderar.** O apelido é sorteado pelo servidor, e o jogador não escolhe nem edita.
- A festa é **curta**, com uns 4 s; um toque pula. Ela tem de parecer animação de verdade, e não uma figura arrastada.

**Não-metas (agora)**
- Top 100, amigos, ranking por país, ranking do Banho do Dia. O Banho continua como está, com a faixa "melhor que X%".
- Trocar o apelido, escolher o apelido ou ter foto.
- Fechar a trapaça por robô ou por semente escolhida (ver 8).

**Antimetas (falhou, mesmo funcionando)**
- O topo ficar com quem tem mais laranjinhas, em vez de com quem joga melhor.
- Uma partida boa ser contada várias vezes, ou travar o topo por semanas.
- Uma partida válida sumir sem aviso, por exemplo por estourar o limite de CPU do servidor.
- Um apelido ofensivo ou constrangedor.

## 3. Restrições

- Jogo em TypeScript + PixiJS v8 + Vite, em `capivara-blocos/`. Servidor em Cloudflare Worker + D1 (`servidor/`), publicado em capivara.maonarodaweb.com.br. O app Android (Capacitor) leva o jogo embutido.
- **Plano grátis da Cloudflare** (escolha do dono: começar nele e medir):
  - 10 ms de CPU por pedido;
  - 100 mil pedidos por dia;
  - no D1, 5 milhões de linhas lidas e 100 mil linhas gravadas por dia.
- Se não couber, a saída é o **Workers Paid**, de US$ 5 por mês. Ele inclui:
  - 10 milhões de pedidos e 30 milhões de ms de CPU por mês;
  - até 30 s de CPU por pedido (o padrão);
  - no D1, 25 bilhões de linhas lidas e 50 milhões gravadas por mês.

  Assinar é ação do dono, na conta dele.
- Publicar, commitar e mexer no D1 só com o OK explícito do dono. `wrangler deploy` sempre com `--env publicado`. Jogo e servidor sobem juntos, porque o servidor refaz a partida com o mesmo núcleo.
- O app compara a impressão do núcleo com o `versao.json` antes de mandar o Banho (`esperaAtualizar` em `gameView.ts`). O envio ao ranking passa pela mesma trava.
- A arte do jogo é a do ChatGPT (`arte/capivara/capi_*.png`, de lado, vinil). A festa usa arte nova, pedida em `orientacoes/orientacoes_festa_do_ranking.md` (na raiz, fora do repositório).

## 4. Caminhos considerados

**Para a festa:**

| Caminho | Como | Por que sim ou não |
| --- | --- | --- |
| **A, o escolhido** | Animação no Pixi com 2 poses novas (taça no peito; taça erguida), mais uma opcional (no ar), achatar e esticar em código, sombra, tremor, brilho na taça, fogos e confete no sistema de partículas | Igual no site e no app, com fundo transparente, leve (um tom só) e no traço da arte atual. Depende da arte nova. |
| B | Animação no Pixi só com a `capi_parada` e uma taça flutuando | Leve, mas a capivara não "ergue" a taça: parece colada. |
| C | Vídeo WebM curto | O dono pensou nele. O fundo transparente falha no iPhone e no Safari, pesa 0,5 a 1 MB, precisa ser produzido fora e foge do traço do jogo. |

**Para o ranking:**
- Clássico com ajudas: descartado. A chuveirada não tem limite por partida e é paga com laranjinhas, cujo saldo fica só no aparelho e não pode ser conferido.
- Ranking de todos os tempos: descartado. Um placar alto trava o topo por meses.
- O escolhido: **semanal e anual**.

## 5. O que o dono decidiu

1. **Modo:** só o Clássico, e só partidas **sem nenhuma ajuda**. Contam como ajuda:
   - a troca de bandeja;
   - a chuveirada;
   - o reviver.

   Ao usar a primeira ajuda numa partida, o jogo avisa uma vez que ela sai do ranking.
2. **Apelido automático**, de **duas palavras**, por exemplo "Manga Lunar". As palavras saem de listas neutras: frutas, plantas, bichos, planetas, países e afins. O jogador não escolhe.
3. **Períodos:**
   - **semanal** (o principal), que zera **segunda às 0h de Brasília**;
   - **anual** (uma aba), que zera **1º de janeiro às 0h de Brasília**.
4. **Top 10** nas duas abas.
5. **Festa só no semanal.** Ela sai quando a partida põe o jogador em 1º da semana. Se ele já era o 1º, só sai quando bate o próprio recorde da semana.
6. **Sem internet:** a partida entra no ranking quando a conexão voltar, **sem festa atrasada**.
7. **Fogos de artifício** enquanto a capivara ergue a taça.
8. **Festa pelo caminho A.** O dono vai pedir a arte ao ChatGPT com o pedido já escrito. Se não ficar boa, ele pede um protótipo descartável antes.
9. **Começar no plano grátis da Cloudflare e medir.** Se não couber, considerar os US$ 5 por mês.

## 6. Minhas decisões (o dono pode corrigir)

### Apelido

- **Formato: nome + adjetivo invariável**, para não ter de concordar gênero ("Manga Lunar", "Ipê Veloz"; nunca "Manga Dourado"). Exemplos de adjetivos: Lunar, Solar, Veloz, Feliz, Gentil, Azul, Verde, Tropical, Estelar, Sereno.
- **Listas no código do servidor**: umas 60 a 100 palavras de nome e 30 a 50 de adjetivo, o que dá milhares de combinações.
  - O construtor escreve as listas.
  - **O dono revê a lista final antes de publicar.** Isso evita combinações estranhas e marcas registradas.
- **O servidor sorteia** o apelido no primeiro envio ao ranking daquele código de jogador, e o grava. O apelido nunca se repete entre jogadores.
- Quando as combinações acabarem, o apelido ganha um número ("Manga Lunar 2").
- O apelido é do **código do aparelho**:
  - app e site no mesmo celular são dois jogadores, com dois apelidos (já é assim no Banho);
  - reinstalar o app gera um apelido novo.
- O jogo guarda o apelido que o servidor devolve. Antes do primeiro envio, a tela do ranking diz "Jogue uma partida sem ajuda para entrar no ranking".

### O que é mandado e quando

- Toda partida do Clássico que **termina** sem ajuda e com mais de 0 pontos é enviada: semente e jogadas, como no Banho.
  - O servidor guarda o melhor de cada jogador por período.
  - O jogo pode deixar de mandar partidas que não superam o melhor da semana já conhecido. Esse filtro é decisão do construtor.
- **Sem rede:** a partida fica na fila no aparelho e vai quando a rede voltar, como o Banho pendente.
- **Núcleo mudou com partida na fila.** Se uma publicação mudar o núcleo (a regra das peças ou dos pontos), o servidor novo não consegue mais refazer uma partida antiga. Nesse caso:
  - ela é perdida **com aviso**, como no caso `longa`: um erro próprio (por exemplo 422 `{ error: 'versao' }`), a mensagem "Partida de uma versão antiga do jogo: ficou fora do ranking" e um evento de medição;
  - o servidor não guarda núcleos antigos;
  - publicar mudança de núcleo é raro, e quem publica (o dono) já sabe que isso acontece.
- **Uma partida conta uma vez só.** O servidor recusa um par (semente, jogadas) que já foi aceito, de qualquer jogador e em qualquer semana. Sem isso, uma partida boa seria reenviada toda semana.
- **Semana e ano de uma partida que chega atrasada:** contam os de quando o servidor a **recebe**.
  - O jogo não manda partida terminada há mais de 7 dias; ela é descartada da fila em silêncio.
  - Uma partida guardada para segunda-feira só vale como partida nova da semana nova, e não pode ser reaproveitada depois (regra acima).

### O servidor

- **Rota nova**, por exemplo `POST /ranking/score`, com `{ player, seed, moves }`.
  1. Confere o formato.
  2. Refaz a partida com o núcleo do Clássico **sem ajudas**. A `replay(seed, moves, 'classico')` de `src/core/game.ts` já refaz exatamente uma partida sem ajudas.
  3. Grava os pontos que ele calculou.
  4. Atualiza o melhor do jogador na semana e no ano.
  5. Responde com:

  ```
  { apelido, pontos,
    semana: { posicao, novoMelhor },
    ano:    { posicao } }
  ```

  - `novoMelhor` diz se essa partida passou o melhor anterior do jogador na semana.
- **Rota nova**, por exemplo `GET /ranking/top?periodo=semana|ano&player=`, com o top 10 (apelido e pontos), o apelido do jogador, a posição dele e quanto falta para o período zerar.
- **Tabelas novas no D1**, numa migração `0003_ranking.sql`. Os nomes são do construtor; o desenho é este:
  - apelidos: jogador (único) → apelido (único);
  - partidas aceitas: a chave única de (semente, jogadas), para a regra "conta uma vez";
  - melhores: (período, jogador) → pontos e quando, com índice por (período, pontos). O período fica como `S2026-48` ou `A2026`.
- **Empate:** fica à frente quem fez o placar primeiro.
- O nome do período e "quanto falta" usam o dia de Brasília, como `brasiliaDay` em `regra.ts`. A semana começa na segunda.
- **A posição** é contada no D1, como a faixa do Banho. Em escala vale o mesmo aviso da memória do Banho: contar o período inteiro não serve para dezenas de milhares de jogadores. Isso fica para o top 100.

### A tela do ranking

- **Abre de dois jeitos:**
  - por um botão novo de **taça** no topo, junto dos outros ícones;
  - por "Ver ranking" no painel de fim de partida do Clássico.
- **Abas Semana e Ano.** Cada uma mostra o top 10 (posição, apelido e pontos) e "zera em N dias" ou "em N horas".
- **A linha do jogador** aparece destacada:
  - se ele estiver no top 10, dentro da lista;
  - fora do top 10, numa linha a mais embaixo ("37º · Você · Jambo Solar · 1.900").
- **Rodapé:** "Só partidas do Clássico sem ajuda."
- **Sem rede:** "Sem conexão" e um botão para tentar de novo.

Rascunho:

```
┌──────────────────────────────┐
│  🏆 Ranking                ✕ │
│  [ Semana ]  [ Ano ]         │
│  zera em 3 dias              │
│  1º  Manga Lunar     12.480  │
│  2º  Ipê Saturno      9.310  │
│  ...                         │
│ 10º  Caju Gentil      2.150  │
│  ──────────────────────────  │
│ 37º  Você · Jambo Solar 1.900│
│  Só partidas do Clássico     │
│  sem ajuda.                  │
└──────────────────────────────┘
```

### No fim da partida

- **Partida sem ajuda:** quando a resposta chega, o painel de fim mostra "8º na semana".
- **Partida com ajuda:** o painel diz "Partida com ajuda: fora do ranking".
- **A festa** toca **só se a resposta do servidor chegar com o painel de fim ainda aberto** e se:

  ```
  semana.posicao === 1 && semana.novoMelhor
  ```

  - Isso cobre as duas regras do dono: virar 1º exige passar o próprio melhor, e quem já é 1º só ganha festa batendo o próprio recorde.
  - Se a resposta chegar depois, ou nunca chegar, não há festa.

### O aviso da primeira ajuda

- Na primeira ajuda de uma partida que ainda vale para o ranking, aparece uma confirmação curta: "Esta partida sai do ranking. Usar a ajuda?", com "Usar" e "Cancelar".
- A partida guarda que usou ajuda, e isso sobrevive a fechar e abrir o jogo.
- **O reviver** é oferecido no mesmo painel de fim (`showGameOver` em `gameView.ts`).
  - A partida é mandada **quando o painel de fim abre**, mesmo com o reviver oferecido. Os pontos até ali foram feitos sem ajuda e contam. A posição e a festa aparecem normalmente.
  - Se o jogador aceitar o reviver depois, **a continuação** não vale para o ranking, e o placar já mandado fica. Não há rota para retirar placar.
  - O aviso do reviver muda de texto: "Seus N pontos já contam no ranking. O que vier depois do reviver não conta. Reviver?"
  - A continuação revivida é uma partida "com ajuda": ela não é mandada quando acabar.

### A festa (detalhe técnico)

- O roteiro de 4 s, as poses e o que o código faz estão em `orientacoes/orientacoes_festa_do_ranking.md`, seção 2.
- Poses:
  - **A**, taça no peito, no chão;
  - **B**, taça erguida, no ar e na pose final;
  - **C**, opcional, no ar com as patinhas encolhidas.
- **Um tom só: caramelo.**
- **Os fogos** entram como um tipo novo no sistema de partículas (`src/ui/particles.ts`): um rastro que sobe e um estouro radial de faíscas, com brilho somado (blend aditivo). As cores são dourado, turquesa, laranja e rosa, em 4 a 6 estouros. Também cai confete.
- A tela escurece um pouco atrás, e aparece o texto "1º lugar da semana!". Um toque em qualquer lugar pula a festa.
- Som de festa, com fanfarra curta e estouros, opcional: pode ser feito pelo gerador local de efeitos (ver a memória "Sons por síntese").
- **Se a arte ainda não existir,** o ranking vai ao ar **sem a festa**. A festa entra depois, quando a arte for aprovada. Os pulos e os fogos podem ser feitos antes com uma taça provisória, mas não vão ao ar sem a arte.

### Medição

Novos eventos, no mesmo esquema de `src/ui/medicao.ts`:
- ranking aberto (aba);
- posição recebida no fim da partida (semana e ano);
- festa mostrada;
- aviso de ajuda aceito ou cancelado.

## 7. Passo zero: medir a CPU da conferência do Clássico

Antes de construir a rota, **medir quanto tempo de CPU** a `replay(..., 'classico')` gasta no Worker em partidas longas. Este é o maior risco do desenho, e ele bate primeiro justamente nas partidas recordes. O motivo: o gerador do Clássico olha o tabuleiro a cada bandeja e custa mais que o do Banho.

- **Use partidas de robô** (`npm run robo`) de vários comprimentos, até alguns milhares de jogadas.
- **Mede-se localmente, sem publicar nada.**
  - Não existe Worker de teste na conta, e o `wrangler dev` local não aplica o limite de 10 ms.
  - Mede-se o tempo da conferência no Node e no `wrangler dev`, com folga: no máximo **3 ms locais** por partida no teto de jogadas.
  - A confirmação no Worker de verdade fica para a publicação, com o OK do dono, olhando o tempo de CPU no painel ou no `wrangler tail --env publicado`.
- **Os tetos de hoje foram pensados para o Banho:**
  - `MAX_MOVES = 2000`;
  - corpo de 64 KB.

  O ranking precisa de tetos próprios, tirados da medição.
- **Se não couber em 10 ms**, há dois caminhos, nesta ordem:
  1. um conferidor enxuto do Clássico, como `servidor/src/conferir.ts` faz para o Banho, comparado com `replay` em centenas de partidas;
  2. o Workers Paid, que é decisão e ação do dono.
- **Nunca descartar em silêncio.** Uma partida que o servidor não consegue conferir volta como erro próprio, por exemplo 422 `{ error: 'longa' }`. O jogo então mostra "Partida longa demais para o ranking por enquanto" e registra um evento de medição. Assim o dono fica sabendo.

## 8. Brechas conhecidas (aceitas por enquanto)

- **Robô:** um programa que jogue muito bem passa pela conferência.
- **Semente escolhida no aparelho:** quem mexe no jogo pode repetir uma semente e treinar a mesma sequência de peças.
- **Partida salva restaurada:** quem copia o armazenamento local antes de uma jogada ruim pode voltar atrás.

A solução futura para as três é **o servidor distribuir as sementes** e conferir a sequência no tempo. Isso exige rede no começo da partida, e fica para quando aparecer um placar suspeito.

## 9. Ordem e custo

1. **Passo zero:** medir a CPU (seção 7).
2. **Ranking sem festa:**
   - servidor (apelidos, rotas, tabelas, regra "conta uma vez");
   - no jogo: envio, fila, aviso da ajuda, painel de fim e tela do ranking;
   - medição.

   Não depende de mais jogadores nem da Play Store. O dono revê a lista de apelidos. Publicar só com o OK dele, com jogo e servidor juntos e um APK novo.
3. **Festa**, quando a arte do ChatGPT chegar e o dono aprovar a prévia.
4. **Depois, se o jogo crescer:** top 100, posição em escala e sementes do servidor.

## 10. O que fica com o construtor

- Os nomes de rotas, tabelas, colunas e arquivos.
- As listas de apelidos (o dono revê).
- O desenho visual da tela do ranking e do botão da taça, dentro do estilo atual. A taça desenhada (arte T) serve de ícone quando chegar; até lá, um ícone provisório.
- O filtro de envio no aparelho e o tamanho da fila.
- Os tempos exatos da festa, dentro de uns 4 s.
- Os textos finais, em português do Brasil, curtos.
