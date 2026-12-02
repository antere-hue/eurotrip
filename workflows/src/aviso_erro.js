// aviso_erro.js — corpo do node 02_montar_aviso do W4 (Voos_Italia_Erro, seção 8.7 da especificação v10): monta o
// aviso curto de falha do W1, do W2 ou do W3, e LIMPA a mensagem de erro antes, porque ela pode trazer segredo.
// O risco concreto: a credencial da SerpApi é httpQueryAuth, a chave vai na query string, e a mensagem de erro de um
// nó HTTP pode trazer a URL inteira. Sem limpeza, o aviso mandaria a chave por WhatsApp.
//
// COMO ESTE ARQUIVO É USADO, E O QUE PODE SER MEXIDO
// Mesma regra do veredito.js (8.5): o texto inteiro é colado, sem mudar nada, no topo do Code node 02_montar_aviso,
// e depois dele vem o código do node. O runner compara o sha256 da cópia com o deste arquivo.
//   - Nada de require, import ou API só do Node.
//   - Nenhum telefone, token ou chave aqui. O repositório é público.
//   - A ÚLTIMA LINHA publica o objeto para o Node só quando "module" existe. Não apague e não ponha nada depois.

const AvisoErro = (function () {
  const TAMANHO_MAXIMO_ERRO = 300;
  const MASCARA = '***';
  const PARAMETROS = ['api_key', 'apikey', 'access_token', 'token', 'secret', 'key'];
  const CABECALHOS = ['authorization', 'x-access-token'];

  // 1. Parâmetro sensível, em URL ou solto no texto: o que vem depois do sinal de igual vira ***
  const RE_PARAMETRO = new RegExp('(^|[?&\\s,;(\\[{"\'])(' + PARAMETROS.join('|') + ')=([^&\\s"\'#,;)\\]}]*)', 'gi');
  // 2. Cabeçalho sensível (Authorization ou X-Access-Token), escrito como texto ou como JSON: fica o nome, o valor vira ***.
  const RE_CABECALHO = new RegExp('("?)(' + CABECALHOS.join('|') + ')("?)(\\s*[:=]\\s*)("?)(?:bearer\\s+|basic\\s+|token\\s+)?[^\\s",}]+("?)', 'gi');
  // 3. URL inteira: corta na "?", fica domínio e caminho.
  const RE_URL_QUERY = /(https?:\/\/[^\s"'?#<>]+)\?[^\s"'<>]*/gi;

  function limpar(texto, limite) {
    let t = String(texto == null ? '' : texto);
    t = t.replace(RE_CABECALHO, (m, a1, nome, a2, sep, a3, a4) => a1 + nome + a2 + sep + a3 + MASCARA + a4);
    t = t.replace(RE_PARAMETRO, (m, antes, nome) => antes + nome + '=' + MASCARA);
    t = t.replace(RE_URL_QUERY, '$1');
    const max = limite || TAMANHO_MAXIMO_ERRO;
    return t.length > max ? t.slice(0, max - 1) + '…' : t;
  }

  function horaSaoPaulo(agora) {
    try {
      const p = new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', year: 'numeric',
        hour: '2-digit', minute: '2-digit', hour12: false }).formatToParts(agora);
      const v = (tipo) => (p.find((x) => x.type === tipo) || {}).value;
      return v('day') + '/' + v('month') + '/' + v('year') + ' ' + v('hour') + ':' + v('minute');
    } catch (e) {
      return new Date(agora.getTime() - 3 * 3600 * 1000).toISOString().slice(0, 16).replace('T', ' ');
    }
  }

  // entrada: o item do Error Trigger do n8n: { execution: { id, lastNodeExecuted, error: { message } }, workflow: { name } }
  function montar(entrada, agora) {
    const ex = (entrada && entrada.execution) || {};
    const wf = (entrada && entrada.workflow) || {};
    const erro = ex.error || {};
    return [
      '⚠️ *Monitor Itália: falha*',
      'Workflow: ' + limpar(wf.name || 'desconhecido', 80),
      'Nó: ' + limpar(ex.lastNodeExecuted || erro.node && erro.node.name || 'desconhecido', 80),
      'Hora: ' + horaSaoPaulo(agora) + ' (São Paulo)',
      'Erro: ' + limpar(erro.message || erro.description || 'sem mensagem'),
      'Execução: ' + limpar(ex.id || '—', 40),
    ].join('\n');
  }

  return { limpar, montar, horaSaoPaulo, TAMANHO_MAXIMO_ERRO };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = AvisoErro;
