-- O ranking do Classico (so partidas sem ajuda, refeitas pelo servidor). Nada de dado pessoal: o codigo anonimo do
-- aparelho, o apelido que o servidor sorteou, os pontos que ele mesmo calculou e as jogadas.

-- O apelido de cada jogador: um por jogador, e nunca o mesmo para dois.
CREATE TABLE ranking_apelidos (
  jogador TEXT PRIMARY KEY,
  apelido TEXT NOT NULL UNIQUE,
  criado TEXT NOT NULL
);

-- As partidas aceitas, pela chave de (semente, jogadas): uma partida conta uma vez, de qualquer jogador, em
-- qualquer periodo. Guarda a semana e o ano em que ela contou.
CREATE TABLE ranking_partidas (
  chave TEXT PRIMARY KEY,
  jogador TEXT NOT NULL,
  pontos INTEGER NOT NULL,
  semana TEXT NOT NULL,
  ano TEXT NOT NULL,
  criado TEXT NOT NULL
);

-- O melhor de cada jogador por periodo (`S2026-48`, `A2026`). A semente e as jogadas ficam para refazer e conferir
-- um placar suspeito.
CREATE TABLE ranking_melhores (
  periodo TEXT NOT NULL,
  jogador TEXT NOT NULL,
  pontos INTEGER NOT NULL,
  criado TEXT NOT NULL,
  semente INTEGER NOT NULL,
  jogadas TEXT NOT NULL,
  PRIMARY KEY (periodo, jogador)
);

-- O top e a posicao: mais pontos primeiro; no empate, quem fez o placar primeiro.
CREATE INDEX ranking_melhores_ordem ON ranking_melhores (periodo, pontos DESC, criado);
