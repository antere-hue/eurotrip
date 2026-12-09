// ---- código do node 02_so_quatro_campos (W5 Voos_Italia_Cota). Sem módulo colado. ----
// A resposta da Account API da SerpApi traz a chave da API em texto. Daqui sai SÓ: total_searches_left,
// this_month_usage, searches_per_month (inteiros >= 0) e plan_renewal_date (AAAA-MM-DD). Qualquer outro campo,
// e qualquer erro, é descartado. Falhou ou veio fora do formato: sai um objeto vazio, e o W1 usa a contagem própria.
const r = ($input.first() && $input.first().json) || {};
const inteiro = (x) => typeof x === 'number' && Number.isFinite(x) && x >= 0 && Math.floor(x) === x;
const out = {};
if (!r.error) {
  for (const k of ['total_searches_left', 'this_month_usage', 'searches_per_month']) if (inteiro(r[k])) out[k] = r[k];
  if (typeof r.plan_renewal_date === 'string' && /^\d{4}-\d{2}-\d{2}/.test(r.plan_renewal_date)) out.plan_renewal_date = r.plan_renewal_date.slice(0, 10);
}
return [{ json: out }];
