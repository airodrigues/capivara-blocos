// Service worker do jogo publicado: existe para o Chrome oferecer "Instalar app", e de proposito nao guarda nada.
// Sem cache e sem tratar `fetch`, todo pedido vai direto a rede com os cabecalhos de servidor/publico/_headers, e o
// jogo e o servidor (que refaz o Banho com o mesmo nucleo) ficam sempre na mesma versao. Quem avisa o jogo aberto de
// uma versao nova e src/ui/versao.ts, nao este arquivo.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));
