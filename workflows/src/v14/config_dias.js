// v14/config_dias.js — a duração da viagem, pedido de 24/12/2026: o formulário aceita volta de até 20 dias depois da ida,
// e a pesquisa base passa a incluir viagens de 15 dias. "Dias" = data da volta menos data da ida (o mesmo número que o
// banco chama de noites). Colado no 00_config do W1 e do W6, depois do config.js e do config_extra.js, e vale sobre eles.
// O W2 e o W3 não precisam dele: leem as âncoras e o range do banco. Sem require, sem segredo.

const CONFIG_DIAS = {
  // W1: o que a coleta aceita e procura. As âncoras (e o veredito) continuam em 10 noites.
  janelas: {
    rt:    { ida_de: '2027-10-01', ida_ate: '2027-10-21', noites_min: 9, noites_max: 15 },
    ida:   { de: '2027-10-01', ate: '2027-10-21' },
    volta: { de: '2027-10-10', ate: '2027-11-05' },   // 21/10 + 15
  },
  limites_duros: { ida_de: '2027-10-01', ida_ate: '2027-10-21', noites_min: 9, noites_max: 15 },
  noites_varredura: [9, 11, 15],   // domingo: um calendário para cada, além das 10 noites (12 a 14 não gastam busca)
  noites_base_extra: 15,           // dia comum: calendário às 06:00, dia sim, dia não (reveza com a reconfirmação)

  // W6: o que o formulário aceita
  confirmacao_noites: { min: 9, max: 20 },
};

if (typeof module !== 'undefined' && module.exports) module.exports = CONFIG_DIAS;
