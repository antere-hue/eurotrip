// config.js — os números da especificação v13 num lugar só, espelho do que vai no node 00_config do n8n.
// Por que existe: a lógica (veredito.js e irmãos) não embute nenhum limite (seção 4.3 e 8.5). Ela recebe este
// objeto. Mudar um limite é mudar aqui e no 00_config, nunca a lógica, e não invalida o histórico.
// Nada aqui é segredo nem dado pessoal: telefones vêm de voos.destinatarios e o token de voos.painel_tokens.

const CONFIG_PADRAO = {
  adultos: 2,
  moeda: 'BRL',

  // 6 e 6.1: veredito
  teto_total: 10000,
  dias_minimos_historico: 14,
  fator_abaixo_media: 0.90,   // (b) preco <= media_7d x 0,90
  fator_caro: 1.10,           // 🔴 preco >= media_7d x 1,10

  // 4.1: sanidade
  faixa_suspeito_pp: [0.45, 0.55],   // as duas pontas entram
  janelas: {
    rt:    { ida_de: '2027-10-01', ida_ate: '2027-10-21', noites_min: 9, noites_max: 11 },
    ida:   { de: '2027-10-01', ate: '2027-10-21' },
    volta: { de: '2027-10-10', ate: '2027-11-01' },
  },

  // 4.3: qualidade
  max_escalas_por_perna: 1,
  duracao_max_perna_min: 1320,
  espera_max_conexao_min: 480,

  // 5.6: 2 bilhetes
  min_economia_2_bilhetes: 300,

  // 5.1 (v11): cota SerpApi. A fonte é a Account API (buscas restantes); a contagem própria (usadas no mês da
  // v_cota_mes) é o plano B quando a Account API falha ou responde fora do formato.
  cota_limite_mes: 250,
  cota_aviso_restantes: 50,   // Account API: aviso com total_searches_left <= 50 (80% de 250 usados)
  cota_trava_restantes: 25,   // Account API: trava com total_searches_left <= 25 (90% usados)
  cota_aviso: 200,            // plano B: aviso com 200 usadas
  cota_trava: 225,            // plano B: trava com 225 usadas
  max_retries_por_busca: 1,

  // 7.3 (v11, decisão 41): o W1 nasceu com os envios desligados. Desligado, decide tudo e diz o que enviaria, mas não
  // envia nada e não gasta o limite de 1 alerta por rota por dia. O passo 8 (12/12/2026) ligou aqui e no 00_config.
  ENVIAR_ALERTAS: true,

  // 5.2 a 5.5: coleta
  intervalo_aviasales_horas: 1,
  horas_slots: { cal_rt_10: 0, adaptativo: 1, cal_ida: 2, cal_volta_a: 3, cal_volta_b: 4, detalhe_manha: 9, detalhe_tarde: 15 },
  round_trip_days: { base: 10, par: 9, impar: 11 },
  volta_a: { par: 'FCO', impar: 'NAP' },
  volta_b: { par: 'BRI', impar: 'BDS' },
  rotas: ['GRU⇄FCO', 'GRU→FCO / NAP→GRU', 'GRU→FCO / BRI→GRU', 'GRU→FCO / BDS→GRU'],
  aviasales_chamadas: [
    { origem: 'GRU', destino: 'FCO', ida_e_volta: true },
    { origem: 'GRU', destino: 'FCO', ida_e_volta: false },
    { origem: 'FCO', destino: 'GRU', ida_e_volta: false },
    { origem: 'NAP', destino: 'GRU', ida_e_volta: false },
    { origem: 'BRI', destino: 'GRU', ida_e_volta: false },
    { origem: 'BDS', destino: 'GRU', ida_e_volta: false },
  ],
  aviasales_mes: '2027-10',
  aviasales_mes_volta: '2027-10',   // decisão 48: return_at da chamada de ida e volta (some a volta de 01/11)
  // 5.2: stops 2 = no máximo 1 escala (0 qualquer, 1 só direto, 3 até 2), em toda busca SerpApi.
  serpapi_fixos: { adults: 2, currency: 'BRL', hl: 'pt', gl: 'br', stops: 2 },

  // Decisões 47 e 49 (passo 7): alvo da busca detalhada (alvo_detalhe.js).
  pular_sem_tarifa_dias: [2, 4, 7],   // 47: último detalhe sem_tarifa tira a combinação por 2, depois 4, depois 7 dias
  repetir_ok_dias: 2,                 // 49: detalhada com ok há menos de 2 dias não volta às 09:00 nem às 15:00

  // 7.2 e 7.4: mensagens
  top_n: 5,
  hora_conferencia_coletor: 7,
  fracao_minima_horas_coletor: 0.5,
};

if (typeof module !== 'undefined' && module.exports) module.exports = CONFIG_PADRAO;
