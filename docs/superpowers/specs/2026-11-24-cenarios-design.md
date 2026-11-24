# Cenários do banho: design (2026-11-24)

## Intenção

Os 3 cenários da lista fechada de arte do plano são o banho de pedra (inicial), a lagoa do Pantanal e o ofurô de quintal. Eles são o que falta para completar a arte do M2.

Cada cenário é **o lugar onde o banho das capivaras acontece**. O tabuleiro é a água do banho, e o cenário é o entorno visto de cima. Ele dá ao jogador:

- um objetivo grande para as laranjinhas: hoje a loja de acessórios inteira (1.100) acaba por volta do 6º dia para quem joga 4 partidas por dia;
- um motivo para voltar.

Para isso, ele precisa parecer um lugar e não um enfeite, sem atrapalhar a leitura das peças.

## Metas

- Três imagens de cenário de tela inteira, no estilo da capivara B1 (vinil acetinado), aprovadas pelo dono.
- O cenário ativo aparece atrás de tudo. A moldura do tabuleiro e o painel da bandeja usam a cor e o material de cada um.
- Banho de pedra: todo jogador tem. Lagoa e ofurô: 1.200 laranjinhas cada, na loja "Meu bando".
- O jogador escolhe o cenário em "Meu bando". A troca vale na hora, até no meio da partida, e também no Banho do Dia.
- Cada cenário tem um efeito leve em código:
  - vapor subindo no banho de pedra e no ofurô;
  - brilho ou ondinha passando na água da lagoa.

## Não-metas

- O pacote pago de R$ 9,90 (M3). Ele vai trazer um 4º cenário no futuro e não entra agora.
- **Cenários como fases** (ideia do dono para depois): o cenário mudaria conforme o jogador avança, usando também as outras 9 candidatas. Agora não entra, mas o desenho não pode fechar a porta:
  - a lista de cenários fica em dados;
  - as 12 candidatas ficam guardadas em `arte/cenarios/candidatas/`.
- Música ou sons por cenário.
- Mudar a cor da água das células ou a arte das capivaras, acessórios e amigos.
- Mudar o cartão do Banho do Dia, o álbum, as missões, as configurações e as outras telas.
- Publicar (`npm run publicar`), mexer na Cloudflare, fazer commit ou push. Tudo isso só com OK explícito do dono.
- Enviar à Play ou abrir o teste fechado. O dono adiou esse assunto.

## Anti-metas (o que tornaria isto um fracasso, mesmo funcionando)

- Peças mais difíceis de ler.
- Água do cenário que se confunda com as células (`#8ED1E6`): o jogador acharia que há casas fora do tabuleiro.
- Pontuação ou botões do topo ilegíveis sobre a imagem.
- Cenário que pareça de outro jogo, fora do acabamento acetinado da B1.
- Efeito que distraia, pese na bateria ou trave em celular simples.
- Arte aprovada em `arte/` alterada sem OK do dono.

## Restrições

- **Tela-base:** 390×844 pontos. O jogo escala para caber, com barras `#2B3A42` fora, e as posições estão em `src/ui/layout.ts`.
- **Folha única de 2048×2048 do plano:** uma imagem de tela inteira em 3x (1170×2532) não cabe nela. Hoje o jogo nem usa folha (cada figura é um PNG). O teto que vale é o do app, menos de 40 MB. Meta: menos de 400 KB por cenário em WebP.
- **Ferramentas de arte:** precisam permitir uso comercial. As locais (Z-Image Turbo, FLUX.2 klein 4B, Qwen-Image-Edit 2511) são Apache 2.0. As imagens escolhidas vêm do ChatGPT Plus, cujo uso comercial o dono conferiu.
- **Moldura:** fica no contêiner `board`, que treme junto com o tabuleiro (`buildBackground` em `gameView.ts`). O fundo não treme.
- **Topo da tela:** a pontuação é `#4A2F1B` (40 pt) e o recorde `#8C6A4C` (14 pt). Precisam continuar legíveis.
- **Testes:** `npm test` e `tsc` continuam passando. Os testes com bandejas gravadas não podem mudar, porque o cenário não mexe no núcleo.

## Abordagens consideradas

1. **A. Cena inteira gerada de uma vez** — **escolhida pelo dono**.
   - A IA pinta o fundo todo, tanto o ComfyUI local quanto as outras IAs do dono, a partir de `orientacoes/orientacoes_imagens_cenarios.md`.
   - Cada candidata é composta por baixo da tela real e comparada em folha.
   - Na escolhida, o retoque é por edição (Qwen-Image-Edit): clarear o topo, tirar objeto, mudar a cor da água.
   - Ganho: luz coerente, cara de lugar, e as imagens das outras IAs entram na comparação.
   - Custo: menos controle fino de posição.
2. **B. Cena montada com peças soltas** (pedras, plantas, vasos recortados), posicionadas por código.
   - Ganho: controle total.
   - Custo: muito recorte, luz "colada" e nada aproveitado das outras IAs.
3. **Só código** (formas e degradês). Descartada: não combina com o vinil da B1.

Sobre onde o cenário aparece, o dono escolheu **fundo de tela inteira com moldura combinando**. As outras opções eram só a moldura, ou a moldura com um anel de cena em volta do tabuleiro.

## Decisões do dono

- Cenário como fundo de tela inteira, com moldura combinando.
- Lagoa e ofurô comprados com laranjinhas. Nenhum dos 3 fica no pacote pago.
- Efeito leve em código, em vez de imagem parada.
- Abordagem A para a arte.
- O dono gerou as candidatas no ChatGPT (plano Plus), a partir de `orientacoes/orientacoes_imagens_cenarios.md`: 4 por cenário, em 1170×2532.
  - Uso comercial: os termos da OpenAI atribuem a saída ao usuário. O dono conferiu, e a nota está em `orientacoes/retorno/uso_comercial.txt`.
- Na folha com o jogo por cima (`orientacoes/retorno/folhas/`), o dono escolheu:
  - **banho de pedra: `cenario_pedra_chatgpt_01`**, com a bica de bambu à esquerda;
  - **lagoa: `cenario_lagoa_chatgpt_03`**, com vitória-régia e um canto de água à vista no topo, à direita;
  - **ofurô: `cenario_ofuro_chatgpt_02`**, com vapor saindo da tina, balde e toalha.
- **Prioridade do dono:** ver logo o app com a cara nova.
- **Água à vista no topo:** a pergunta ficou respondida pelas próprias imagens escolhidas.
  - Na lagoa, a ondinha e o brilho passam no canto de água do topo, à direita.
  - Na pedra e no ofurô, o vapor sai da borda do banho, logo acima do tabuleiro. Na pedra, pode sair também da bica.

## Decisões minhas (o dono pode corrigir)

- **Preço:** 1.200 laranjinhas cada, como no plano.
  - Pelo robô de economia, quem joga 4 partidas por dia (com Banho e missões) ganha cerca de 208 por dia; com 2 partidas, cerca de 134.
  - Isso dá de 6 a 9 dias por cenário.
- **A água das células não muda** nos três cenários.
- **Moldura e painel da bandeja desenhados no jogo**, não na imagem:
  - a moldura ganha cor e, se ficar bom, uma textura de material por cenário (pedra, terra com capim, tábuas);
  - o painel da bandeja fica semitransparente, no tom do cenário.
- **Escolha em "Meu bando", com duas abas no topo do painel: "Acessórios" e "Cenários".** O painel de hoje já ocupa quase a tela toda com os 7 acessórios (captura `capturas-loja/10_loja_1200.png`), então uma faixa a mais embaixo não caberia.
  - A aba "Cenários" mostra 3 cartões com miniatura em pé (a cena com um tabuleirinho por cima).
  - Os estados são os mesmos dos acessórios:
    - "Em uso", com contorno laranja;
    - "Usar";
    - preço em verde, que pede a compra num toque ("Comprar?") e confirma no segundo;
    - preço apagado com "faltam N".
  - Comprado, o cenário já entra em uso.
- **Banho do Dia** usa o cenário escolhido. É só visual, não dá vantagem.
- **Topo legível:** se depois do retoque a imagem ainda não deixar a pontuação legível, entra no código um véu claro e suave atrás da pontuação e do recorde, ajustado por cenário.
- **Troca de cenário:** a imagem nova carrega em segundo plano e entra com um esmaecimento de 300 ms. Até a primeira carregar, vale o fundo creme de hoje.
- **Efeito leve:**
  - uma partícula a cada 1 a 2 s, lenta (vários segundos de vida), sempre no topo e nas bordas da tela, nunca sobre o tabuleiro nem sobre a pontuação;
  - camada acima do fundo e abaixo do tabuleiro e dos botões;
  - usa as partículas que já existem (`puff` para o vapor, `ring` ou `spark` para a lagoa);
  - nasce de pontos marcados por cenário na lista de dados: na pedra, a borda de cima e a bica; na lagoa, o canto de água do topo à direita; no ofurô, a borda de cima da tina.
- **Compra registrada na medição:** o evento `compra` com `{ item: 'cenario_lagoa' | 'cenario_ofuro', preco: 1200 }`, como os acessórios.

## Como a arte é feita

1. **Candidatas e escolha:** feitas. São 12 do ChatGPT, comparadas por baixo do jogo de verdade, e o dono escolheu 3 (veja as decisões do dono). Não gero candidatas no ComfyUI nesta rodada.
2. **Retoque:** só se o jogo com o cenário mostrar um problema, como um objeto aparecendo através da bandeja ou o topo ficando ilegível. A edição é local (Qwen-Image-Edit), e eu mostro o antes e o depois.
3. **Exportação:**
   - 1170×2532 em WebP, menos de 400 KB cada;
   - uma miniatura em pé para a loja;
   - a cor da moldura e da bandeja anotada num JSON.
   
   Cores medidas na borda de cada imagem, provisórias:
   - pedra: `#796850`;
   - lagoa: `#b59466`;
   - ofurô: `#8a5f3a`.
4. **Textura da moldura:** o dono mandou 3 amostras de material de 1024 px (`orientacoes/retorno/materiais/material_<cenario>_chatgpt_01.png`). Experimento cada uma na moldura no tamanho real. Se não ficar melhor que a cor lisa, fica a cor.
5. **Onde fica:**
   - em `arte/cenarios/` (pasta nova; nada em `arte/` existente é alterado):
     - as 12 candidatas originais com os `.txt` de prompt e licença, em `candidatas/`;
     - as 3 materiais;
     - as receitas de exportação;
   - o que o jogo usa em `src/assets/cenarios/`.

O dono já aprovou a folha. Falta aprovar o jogo com os cenários aplicados, em capturas no tamanho real.

## Como entra no jogo

- **Regra, sem DOM:** um módulo `src/ui/cenarios.ts`, no molde de `loja.ts`:
  - a lista dos 3 com id, título, preço e dados visuais (cor da moldura, cor e opacidade da bandeja, tipo de efeito);
  - a leitura robusta do que o jogador tem e do que está em uso;
  - a compra, que só sai com saldo e quando o jogador ainda não tem o cenário;
  - a escolha, que só aceita o que o jogador tem.
  
  O banho de pedra está sempre na lista do jogador.
- **Guardado no aparelho:** `capivara-blocos.cenarios` (o que o jogador tem) e `capivara-blocos.cenario` (o ativo). Sem nada guardado, ou com texto estragado, vale o banho de pedra.
- **Tela:**
  - o fundo creme e a moldura cinza saem de `buildBackground`;
  - entram um sprite de fundo, a camada do efeito, a moldura e o painel da bandeja com as cores do cenário ativo;
  - a moldura continua dentro do `board`.
- **Loja:** as duas abas em `lojaScreen.ts`, com `ShopState` e `ShopActions` ganhando os cenários. A guarda do `click` atrasado continua valendo para os cartões novos.
- **Carregamento:** só a imagem do cenário ativo e as 3 miniaturas.

## Como se confere

- Testes de unidade da regra (`tests/ui/cenarios.test.ts`), no molde de `loja.test.ts`:
  - leitura com texto estragado;
  - compra sem saldo, com saldo exato e repetida;
  - escolha do que o jogador não tem.
- Capturas no Edge sem tela, com os scripts de captura das sessões anteriores:
  - os 3 cenários com tabuleiro cheio, meio cheio e no susto;
  - em 1x, 2x e 3x;
  - a loja nas duas abas;
  - comprar, usar e trocar no meio da partida;
  - o Banho do Dia com cenário;
  - toque (`Input.dispatchTouchEvent`), não só mouse.
- O efeito confere-se em folha de quadros (`efeitos.mjs`), conferindo que nenhuma partícula passa sobre o tabuleiro ou a pontuação.
- Console sem erro. `npm test`, `tsc` e `npm run build` passam.
- O tamanho das 3 imagens e o total do `dist` ficam anotados.

## O que fica para quem constrói

- As medidas exatas do véu do topo, das cores e da opacidade da bandeja, a partir das imagens escolhidas.
- O desenho das abas e da miniatura do cartão, dentro do estilo de `loja.css`.
- Se a moldura leva textura ou só cor, conforme ficar melhor no tamanho real.
- Os parâmetros finos do efeito (ritmo, tamanho, área de nascimento).
- Conferir:
  - se o `sw.js` do PWA guarda as imagens novas para jogar sem internet;
  - se o build do app (`build:app`) leva as imagens.
