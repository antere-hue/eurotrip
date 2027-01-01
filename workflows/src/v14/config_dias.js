// v14/config_dias.js — a duração flexível (decisões 50 a 57 da especificação, seção 13). O período é do Rodrigo e mora no
// banco (voos.config_range); aqui ficam só o limite técnico, o valor inicial e os números do rodízio.
// "Dias" = data da volta menos data da ida (a coluna do banco se chama noites). Colado no 00_config do W1, do W2, do W3 e
// do W6, depois do config.js e do config_extra.js, e vale sobre eles. Sem require, sem segredo.

const CONFIG_DIAS = {
  // Limite técnico: só contra erro de digitação. O mesmo intervalo está nos CHECK de config_range e ancoras.
  limites_duros: { ida_de: '2027-10-01', ida_ate: '2027-10-21', noites_min: 3, noites_max: 30 },
  // Vale enquanto o banco não responder com um período salvo.
  periodo_inicial: { ida_de: '2027-10-01', ida_ate: '2027-10-21', noites_min: 9, noites_max: 15, dias_principal: 10 },
  // 13.3: a sanidade marca inválido só o que está fora do limite técnico; o período é filtro de leitura.
  janelas: {
    rt:    { ida_de: '2027-10-01', ida_ate: '2027-10-21', noites_min: 3, noites_max: 30 },
    ida:   { de: '2027-10-01', ate: '2027-10-21' },
    volta: { de: '2027-10-04', ate: '2027-11-20' },   // 01/10 + 3 e 21/10 + 30
  },
  confirmacao_noites: { min: 3, max: 30 },            // W6: o que o formulário aceita

  // 13.5: rodízio das outras durações
  varredura_outras_duracoes: 3,                       // domingo, das 01:00 às 03:00
  // 13.5: chamadas do mês seguinte, só quando o período tem volta nele
  aviasales_mes_extra: { mes: '2027-11', horas: [4, 16], aeroportos_volta: ['FCO', 'NAP', 'BRI', 'BDS'] },
  // 13.6: idade do preço no mapa de calor
  mapa_dias_fresco: 7,
  mapa_dias_max: 14,
  // Seção 15: vale sobre a lista do config.js (v13). Na mesma ordem de rotas_retorno.
  rotas: ['GRU⇄FCO', 'GRU→FCO / NAP→GRU', 'GRU→MXP / NAP→GRU', 'GRU→MXP / FCO→GRU', 'GRU→FCO / BRI→GRU', 'GRU→FCO / BDS→GRU'],
  detalhes_por_dia: 4,
  // Em dia par, menos domingo, o calendário da duração principal se repete numa destas horas, em rodízio.
  termometro_horas: [9, 15, 21],
  quando_comprar: {
    dias_min_por_dia_da_semana: 4, medicoes_min_por_hora: 5,
    diferenca_minima: 0.005, fator_ruido: 2,           // o ganho tem de passar de 0,5% e de 2 erros padrão
    dias_meta: 60,
    // Médias gerais do Google para voos internacionais, noticiadas em out/2026. Não são desta rota.
    antecedencia: { melhor_dias: 89, de_dias: 50, ate_dias: 133, fonte: 'https://9to5google.com/2026/10/05/google-flights-cheap-times/' },
  },
  caminho_hoteis: '/webhook/voos-italia-hoteis',       // página da outra conversa: mesmo host e o token que já está na URL
};

if (typeof module !== 'undefined' && module.exports) module.exports = CONFIG_DIAS;
