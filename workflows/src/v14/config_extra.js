// v14/config_extra.js — os números das regras de 14/12/2026 (PLANO-V14.md), somados ao config.js da v13.
// No 00_config do W1 e do W2 este texto vem colado depois do config.js: CONFIG_PADRAO + CONFIG_V14_EXTRA.
// A lógica não embute nenhum destes números. Nada aqui é segredo nem dado pessoal. Sem require.

const CONFIG_V14_EXTRA = {
  // Item 1: veredito por mediana e percentil (nunca média simples)
  teto_total: 10000,
  dias_minimos_historico: 14,
  percentil_compre: 0.25,          // 🟢 exige total <= P25 da rota
  // 🔴 é total > mediana da rota (sem fator)

  // Item 2: confirmação e frescor
  idade_max_veredito_horas: 6,     // preço mais velho que isso vira só histórico
  aeroportos_sp: ['GRU', 'VCP', 'CGH'],
  passageiros_confirmacao: 2,

  // Item 3: bilhetes separados
  separado_economia_min_pct: 0.15, // >= 15% mais barato que o melhor bilhete único
  separado_conexao_min_min: 240,   // >= 4h quando há autotransferência no retorno

  // Item 7: alertas
  hora_resumo: 7,                  // único resumo do dia
  alerta_queda_pct: 0.10,          // queda >= 10% em 24h na melhor rota

  // Item 8: fases
  fase_observacao_ate: '2027-03-31',
  observacao_excecao_total: 7500,  // confirmado <= R$ 7.500 vira 🟢 mesmo na observação

  // Item 9: painel
  token_aviso_vencimento_dias: 7,

  // Item 10: âncoras (o período e os limites dele estão no config_dias.js)
  serpapi_buscas_dia: 6,           // só voos; a 7ª busca do dia (06:00) é da pesquisa de hotéis (27/12/2026)
  dia_varredura_semanal: 0,        // 0 = domingo (fuso de São Paulo)
  promover_se_mais_barato_pct: 0.10,
  max_ancoras_promovidas: 2,
  // Seção 15: entram as 2 rotas por Milão. As mesmas 6 rotas estão em voos.ancoras_do_periodo.
  rotas_retorno: { 'GRU⇄FCO': 'FCO', 'GRU→FCO / NAP→GRU': 'NAP', 'GRU→MXP / NAP→GRU': 'NAP', 'GRU→MXP / FCO→GRU': 'FCO', 'GRU→FCO / BRI→GRU': 'BRI', 'GRU→FCO / BDS→GRU': 'BDS' },
  rotas_chegada: { 'GRU⇄FCO': 'FCO', 'GRU→FCO / NAP→GRU': 'FCO', 'GRU→MXP / NAP→GRU': 'MXP', 'GRU→MXP / FCO→GRU': 'MXP', 'GRU→FCO / BRI→GRU': 'FCO', 'GRU→FCO / BDS→GRU': 'FCO' },

  // Item 5: fontes
  falhas_seguidas_alerta: 3,
  aviso_cota_pct: 0.80,
};

if (typeof module !== 'undefined' && module.exports) module.exports = CONFIG_V14_EXTRA;
