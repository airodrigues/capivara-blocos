-- A medicao do M1: os eventos do jogo, um por (jogador, id). O reenvio do mesmo evento nao duplica.
-- Guarda so o codigo anonimo, o evento, os dados, a hora do aparelho, a chegada e o dia de Brasilia.
CREATE TABLE eventos (
  jogador TEXT NOT NULL,
  id TEXT NOT NULL,
  nome TEXT NOT NULL,
  dados TEXT NOT NULL,
  hora INTEGER NOT NULL,
  chegada TEXT NOT NULL,
  dia TEXT NOT NULL,
  PRIMARY KEY (jogador, id)
);

-- `npm run medicao` le por nome.
CREATE INDEX eventos_nome ON eventos (nome);
