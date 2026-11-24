/**
 * Os cinco numeros do teste do M1 (plano, "Metricas e criterios de decisao"), tirados das linhas da tabela `eventos`.
 * Funcao pura e sem import: `npm run medicao` (ferramentas/medicao.ts) roda este arquivo direto no Node.
 * As contas estao em docs/superpowers/specs/2026-11-23-medicao-design.md, "Os cinco numeros".
 */

/** Uma linha de `eventos`, so com o que as contas usam. `dia` e o dia de Brasilia do evento. */
export interface Linha {
  jogador: string;
  nome: string;
  dados: string;
  dia: string;
}

export type Veredito = 'seguir' | 'ajustar' | 'repensar' | 'sem dados';

/** Um numero: o valor (porcentagem de 0 a 100, ou minutos na sessao), o tamanho do grupo e o veredito do plano. */
export interface Numero {
  valor: number | null;
  grupo: number;
  veredito: Veredito;
}

export interface Numeros {
  diaSeguinte: Numero;
  seteDias: Numero;
  sessaoMin: Numero;
  limpeza30: Numero;
  banhoVoltou: Numero;
  apoio: {
    jogadores: number;
    /** Estrearam e nao fizeram nenhuma jogada (robos de busca, quem so abriu): fora de todos os numeros. */
    semJogada: number;
    sessaoMedianaMin: number | null;
    banhoConcluidoVoltou: number | null;
    compartilhar: Record<string, number>;
  };
}

/** Os cortes do plano: a partir de `seguir` e "seguir"; a partir de `ajustar`, "ajustar"; abaixo, "repensar". */
const CORTES = {
  diaSeguinte: { seguir: 35, ajustar: 25 },
  seteDias: { seguir: 12, ajustar: 6 },
  sessaoMin: { seguir: 5, ajustar: 3 },
  limpeza30: { seguir: 90, ajustar: 75 },
  banhoVoltou: { seguir: 40, ajustar: 20 },
};

/** Codigos dos robos de teste, que nunca entram nas contas. */
const ROBO = 'robo-teste-';
/**
 * Sem toque, o relogio da sessao no jogo para 60 s depois da abertura (IDLE_CAP_MS em src/ui/medicao.ts). Recarregar
 * ou voltar a aba tambem reinicia esses 60 s, entao uma sessao maior que isso e quase sempre de quem tocou: conta
 * como jogada.
 */
const SESSAO_COM_TOQUE_S = 60;

/** `dia` mais `n` dias, em "AAAA-MM-DD". */
export function somaDias(dia: string, n: number): string {
  const [y, m, d] = dia.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}

function dados(linha: Linha): Record<string, unknown> {
  try {
    const v: unknown = JSON.parse(linha.dados);
    return typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

function numero(valor: number | null, grupo: number, corte: { seguir: number; ajustar: number }): Numero {
  if (valor === null || grupo === 0) return { valor: null, grupo: 0, veredito: 'sem dados' };
  const veredito: Veredito = valor >= corte.seguir ? 'seguir' : valor >= corte.ajustar ? 'ajustar' : 'repensar';
  return { valor, grupo, veredito };
}

const parte = (sim: number, grupo: number) => (grupo === 0 ? null : (100 * sim) / grupo);

/** Os cinco numeros com as linhas de `eventos` ate `hoje` (dia de Brasilia), sem os codigos em `ignorar`. */
export function cincoNumeros(linhas: Linha[], hoje: string, ignorar: ReadonlySet<string> = new Set()): Numeros {
  interface Jogador {
    estreia: string | null;
    /** Fez ao menos uma jogada: primeira_limpeza, partida_fim, banho_inicio ou uma sessao com toque. */
    jogou: boolean;
    ativos: Set<string>;
    limpeza: number | null;
    banhoInicio: boolean;
    banhoFim: boolean;
    sessoes: Map<string, number>;
  }
  const jogadores = new Map<string, Jogador>();
  const compartilhar: Record<string, number> = {};
  for (const linha of linhas) {
    if (linha.jogador.startsWith(ROBO) || ignorar.has(linha.jogador)) continue;
    let p = jogadores.get(linha.jogador);
    if (!p) {
      p = { estreia: null, jogou: false, ativos: new Set(), limpeza: null, banhoInicio: false, banhoFim: false, sessoes: new Map() };
      jogadores.set(linha.jogador, p);
    }
    const d = dados(linha);
    switch (linha.nome) {
      case 'primeira_abertura':
        if (p.estreia === null || linha.dia < p.estreia) p.estreia = linha.dia;
        p.ativos.add(linha.dia);
        break;
      case 'abertura':
        p.ativos.add(linha.dia);
        break;
      case 'primeira_limpeza':
        p.jogou = true;
        if (typeof d.segundos === 'number') p.limpeza = p.limpeza === null ? d.segundos : Math.min(p.limpeza, d.segundos);
        break;
      case 'sessao': {
        // retratos da mesma sessao (o mesmo `inicio`) contam uma vez, o maior
        if (typeof d.segundos !== 'number') break;
        if (d.segundos > SESSAO_COM_TOQUE_S) p.jogou = true;
        const chave = typeof d.inicio === 'number' ? String(d.inicio) : `sem-inicio-${p.sessoes.size}`;
        p.sessoes.set(chave, Math.max(p.sessoes.get(chave) ?? 0, d.segundos));
        break;
      }
      case 'partida_fim':
        p.jogou = true;
        break;
      case 'banho_inicio':
        p.jogou = true;
        p.banhoInicio = true;
        break;
      case 'banho_fim':
        p.banhoFim = true;
        break;
      case 'compartilhar': {
        const r = typeof d.resultado === 'string' ? d.resultado : '?';
        compartilhar[r] = (compartilhar[r] ?? 0) + 1;
        break;
      }
    }
  }

  const estrearam = [...jogadores.values()].filter((p): p is Jogador & { estreia: string } => p.estreia !== null);
  // quem estreou sem nenhuma jogada (o robo de busca que so abre a pagina) fica fora de todos os numeros
  const comEstreia = estrearam.filter((p) => p.jogou);
  // o dia seguinte de quem estreou ontem e hoje, que nao acabou; o 7o dia, o mesmo
  const d1 = comEstreia.filter((p) => somaDias(p.estreia, 1) < hoje);
  const d7 = comEstreia.filter((p) => somaDias(p.estreia, 7) < hoje);
  const voltaram = comEstreia.filter((p) => [...p.ativos].some((dia) => dia > p.estreia));
  const sessoes = comEstreia.flatMap((p) => [...p.sessoes.values()]).map((s) => s / 60);
  const ordenadas = [...sessoes].sort((a, b) => a - b);
  const meio = ordenadas.length / 2;
  const mediana =
    ordenadas.length === 0 ? null : ordenadas.length % 2 === 1 ? ordenadas[Math.floor(meio)] : (ordenadas[meio - 1] + ordenadas[meio]) / 2;

  return {
    diaSeguinte: numero(parte(d1.filter((p) => p.ativos.has(somaDias(p.estreia, 1))).length, d1.length), d1.length, CORTES.diaSeguinte),
    seteDias: numero(parte(d7.filter((p) => p.ativos.has(somaDias(p.estreia, 7))).length, d7.length), d7.length, CORTES.seteDias),
    sessaoMin: numero(sessoes.length === 0 ? null : sessoes.reduce((a, b) => a + b, 0) / sessoes.length, sessoes.length, CORTES.sessaoMin),
    limpeza30: numero(parte(comEstreia.filter((p) => p.limpeza !== null && p.limpeza <= 30).length, comEstreia.length), comEstreia.length, CORTES.limpeza30),
    banhoVoltou: numero(parte(voltaram.filter((p) => p.banhoInicio).length, voltaram.length), voltaram.length, CORTES.banhoVoltou),
    apoio: {
      jogadores: comEstreia.length,
      semJogada: estrearam.length - comEstreia.length,
      sessaoMedianaMin: mediana,
      banhoConcluidoVoltou: parte(voltaram.filter((p) => p.banhoFim).length, voltaram.length),
      compartilhar,
    },
  };
}
