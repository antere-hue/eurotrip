// cota.js — a cota da SerpApi (5.1, v11): lida da Account API da própria SerpApi, com a contagem própria
// (voos.v_cota_mes) como plano B; aviso e trava no cruzamento (7.4, sem estado); no máximo 1 retry por busca.
// Usado pelo 02b_extrair_conta, pelo 03_planejar_slot e pelo 05c_conferir_serpapi do W1.
//
// A RESPOSTA DA ACCOUNT API TRAZ A CHAVE DA API EM TEXTO (campo api_key). extrairConta é a única porta de entrada
// dessa resposta: devolve um objeto NOVO com só três campos (dois números e uma data). Nada da resposta crua segue
// no fluxo. Nenhum número de regra aqui: aviso, trava e limite vêm do cfg (00_config).

const Cota = (function () {
  const inteiroNaoNegativo = (x) => typeof x === 'number' && Number.isFinite(x) && x >= 0 && Math.floor(x) === x;
  const DATA = /^\d{4}-\d{2}-\d{2}$/;

  // resposta: o JSON cru de https://serpapi.com/account.json (ou qualquer coisa, se a chamada falhou).
  // Devolve { total_searches_left, this_month_usage, plan_renewal_date } ou null (fora do formato).
  function extrairConta(resposta) {
    if (!resposta || typeof resposta !== 'object' || Array.isArray(resposta) || resposta.error) return null;
    const left = resposta.total_searches_left;
    const uso = resposta.this_month_usage;
    const renova = resposta.plan_renewal_date;
    if (!inteiroNaoNegativo(left) || !inteiroNaoNegativo(uso)) return null;
    if (typeof renova !== 'string' || !DATA.test(renova.slice(0, 10))) return null;
    return { total_searches_left: left, this_month_usage: uso, plan_renewal_date: renova.slice(0, 10) };
  }

  // conta: saída de extrairConta (ou null). usadasProprias: serpapi_usadas da v_cota_mes do mês corrente.
  // Fonte 'account_api': aviso com restantes <= cfg.cota_aviso_restantes, trava com <= cfg.cota_trava_restantes.
  // Fonte 'contagem_propria' (plano B): aviso com usadas >= cfg.cota_aviso, trava com >= cfg.cota_trava.
  function estado(conta, usadasProprias, cfg) {
    if (conta) {
      const restantes = conta.total_searches_left;
      return {
        fonte: 'account_api',
        restantes,
        usadas: conta.this_month_usage,
        renova_em: conta.plan_renewal_date,
        aviso: restantes <= cfg.cota_aviso_restantes,
        travado: restantes <= cfg.cota_trava_restantes,
        pct: Math.round((1000 * (cfg.cota_limite_mes - restantes)) / cfg.cota_limite_mes) / 10,
      };
    }
    const u = Number(usadasProprias) || 0;
    return {
      fonte: 'contagem_propria',
      restantes: cfg.cota_limite_mes - u,
      usadas: u,
      renova_em: null,
      aviso: u >= cfg.cota_aviso,
      travado: u >= cfg.cota_trava,
      pct: Math.round((1000 * u) / cfg.cota_limite_mes) / 10,
    };
  }

  // O estado depois de gastar n buscas nesta execução, pela mesma fonte. A Account API foi lida antes da busca;
  // o que esta execução gastou sai dos restantes (e entra nas usadas da contagem própria).
  function depoisDoConsumo(e, n, cfg) {
    const gasto = Number(n) || 0;
    if (e.fonte === 'account_api') {
      return estado({ total_searches_left: Math.max(0, e.restantes - gasto), this_month_usage: e.usadas + gasto, plan_renewal_date: e.renova_em }, null, cfg);
    }
    return estado(null, e.usadas + gasto, cfg);
  }

  // 7.4: o aviso sai na execução em que a cota CRUZA o limite, sem estado guardado. antes: o estado lido no início
  // da execução; depois: depoisDoConsumo(antes, gasto). Devolve [] , ['aviso_80'], ['trava'] ou os dois.
  function avisosDoCruzamento(antes, depois) {
    const out = [];
    if (!antes.aviso && depois.aviso) out.push('aviso_80');
    if (!antes.travado && depois.travado) out.push('trava');
    return out;
  }

  // No máximo cfg.max_retries_por_busca retries, e nunca um retry que passe pela trava. estadoAgora: o estado
  // depois do que esta execução já gastou (depoisDoConsumo).
  function decidirRetry(tentativasFeitas, ultimaFalhou, estadoAgora, cfg) {
    const retriesFeitos = Math.max(0, tentativasFeitas - 1);
    if (!ultimaFalhou) return { tentar_de_novo: false };
    if (retriesFeitos >= cfg.max_retries_por_busca) return { tentar_de_novo: false };
    if (!estadoAgora || estadoAgora.travado) return { tentar_de_novo: false };
    return { tentar_de_novo: true, retry: true };
  }

  return { extrairConta, estado, depoisDoConsumo, avisosDoCruzamento, decidirRetry };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = Cota;
