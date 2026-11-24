-- O placar do Banho do Dia: um resultado conferido por jogador por dia (o primeiro envio vale).
CREATE TABLE banho_placar (
  dia TEXT NOT NULL,
  jogador TEXT NOT NULL,
  pontos INTEGER NOT NULL,
  jogadas TEXT NOT NULL,
  criado TEXT NOT NULL,
  PRIMARY KEY (dia, jogador)
);

-- A faixa conta os jogadores do dia com menos pontos.
CREATE INDEX banho_placar_dia_pontos ON banho_placar (dia, pontos);
