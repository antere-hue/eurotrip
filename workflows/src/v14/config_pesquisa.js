// v14/config_pesquisa.js — os números da página de pesquisa do W6 (pedido de 26/12/2026). Colado no 00_config do W6,
// depois de config.js, config_extra.js e config_dias.js. Sem require, sem segredo.

const CONFIG_PESQUISA = {
  pesquisa: {
    origens: ['GRU', 'VCP'],                                                     // Congonhas não tem voo internacional
    italia: ['FCO', 'MXP', 'LIN', 'VCE', 'NAP', 'BRI', 'BDS', 'FLR', 'PSA'],
    // Cota: a coleta planeja 7 buscas por dia, 6 de voo e 1 de hotel (217 em 31 dias) e o teto é 225 (90% de 250). Sobram 8 por mês.
    google_max_mes: 8,
    google_reuso_horas: 6,        // a mesma pesquisa em menos tempo que isso reaproveita a resposta já guardada
    max_linhas: 5,
  },
};

if (typeof module !== 'undefined' && module.exports) module.exports = CONFIG_PESQUISA;
