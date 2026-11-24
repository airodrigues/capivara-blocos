# App Android com Capacitor — plano de execução

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans (modo nativo, como manda o CLAUDE.md do dono). Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** um APK de teste do Capivara Blocos, gerado pelo Capacitor com o jogo embutido, instalado no celular do dono e funcionando.

**Architecture:** um modo de build `app` do Vite gera `dist-app`, que o Capacitor 8 embute no projeto `android/`. O placar e a medição continuam em `https://capivara.maonarodaweb.com.br`. Cada build calcula a impressão do núcleo (hash dos arquivos que o conferidor do servidor importa). O app compara a dele com a do `versao.json` do site antes de mandar um Banho. Dentro do app, compartilhar, voltar e (se precisar) vibrar usam complementos do Capacitor. No navegador, nada muda.

**Tech Stack:** TypeScript, Vite 8, PixiJS 8, Vitest, Capacitor 8.6 (`@capacitor/core`, `cli`, `android`, `app`, `share`, `filesystem`, talvez `haptics`), Gradle, Android SDK 36, Python (ícones).

**Spec:** `docs/superpowers/specs/2026-11-24-app-android-design.md`

## Global Constraints

- `appId` `br.com.maonarodaweb.capivarablocos`; `appName` "Capivara"; tela em pé.
- `VITE_SERVIDOR=https://capivara.maonarodaweb.com.br` no `.env.app`.
- Ícone: `../arte/capivara/capi_parada.png` (só leitura) sobre `(127, 208, 212)`. A abertura do app usa a cor `#2b3a42`.
- Aviso exato: "Atualize o app para entrar no placar de hoje".
- Uma falha ao ler o `versao.json` nunca impede o envio do Banho.
- Os builds `dev`, `build`, `build:publicado` e `SINGLE=1` continuam se comportando como hoje, fora o `nucleo` a mais no `versao.json` do publicado e o CORS desse arquivo no `_headers`.
- Sem `npm run publicar`, sem Cloudflare, sem commit nem push, sem instalar JDK sem o OK do dono. **Commit só no fim, com o OK, e só dos arquivos desta tarefa, com caminhos explícitos.**
- `JAVA_HOME` só por comando e `sdk.dir` em `android/local.properties`. Nada muda no sistema.

## Review Focus

1. Um app velho com o núcleo diferente do do site: o Banho fica pendente, aparece o aviso e nada é descartado. Teste na Tarefa 2.
2. O `versao.json` falha (CORS antes do deploy, 404, JSON estranho, tempo esgotado): o Banho é mandado como hoje. Teste na Tarefa 2.
3. A impressão do núcleo deixa de fora um arquivo que o conferidor importa: o aviso não aparece e o Banho é recusado calado. Teste na Tarefa 1, que confere o grafo de imports.
4. O testador desiste na folha de compartilhar do Android: o resultado é `'cancelled'`, não `'saved'`, e nada quebra. Teste na Tarefa 5.
5. Voltar com o álbum aberto sobre um painel do jogo: fecha só o álbum. Teste na Tarefa 6.

---

### Tarefa 1: modo `app` e impressão do núcleo no build

**Files:**
- Create: `ferramentas/nucleo.ts`, `.env.app`, `tests/servidor/nucleo.test.ts`
- Modify: `vite.config.ts`, `package.json` (script `build:app`), `.gitignore` (`dist-app`, `android/app/build` se o template não cobrir), `servidor/publico/_headers`, `src/ui/gameView.ts:2528-2533` (versão no rodapé também no modo `app`)

**Interfaces:**
- Produces: `arquivosDoNucleo(raiz: string): string[]`, que devolve os caminhos relativos e ordenados do fecho dos imports relativos de `servidor/src/conferir.ts`, incluindo ele mesmo. Hoje são `conferir`, `banho`, `game`, `board`, `pieces`, `rng`, `scoring` e `spawner`.
- Produces: `impressaoDoNucleo(raiz: string): string`, com 12 caracteres hexadecimais. É o SHA-256 de cada caminho e do conteúdo do arquivo, com CRLF virando LF.
- Produces: `import.meta.env.VITE_NUCLEO` (string) em todos os modos. O `versao.json` do modo `publicado` passa a ser `{ versao, nucleo }`.

- [ ] **Passo 1: testes que falham** em `tests/servidor/nucleo.test.ts`:
  - `arquivosDoNucleo(raiz)` contém `servidor/src/conferir.ts`, `src/ui/banho.ts`, `src/core/spawner.ts` e `src/core/scoring.ts`, e não contém `src/ui/gameView.ts` nem `src/core/tutorial.ts`;
  - `impressaoDoNucleo(raiz)` casa com `/^[0-9a-f]{12}$/` e dá o mesmo valor em duas chamadas;
  - numa pasta temporária com dois arquivos `a.ts` (que importa `./b`) e `b.ts`, mudar um byte de `b.ts` muda a impressão de `a.ts`. Para isso o teste chama uma variante `impressaoDe(raiz, entrada)`, que também é exportada.
- [ ] **Passo 2:** `npx vitest run tests/servidor/nucleo.test.ts` deve falhar (módulo inexistente).
- [ ] **Passo 3:** implementar `ferramentas/nucleo.ts`, que lê os imports com uma regex sobre `from '...'` e `import '...'` e resolve `.ts`. Ligar no `vite.config.ts`:
  - `define` de `VITE_NUCLEO`;
  - `versao.json` com `nucleo`;
  - o modo `app` sem `publicDir` e sem o plugin `instalavel`.
  `.env.app` com o `VITE_SERVIDOR`. Script `"build:app": "tsc --noEmit && vite build --mode app --outDir dist-app --emptyOutDir"`. No `_headers`, um bloco `/versao.json` com `Access-Control-Allow-Origin: *`. Rodapé: `MODE === 'publicado' || MODE === 'app'`.
- [ ] **Passo 4:** `npm test`, `npx tsc --noEmit`, `npm run build`, `npm run build:publicado` e `npm run build:app` passam. `dist-publicado/versao.json` tem `nucleo` com 12 hexadecimais. `dist-app` não tem `versao.json`, `sw.js` nem `manifest.webmanifest`.

### Tarefa 2: o app confere o núcleo antes de mandar o Banho

**Files:**
- Create: `src/ui/nucleo.ts`, `tests/ui/nucleo.test.ts`
- Modify: `src/ui/gameView.ts` (`syncPlacar` em ~1885, `bandLine` em ~1865)

**Interfaces:**
- Consumes: `VITE_NUCLEO`, `withTimeout`, `join` e `Fetch` de `src/ui/placar.ts`.
- Produces: `lerNucleo(dado: unknown): string | null`, `podeMandar(meu: string, doServidor: string | null): boolean` e `conferirNucleo(base: string, meu: string, fetcher: Fetch): Promise<boolean>`. A última faz GET de `/versao.json` com `cache: 'no-store'` e a espera de `PLACAR_TIMEOUT_MS`. Devolve `false` só quando o servidor dá um `nucleo` válido e diferente do meu.

- [ ] **Passo 1: testes que falham:**
  - `podeMandar('a', 'b') === false`, `podeMandar('a', 'a') === true` e `podeMandar('a', null) === true`;
  - `lerNucleo({ versao: 'x' }) === null`, `lerNucleo({ nucleo: 5 }) === null` e `lerNucleo({ nucleo: 'abc' }) === 'abc'`;
  - `conferirNucleo` resolve `true` com um fetch que rejeita (`TypeError`), com 404, com corpo que não é JSON e com `{ versao }` sem núcleo; resolve `false` com `{ versao: 'v', nucleo: 'outro' }`; e o pedido vai a `<base>/versao.json` com `cache: 'no-store'`.
- [ ] **Passo 2:** `npx vitest run tests/ui/nucleo.test.ts` deve falhar.
- [ ] **Passo 3:** implementar `src/ui/nucleo.ts`. Em `syncPlacar`, quando `MODE === 'app'` e `pending`, antes de `sendBanho`:
  - `conferirNucleo(SERVER, VITE_NUCLEO, fetcher)`;
  - se der `false`, `this.precisaAtualizar = true`, solta `placarBusy`, chama `refreshBandPanel()` e não manda nada;
  - o pendente continua gravado e a próxima chamada de `syncPlacar` tenta de novo.
  Em `bandLine`, sem faixa e com `precisaAtualizar`, devolve `label('Atualize o app para entrar no placar de hoje', 15, COLORS.ink, '700')`. Fora do modo `app`, nada muda.
- [ ] **Passo 4:** `npm test` e `npx tsc --noEmit` passam.

### Tarefa 3: projeto Capacitor e o primeiro APK

**Files:**
- Create: `capacitor.config.ts`, `android/` (gerado), `android/local.properties` (fora do git)
- Modify: `package.json` (dependências; scripts `app` e `app:apk`), `android/app/src/main/AndroidManifest.xml` (`android:screenOrientation="portrait"` na activity)

**Interfaces:**
- Produces: `npm run app` (`build:app` e `npx cap sync android`) e `npm run app:apk` (`app` e `cd android && gradlew.bat assembleDebug`). O APK fica em `android/app/build/outputs/apk/debug/app-debug.apk`.

- [ ] **Passo 1:** `npm i @capacitor/core@^8.6 @capacitor/app@^8 @capacitor/share@^8 @capacitor/filesystem@^8` e `npm i -D @capacitor/cli@^8.6`. Depois `npm i @capacitor/android@^8.6`.
- [ ] **Passo 2:** `capacitor.config.ts` com `appId`, `appName` e `webDir: 'dist-app'`. `npm run build:app` e `npx cap add android`.
- [ ] **Passo 3:** `android/local.properties` com `sdk.dir` de `%LOCALAPPDATA%\Android\Sdk` (barras escapadas). Orientação em pé no manifesto. Scripts no `package.json`.
- [ ] **Passo 4:** com `JAVA_HOME` apontando para `C:\Program Files\Java\jdk-23` só neste comando, rodar `npm run app:apk` em segundo plano.
  - Esperado: `BUILD SUCCESSFUL` e o APK no caminho acima.
  - Se o Gradle recusar o JDK 23, parar e pedir ao dono o OK para instalar o JDK 21 (`winget install Microsoft.OpenJDK.21`).
- [ ] **Passo 5:** `git status` mostra só `android/` (sem `build/` nem `local.properties`), `capacitor.config.ts`, `package*.json` e os arquivos das tarefas anteriores.

### Tarefa 4: ícone do app e abertura

**Files:**
- Modify: `ferramentas/icones.py` (saída nova para `android/app/src/main/res/`), `android/app/src/main/res/values/` (cor do fundo do ícone e da abertura), as `splash.png` do template (cor lisa `#2b3a42`) ou o tema de abertura

**Interfaces:**
- Consumes: `reduzir` de `ferramentas/exportar_figuras.py` e o fundo `(127, 208, 212)`, como no PWA.

- [ ] **Passo 1:** gerar, para cada densidade (`mdpi` 1x, `hdpi` 1,5x, `xhdpi` 2x, `xxhdpi` 3x, `xxxhdpi` 4x):
  - `ic_launcher_foreground.png` (108 dp), com a figura dentro do círculo seguro de 66 dp e fundo transparente;
  - `ic_launcher.png` e `ic_launcher_round.png` (48 dp), com a figura sobre o fundo água (a redonda recortada em círculo).
  - `ic_launcher_background` passa a ser a cor `#7FD0D4`.
- [ ] **Passo 2:** a abertura fica lisa em `#2b3a42`.
- [ ] **Passo 3:** `npm run app:apk` passa. Olhar `xxxhdpi/ic_launcher_foreground.png` e `ic_launcher_round.png` com o leitor de imagem: a capivara está inteira e centrada.

### Tarefa 5: compartilhar o cartão dentro do app

**Files:**
- Create: `src/ui/plataforma.ts`, `tests/ui/compartilhar.test.ts`
- Modify: `src/ui/cartaoTela.ts` (`shareBanhoCard`)

**Interfaces:**
- Produces: `noApp(): boolean`, que é `Capacitor.isNativePlatform()`.
- Produces: `compartilharNoApp(base64: string, card: BanhoCard, deps: { gravar(nome: string, base64: string): Promise<string>; compartilhar(uri: string, texto: string): Promise<void> }): Promise<ShareOutcome>`. Ela grava, compartilha e devolve `'shared'`. Se o compartilhar rejeitar com uma mensagem que contém "cancel", sem diferenciar maiúscula de minúscula, devolve `'cancelled'`. Outros erros também viram `'cancelled'`, porque no app não há "baixar" de reserva.
- `shareBanhoCard` chama essa função quando `noApp()`, com `Filesystem.writeFile({ directory: Directory.Cache, path: card.fileName, data })`, que devolve `uri`, e `Share.share({ files: [uri], text })`.

- [ ] **Passo 1: testes que falham:**
  - `compartilharNoApp` grava com `card.fileName` e compartilha a `uri` devolvida com `card.shareText`, e o resultado é `'shared'`;
  - se o compartilhar rejeitar `new Error('Share canceled')`, o resultado é `'cancelled'`;
  - se gravar rejeitar, o resultado é `'cancelled'` e o compartilhar não é chamado.
- [ ] **Passo 2:** os testes devem falhar. **Passo 3:** implementar. **Passo 4:** `npm test` e `npx tsc --noEmit` passam.

### Tarefa 6: botão voltar e `app: true` na medição

**Files:**
- Modify: `src/ui/plataforma.ts`, `src/main.ts`, `src/ui/gameView.ts` (`closeOverlay` e os painéis que se fecham com `closeOverlay`, nas linhas ~1705, 1715, 1740, 1754 e 2521), `src/ui/medicao.ts` (`MedicaoDeps.abertura?: EventData`, usado em `startSession`)
- Test: `tests/ui/compartilhar.test.ts` (ou `tests/ui/plataforma.test.ts`), `tests/ui/medicao.test.ts`

**Interfaces:**
- Produces: `escolherVoltar(aberto: { album: boolean; loja: boolean; painel: boolean }): 'album' | 'loja' | 'painel' | 'minimizar'`, com a ordem álbum, depois loja, depois painel.
- Produces: `GameView.voltar(): boolean`. Ele executa o `backAction` do painel aberto e devolve `true`; sem painel que se feche, devolve `false`.
  - O `backAction` é gravado junto com o botão que hoje chama `closeOverlay()` ("Fechar", "Agora não", "Continuar o Banho").
  - `closeOverlay` limpa o `backAction`. Painéis sem esse botão, como o fim da partida, não se fecham pelo voltar.
- `main.ts`, quando `noApp()`: `App.addListener('backButton', …)` aplica `escolherVoltar` e chama `album.close()`, `shop.close()`, `view.voltar()` ou `App.minimizeApp()`.
- `GameView` passa `abertura: { app: true }` à `Medicao` quando `MODE === 'app'`.

- [ ] **Passo 1: testes que falham:**
  - `escolherVoltar({album:true, loja:false, painel:true}) === 'album'`;
  - `escolherVoltar({album:false, loja:true, painel:true}) === 'loja'`;
  - `escolherVoltar({album:false, loja:false, painel:true}) === 'painel'`;
  - tudo fechado dá `'minimizar'`;
  - na medição, com `abertura: { app: true }`, o evento `abertura` sai com `data` igual a `{ app: true }`; sem a opção, com `{}`.
- [ ] **Passo 2:** os testes devem falhar. **Passo 3:** implementar. **Passo 4:** `npm test`, `npx tsc --noEmit`, `npm run build` e `npm run build:publicado` passam.

### Tarefa 7: no celular do dono

- [ ] **Passo 1:** `npm run app:apk`. Pedir ao dono a depuração USB ligada e o cabo conectado. `adb devices` deve listar o aparelho. `adb install -r android/app/build/outputs/apk/debug/app-debug.apk`.
  - Alternativa: copiar o APK para uma pasta que ele abra no celular.
- [ ] **Passo 2:** ler o console do jogo pelo `adb forward` do socket `webview_devtools_remote_<pid>` com o `cdp.mjs`. Esperado: nenhum erro ao abrir.
- [ ] **Passo 3:** conferir com o dono os 9 itens do "Pronto quando" da spec. Ajustar o que falhar:
  - **barras do sistema:** margens do Capacitor, ou `env(safe-area-inset-*)` no `fit` do `main.ts`;
  - **vibração:** se `navigator.vibrate` não vibrar, instalar `@capacitor/haptics` e fazer `buzz` usar `Haptics.vibrate({ duration })` no app, com cada trecho de vibração de uma lista e as pausas por `setTimeout`;
  - **música:** pausar e voltar com os eventos `pause` e `resume` do `App`, se o `visibilitychange` não vier.
  - Cada ajuste volta a passar `npm test` e `tsc`, e gera e instala um APK novo.
- [ ] **Passo 4:** o Banho no aparelho chega ao placar e a faixa aparece. Antes do deploy com o campo novo, o `versao.json` falha por CORS e o Banho vai mesmo assim, como pede a spec.

### Tarefa 8: fechamento

- [ ] **Passo 1:** `npm test`, `npx tsc --noEmit`, `npm run build`, `npm run build:publicado` e `npm run build:app` passam.
- [ ] **Passo 2:** a nota `app-android.md` na pasta de notas compartilhada. Ela traz o estado, as escolhas, como gerar e instalar, o que foi conferido no aparelho e o que falta: o deploy do `nucleo` e do CORS, a conta da Play, a chave de envio e o AAB. Atualizar a memória do projeto.
- [ ] **Passo 3:** pedir ao dono o OK para:
  - o commit dos arquivos desta tarefa, com caminhos explícitos;
  - o push;
  - o `npm run publicar` (o `nucleo` e o CORS do `versao.json`).
  São três perguntas separadas, e cada uma só acontece com o seu sim.
