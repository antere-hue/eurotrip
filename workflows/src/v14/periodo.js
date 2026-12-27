// v14/periodo.js — o período da viagem (seção 13): validar o que chega na tela, ajustar a duração principal, listar as
// durações, calcular as voltas e escrever tudo do mesmo jeito em todas as telas. Colado no W1, no W2, no W3 e no W6.
// Um período é { ida_de, ida_ate, noites_min, noites_max, dias_principal } (os nomes das colunas de voos.config_range).
// Nenhum número de regra aqui: os limites vêm de cfg. Sem require.

const Periodo = (function () {
  const DIA = 86400000;
  const CAMPOS = ['ida_de', 'ida_ate', 'dias_min', 'dias_max', 'dias'];
  const iso = (t) => new Date(t).toISOString().slice(0, 10);
  const soma = (d, n) => iso(Date.parse(d + 'T00:00:00Z') + n * DIA);
  const diasEntre = (a, b) => Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / DIA);
  const br = (d) => String(d).slice(0, 10).split('-').reverse().join('/');
  const ddmm = (d) => br(d).slice(0, 5);

  function dataValida(t) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(t))) return false;
    const x = Date.parse(t + 'T00:00:00Z');
    return !isNaN(x) && iso(x) === t;
  }
  const inteiro = (t) => (/^\d{1,3}$/.test(String(t).trim()) ? Number(t) : null);

  // A duração principal fica sempre dentro da faixa: fora dela, vale a ponta mais próxima.
  const principalDentro = (n, min, max) => Math.max(min, Math.min(max, n));

  // O que está salvo no banco, conferido (nunca devolve nada fora do limite técnico).
  function salvo(linha, cfg) {
    const L = cfg.limites_duros, I = cfg.periodo_inicial, p = linha || {};
    const r = {
      ida_de: dataValida(p.ida_de) && p.ida_de >= L.ida_de && p.ida_de <= L.ida_ate ? p.ida_de : I.ida_de,
      ida_ate: dataValida(p.ida_ate) && p.ida_ate >= L.ida_de && p.ida_ate <= L.ida_ate ? p.ida_ate : I.ida_ate,
      noites_min: principalDentro(Number(p.noites_min) || I.noites_min, L.noites_min, L.noites_max),
      noites_max: principalDentro(Number(p.noites_max) || I.noites_max, L.noites_min, L.noites_max),
    };
    if (r.ida_de > r.ida_ate) { r.ida_de = I.ida_de; r.ida_ate = I.ida_ate; }
    if (r.noites_min > r.noites_max) { r.noites_min = I.noites_min; r.noites_max = I.noites_max; }
    r.dias_principal = principalDentro(Number(p.dias_principal) || I.dias_principal, r.noites_min, r.noites_max);
    return r;
  }

  // entrada: os cinco campos como texto (endereço do painel ou formulário). Campo vazio usa o do período salvo.
  // Devolve { ok, pediu, periodo, erros, avisos }. Com erro, periodo é o salvo inteiro (nada do que veio é aproveitado).
  function validar(entrada, base, cfg) {
    const L = cfg.limites_duros, e = entrada || {};
    const tem = (k) => e[k] !== undefined && e[k] !== null && String(e[k]).trim() !== '';
    const pediu = CAMPOS.some(tem);
    const erros = [], avisos = [];
    const data = (k, padrao, nome) => {
      if (!tem(k)) return padrao;
      const t = String(e[k]).trim();
      if (!dataValida(t) || t < L.ida_de || t > L.ida_ate) { erros.push(nome + ' tem de ser uma data de ' + br(L.ida_de) + ' a ' + br(L.ida_ate) + '.'); return padrao; }
      return t;
    };
    const dias = (k, padrao, nome) => {
      if (!tem(k)) return padrao;
      const n = inteiro(e[k]);
      if (n === null || n < L.noites_min || n > L.noites_max) { erros.push(nome + ' tem de ser um número de ' + L.noites_min + ' a ' + L.noites_max + ' dias.'); return padrao; }
      return n;
    };
    const p = {
      ida_de: data('ida_de', base.ida_de, 'A primeira saída'),
      ida_ate: data('ida_ate', base.ida_ate, 'A última saída'),
      noites_min: dias('dias_min', base.noites_min, 'A duração mínima'),
      noites_max: dias('dias_max', base.noites_max, 'A duração máxima'),
      dias_principal: dias('dias', base.dias_principal, 'A duração principal'),
    };
    if (!erros.length && p.ida_de > p.ida_ate) erros.push('A primeira saída tem de ser antes da última.');
    if (!erros.length && p.noites_min > p.noites_max) erros.push('A duração mínima não pode ser maior que a máxima.');
    if (erros.length) return { ok: false, pediu, periodo: Object.assign({}, base), erros, avisos };
    const n = principalDentro(p.dias_principal, p.noites_min, p.noites_max);
    if (n !== p.dias_principal) avisos.push('A duração principal (' + p.dias_principal + ' dias) ficou fora da faixa e passou para ' + n + ' dias, a mais próxima.');
    p.dias_principal = n;
    return { ok: true, pediu, periodo: p, erros, avisos };
  }

  function duracoes(p) {
    const r = [];
    for (let n = p.noites_min; n <= p.noites_max; n++) r.push(n);
    return r;
  }
  const saidas = (p) => { const r = []; for (let d = p.ida_de; d <= p.ida_ate; d = soma(d, 1)) r.push(d); return r; };
  const voltas = (p) => ({ de: soma(p.ida_de, p.noites_min), ate: soma(p.ida_ate, p.noites_max) });
  const igual = (a, b) => ['ida_de', 'ida_ate', 'noites_min', 'noites_max', 'dias_principal'].every((k) => String(a[k]) === String(b[k]));
  const contem = (p, data_ida, noites) => data_ida >= p.ida_de && data_ida <= p.ida_ate && Number(noites) >= p.noites_min && Number(noites) <= p.noites_max;
  const parametros = (p) => ({ ida_de: p.ida_de, ida_ate: p.ida_ate, dias_min: p.noites_min, dias_max: p.noites_max, dias: p.dias_principal });

  // "10 dias (9 noites de hotel)": o voo de ida é noturno, então a primeira noite é no avião.
  const duracao = (n) => n + ' dias (' + (n - 1) + ' noites de hotel)';
  const faixa = (p) => (p.noites_min === p.noites_max ? p.noites_min + ' dias' : p.noites_min + ' a ' + p.noites_max + ' dias');
  const texto = (p) => 'saída de ' + ddmm(p.ida_de) + ' a ' + ddmm(p.ida_ate) + ', ' + faixa(p) + ', principal ' + p.dias_principal;

  return { CAMPOS, soma, diasEntre, br, ddmm, dataValida, salvo, validar, duracoes, saidas, voltas, igual, contem, parametros, duracao, faixa, texto };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = Periodo;
