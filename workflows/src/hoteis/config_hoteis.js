// hoteis/config_hoteis.js — os números da pesquisa de hospedagem (pedido de 27/12/2026). Colado no 00_config da coleta e da
// página de hotéis, depois de config.js, config_extra.js e config_dias.js. Sem require, sem segredo.
// A faixa de preço NÃO mora aqui: fica em voos.hotel_faixas, uma linha por cidade, e o Rodrigo muda pela página.

const CONFIG_HOTEIS = {
  hoteis: {
    buscas_dia: 1,                // a vaga que saiu dos voos: 6 + 1 = 7 por dia
    adultos: 2,
    moeda: 'EUR',
    nota_busca: { codigo: 8, valor: 4.0 },   // o Google só filtra por 3,5 / 4,0 / 4,5 (escala de 5)
    dias_historico: 400,
    max_linhas: 8,
    preco_max_aceito: 5000,       // sanidade por noite, em euros
    // parada: o nome da base no roteiro_dias.js, quando é diferente da cidade.
    // ref: o ponto de onde se mede a distância. Ordem = desempate do rodízio.
    cidades: [
      { cidade: 'Roma', consulta: 'Hotéis em Roma, Itália', ref: 'de Roma Termini', lat: 41.9010, lng: 12.5018 },
      { cidade: 'Nápoles', consulta: 'Hotéis em Nápoles, Itália', ref: 'da estação Napoli Centrale', lat: 40.8529, lng: 14.2723 },
      { cidade: 'Sorrento', consulta: 'Hotéis em Sorrento, Itália', ref: 'da Piazza Tasso', lat: 40.6263, lng: 14.3758 },
      { cidade: 'Matera', consulta: 'Hotéis em Matera, Itália', ref: 'da Piazza Vittorio Veneto', lat: 40.6664, lng: 16.6065 },
      { cidade: 'Polignano a Mare', parada: 'Puglia', consulta: 'Hotéis em Polignano a Mare, Itália', ref: 'do centro histórico', lat: 40.9961, lng: 17.2189 },
      { cidade: 'Veneza', consulta: 'Hotéis em Veneza, Itália', ref: 'da ponte de Rialto', lat: 45.4380, lng: 12.3359 },
      { cidade: 'Florença', consulta: 'Hotéis em Florença, Itália', ref: 'da estação Santa Maria Novella', lat: 43.7764, lng: 11.2480 },
    ],
  },
};

if (typeof module !== 'undefined' && module.exports) module.exports = CONFIG_HOTEIS;
