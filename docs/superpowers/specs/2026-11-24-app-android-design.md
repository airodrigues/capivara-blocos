# App Android com Capacitor (desenho)

Data: 2026-11-24. Primeiro passo do M2 no plano (v1.0, "Roteiro em marcos"): o app Android empacotado, que destrava o
teste fechado do Google Play (12 testadores inscritos por 14 dias seguidos; o plano recomenda recrutar 20).

## Intenção

Ter o Capivara Blocos como app Android de verdade, gerado pelo Capacitor a partir do mesmo código do jogo web. Nesta
etapa o resultado é um **APK de teste instalado no celular do dono, com o jogo funcionando**. Enviar à Play vem depois,
quando a conta existir.

O dono ainda vai criar a conta de desenvolvedor (pessoal), então o teste fechado de 14 dias vale para ele. Isso não
trava este APK.

## Decisões do dono

- **O app leva o jogo embutido** (opção A de três). Abre sem internet; só o Banho do Dia e a medição usam a rede.
  - Descartadas: **B**, abrir o site publicado (`server.url`). Sincroniza sozinho, mas sem internet abre em erro, o
    Capacitor diz que não é para produção e a Play pode implicar com app que só embrulha site. **C**, embutido e
    baixando a versão nova do servidor: o melhor dos dois, mas bem mais trabalho; fica para quando o teste pedir.
  - A escolha prende o progresso: ele fica no `localStorage`, que é por endereço. Trocar para B depois apagaria o
    progresso dos testadores. O progresso do PWA também não passa para o app.
- **Identificador do app: `br.com.maonarodaweb.capivarablocos`.** Não muda nunca depois do primeiro envio.
- **O placar e a medição continuam indo para `https://capivara.maonarodaweb.com.br`** (o servidor já responde com
  `Access-Control-Allow-Origin: *`, então não muda nada nele para isso).
- **Versão nova chega só pela Play** (um envio novo). O site e o PWA seguem como estão.
- **Nome e ícone iguais aos aprovados para o PWA:** embaixo do ícone, "Capivara"; nome completo "Capivara Blocos" (é
  o da página da loja, preenchido no Play Console). Ícone: a `capi_parada` sobre o fundo água `(127, 208, 212)`.

## O que muda

### 1. Um build próprio do app

- Modo `app` do Vite: `vite build --mode app --outDir dist-app --emptyOutDir`, com `.env.app` contendo
  `VITE_SERVIDOR=https://capivara.maonarodaweb.com.br`.
- Sem manifesto, sem `sw.js`, sem `versao.json` e sem `ligarVersao` (o app não se recarrega: a versão dele é a que
  veio da Play).
- `dist-app` entra no `.gitignore`.
- O rodapé do painel de configurações mostra a versão também no app, como `versão <id>`, para o testador citar ao
  relatar um erro.

### 2. Capacitor

- Capacitor 8 (hoje `@capacitor/core` 8.6.2): `@capacitor/core`, `@capacitor/cli`, `@capacitor/android`, e os
  complementos que as seções abaixo pedem (`@capacitor/share`, `@capacitor/filesystem`, `@capacitor/app` e, se
  precisar, `@capacitor/haptics`).
- `capacitor.config.ts`: `appId` `br.com.maonarodaweb.capivarablocos`, `appName` "Capivara", `webDir` `dist-app`.
- A pasta `android/` gerada vai para o git (é o costume do Capacitor), sem `local.properties` nem builds.
- Scripts no `package.json`:
  - `npm run app`: build do modo `app` e `cap sync android`;
  - `npm run app:apk`: o anterior e o `assembleDebug` do Gradle, e diz onde ficou o APK.
- Tela em pé (`portrait`), como no PWA.

### 3. Ícone e abertura

- `ferramentas/icones.py` passa a gerar também os ícones do Android a partir da mesma arte (só lendo `../arte/`):
  - ícone adaptável (frente com a capivara na zona segura + fundo água), nos tamanhos `mipmap-*`;
  - as versões comuns e redondas, para Android antigo.
- A tela de abertura é só a cor da página do jogo (`#2b3a42`), sem logotipo. No Android 12 ou mais novo o sistema
  mostra o ícone sobre essa cor, e isso fica como está.

### 4. Aviso de "atualize o app" em vez de Banho recusado

**O problema.** O servidor refaz o Banho com o seu próprio núcleo. Hoje, um 422 `partida` é tratado como recusa
definitiva (`src/ui/placar.ts`): o envio pendente é descartado e o Banho fica sem faixa, calado. Com o app embutido, se
as regras que decidem os pontos mudarem num deploy, quem ainda não atualizou o app perde o Banho do dia assim.

**A proposta (minha, aceita pelo dono junto com a opção A):**

- Cada build calcula uma **impressão do núcleo**: um resumo (hash) do conteúdo dos arquivos de que o conferidor do
  servidor depende (`servidor/src/conferir.ts` e o que ele importa: `src/core/*` usado por ele e `src/ui/banho.ts`).
  Pegar arquivos a mais é aceitável (o pior caso é pedir atualização sem precisar); pegar a menos, não.
- O jogo leva a sua impressão embutida (`import.meta.env.VITE_NUCLEO`).
- O `versao.json` do site passa a ser `{ versao, nucleo }`. O PWA ignora o `nucleo`, porque ele e o servidor vão juntos.
- O app roda em `https://localhost`, então ler o `versao.json` do site é pedido de outro endereço. O arquivo é estático
  (não passa pelo código do Worker, que é quem põe o CORS), então o `servidor/publico/_headers` ganha
  `Access-Control-Allow-Origin: *` para `/versao.json`. Vai ao ar no mesmo deploy do campo `nucleo`. (Minha escolha:
  ligar o `CapacitorHttp` também resolveria, mas troca o `fetch` do app inteiro e mexe no envio do placar e da medição.)
- **No app**, antes de mandar um Banho, pergunta `https://capivara.maonarodaweb.com.br/versao.json` (sem cache):
  - `nucleo` diferente do seu: **não manda**, deixa pendente e mostra "Atualize o app para entrar no placar de hoje"
    onde hoje aparece a faixa;
  - `nucleo` igual, `versao.json` sem `nucleo`, ou **qualquer falha ao ler o `versao.json`** (inclusive CORS, antes do
    deploy): manda como hoje. Sem rede, o próprio envio falha e fica pendente, como hoje. (Minha escolha: uma falha
    nessa pergunta nunca pode impedir o envio, senão o app ficaria sem placar até o site ser publicado.)
- Depois de atualizar o app, o pendente vai na próxima tentativa, como qualquer pendente. Se o dia já passou, o
  servidor responde `dia`, como hoje.
- **Para valer, o site precisa ser publicado uma vez com o campo novo** (`npm run publicar`), e isso **só com o OK do
  dono**. Até lá, o app se comporta como hoje.

### 5. Compartilhar o cartão do Banho

- Dentro do app, o compartilhar do navegador com arquivo não existe, e o "baixar" de reserva não faz nada.
- No app (`Capacitor.isNativePlatform()`), `shareBanhoCard` grava a imagem no cache com `@capacitor/filesystem` e abre
  a folha do Android com `@capacitor/share` (arquivo e texto juntos).
- O resultado continua `'shared'` ou `'cancelled'`. No navegador, nada muda.

### 6. Vibrar

- Conferir no aparelho se `navigator.vibrate` funciona dentro do app. Se funcionar, nada muda.
- Se não funcionar, `buzz` usa `@capacitor/haptics` no app, com a mesma duração (e, para listas, vibra, pausa, vibra).

### 7. Botão voltar do Android

- Com o álbum, a loja ou um painel aberto, voltar fecha o de cima, como o botão Fechar dele.
- Sem nada aberto, voltar põe o app em segundo plano (`App.minimizeApp()`), sem fechar a partida.

### 8. Barras do sistema e segundo plano

- Nada do jogo pode ficar sob a barra de hora e bateria nem sob a barra de navegação. Conferir no aparelho e ajustar
  (margens do Capacitor para tela inteira, ou a área segura no `fit` do `main.ts`).
- Conferir no aparelho: a música pausa quando o app vai para segundo plano e volta ao retornar; a medição fecha a
  sessão ao esconder (os dois dependem de `visibilitychange`).

### 9. Medição

- O evento `abertura` ganha o dado `app: true` quando vem do app, para separar os testadores da Play de quem joga no
  site. O servidor aceita dados livres e não muda. Os cinco números de `npm run medicao` não mudam.

## Máquina

- O SDK do Android já existe em `%LOCALAPPDATA%\Android\Sdk`, com a plataforma 36 e o build-tools 35.
- O Capacitor 8 pede JDK 21. Há um JDK 23. Tentar primeiro com o 23 (`JAVA_HOME` por comando, sem mexer no sistema).
  Se o Gradle recusar, instalar o JDK 21 (Microsoft OpenJDK pelo `winget`), **com o OK do dono**.
- Partes do SDK do Android (plataforma, build-tools) que o Gradle pedir e baixar sozinho durante o build ficam
  aprovadas junto com este documento (as licenças do SDK já estão aceitas na máquina). Gradle e dependências Java
  também são baixados pelo próprio build. (Minha escolha.)
- O emulador não roda aqui (a virtualização do Windows não está ligada). O teste é no celular do dono: por cabo, com
  a depuração USB ligada (`adb install`, e o console do jogo lido pelo `adb`), ou mandando o APK para o celular.

## Pronto quando

O APK de teste, instalado no celular do dono, mostra:

1. o ícone da capivara com o nome "Capivara", e abre sem barra de endereço;
2. uma partida do Clássico jogável, **também sem internet**;
3. um Banho do Dia terminado que chega ao placar e mostra a faixa;
4. o compartilhar do cartão abrindo a folha do Android;
5. vibração nos momentos de sempre;
6. voltar fechando o painel aberto;
7. a música pausando em segundo plano;
8. nada cortado pelas barras do sistema;
9. a versão no rodapé do painel de configurações.

E também:

- `npm test`, `npx tsc --noEmit`, `npm run build` e `npm run build:publicado` continuam passando, com testes novos
  para a comparação da impressão do núcleo e para a escolha do compartilhar;
- a nota da sessão está na pasta de notas compartilhada.

## Fora do escopo

- Criar a conta no Play Console, pagar a taxa, a chave de envio e o AAB assinado, enviar à Play, a página da loja.
- iOS.
- Anúncios, compras e a tela de consentimento (M3).
- Atualizar o app pelo servidor (opção C).
- Firebase Analytics: a medição própria já cobre o teste.
- O save na nuvem (`/save`).
- Publicar o site: a impressão do núcleo no `versao.json` só vai ao ar com o OK do dono.

## O que não pode acontecer

- O site ou o PWA mudarem de comportamento, fora o campo novo no `versao.json` que o PWA ignora.
- Um Banho do app perdido em silêncio por diferença de núcleo, depois que o site tiver o campo.
- Publicar, mexer na Cloudflare, criar conta, fazer commit ou push sem o OK do dono.

## Fica com quem constrói

- A lista exata de arquivos da impressão do núcleo e o tamanho do hash.
- Onde e como o aviso "Atualize o app" aparece, dentro do lugar da faixa.
- Como o botão voltar descobre o que está aberto.
- Como chegar às margens certas das barras do sistema.
