// montar_w3.js — gera workflows/Voos_Italia_Painel_GET.json (W3, o painel) a partir dos módulos de workflows/src/.
// Uso: node workflows/src/montar_w3.js        (escreve o JSON e atualiza o manifesto de sha256)
//
// Mesmo método do montar_w1.js e do montar_w2.js: cada Code node é o texto INTEIRO de um ou mais módulos, sem mudança,
// numa ordem fixa, seguido do código próprio do node. Este arquivo não vai para o n8n.
// Nenhum token aqui: o token vive só em voos.painel_tokens (3.3). O W3 lê, compara e mascara (7.5).

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const W2 = require('./montar_w2.js');

const SRC = __dirname;
const SAIDA = path.join(SRC, '..', 'Voos_Italia_Painel_GET.json');
const MANIFESTO = path.join(SRC, 'manifesto_sha256.json');
const sha256 = (t) => crypto.createHash('sha256').update(t).digest('hex');
const ler = (n) => fs.readFileSync(path.join(SRC, n), 'utf8');

// 8.2
const CRED = { postgres: { postgres: { id: 'ESsOJiJVbTZ5O5Ux', name: 'postgres_cloudfy' } } };
const W3_ID = '0jlXX3Mn1nJzJyGu';
const W4_ID = 'FMJxBOdhzPi7e74h';
const CAMINHO = 'voos-italia';

// ------------------------------------------------------------------ código próprio dos Code nodes
const PROPRIO = {
  '00_config': `// Os números de regra, do config.js (o mesmo do W1 e do W2). Paleta e abas ficam no painel.js (05).
return [{ json: CONFIG_PADRAO }];`,

  '02b_compara_token': `// 7.5: compara o ?token= com o vigente e confere a validade. Nenhuma saída leva o token (só a máscara).
const q = ($('01_webhook_get').first().json.query) || {};
const linhas = $input.all().map((i) => i.json).filter((l) => l && l.segredo);
const r = PainelToken.validar(q.token, linhas[0] || null, new Date());
// A janela do último resumo (a mesma conta do W2), para a aba resumo.
const agora = $now.setZone('America/Sao_Paulo');
// As abas de Painel.ABAS (o teste confere que são as mesmas); qualquer outra coisa vira a padrão.
const ABAS = ['resumo', 'grafico', 'quando-comprar', 'fontes', 'saude'];
const pedida = String(q.aba || '').trim().toLowerCase();
return [{ json: { token_valido: r.token_valido, motivo: r.motivo, token: r.token, aba: ABAS.indexOf(pedida) >= 0 ? pedida : 'resumo',
  janela: Resumo.janela(agora.toFormat('yyyy-MM-dd'), agora.hour) } }];`,

  '04g_nova_tentativa': `// Retentativa da leitura da aba: 1 nova tentativa depois de 1 s; na segunda falha, desiste.
const t = $('02b_compara_token').first().json;
const tentativa = $runIndex + 1;
return [{ json: { aba: t.aba, tentativa, desistir: tentativa >= 2 } }];`,

  '05_montar_html': `const cfg = $('00_config').first().json;
const t = $('02b_compara_token').first().json;
const d = $input.first().json;
const agora = new Date().toISOString();
if (d.desistir === true) return [{ json: Painel.paginaErro(t.aba, agora) }];
let extra = {};
if (t.aba === 'resumo') {
  // O mesmo miolo do 05 do W2, sem o link do painel (a página não carrega o token).
  const r = RankingResumo.montar({
    janela: t.janela, fim_utc: d.fim_utc, ofertas: d.ofertas || [], ofertas_anteriores: d.ofertas_anteriores || [],
    ofertas_48h: d.ofertas_48h || [], buscas: d.buscas || {}, total_ofertas: d.total_ofertas, referencias: d.referencias || [],
    historico: d.historico || {}, tipico: d.tipico || {}, horas: d.horas || {}, cota_usadas: d.cota_usadas, link_painel: null,
  }, cfg);
  extra = { texto: r.texto };
}
return [{ json: Painel.pagina(t.aba, d, cfg, agora, extra) }];`,
};

const MODULOS = {
  '00_config': ['config.js'],
  '02b_compara_token': ['painel_token.js', 'resumo.js'],
  '04g_nova_tentativa': [],
  '05_montar_html': ['veredito.js', 'dois_bilhetes.js', 'mensagem.js', 'resumo.js', 'ranking_resumo.js', 'painel.js'],
};

function codigo(no) {
  const mods = MODULOS[no];
  if (!mods.length) return PROPRIO[no] + '\n';
  return mods.map(ler).join('') + '\n// ---- código do node ' + no + ' (W3). Acima: ' + mods.join(', ') + ' inteiros, sem mudança. ----\n' + PROPRIO[no] + '\n';
}

// ------------------------------------------------------------------ SQL (só leitura)
const semFim = (sql) => sql.trim().replace(/;\s*$/, '');

// Em toda aba (7.6): a idade do dado por rota.
const ULTIMA = `(select coalesce(jsonb_object_agg(u.rota, to_char(u.m at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')), '{}'::jsonb)
   from (select rota, max(criado_em) as m from voos.ofertas where valido and perna = 'rt' group by 1) u) as ultima_por_rota`;
const DIAS = `(select coalesce(max(dias_de_historico), 0) from voos.v_historico_rota)::int as dias_historico`;

// O 04 do W2 lê o token para a linha 📊; o painel não precisa dele: a coluna vira null aqui.
const SEGREDO_W2 = /\(select v\.segredo from voos\.painel_tokens[\s\S]*?\) as painel_segredo/;
if (!SEGREDO_W2.test(W2.SQL_REFERENCIAS)) throw new Error('montar_w3: não achei a leitura do token no 04 do W2');
const SQL = {};
SQL.resumo = `-- 04a_ler_resumo (W3): o mesmo que o 03 e o 04 do W2 leem para o último resumo, numa linha. Só leitura.
-- Parâmetro único ($1, jsonb): a janela do último resumo, do 02b_compara_token.
select true as ok, a.*, b.*, ${ULTIMA}
from (
${semFim(W2.SQL_OFERTAS)}
) a cross join (
${semFim(W2.SQL_REFERENCIAS).replace(SEGREDO_W2, 'null::text as painel_segredo')}
) b;`;

SQL.grafico = `-- 04b_ler_grafico (W3): as duas camadas separadas (calendário e confirmada). Só leitura.
with s as (
  select rota, (criado_em at time zone 'America/Sao_Paulo')::date as dia,
         case when confirmada then 'confirmada' else 'calendario' end as camada, min(preco_total) as preco
  from voos.ofertas where valido and perna = 'rt' and criado_em >= now() - interval '60 days' group by 1, 2, 3
), c as (
  select rota, data_ida, case when confirmada then 'confirmada' else 'calendario' end as camada, min(preco_total) as preco
  from voos.ofertas where valido and perna = 'rt' and criado_em >= now() - interval '48 hours' group by 1, 2, 3
)
select true as ok,
  coalesce((select jsonb_agg(jsonb_build_object('rota', rota, 'dia', dia, 'camada', camada, 'preco', preco) order by dia) from s), '[]'::jsonb) as serie,
  coalesce((select jsonb_agg(jsonb_build_object('rota', rota, 'data_ida', data_ida, 'camada', camada, 'preco', preco)) from c), '[]'::jsonb) as calor,
  ${ULTIMA};`;

SQL['quando-comprar'] = `-- 04c_ler_quando_comprar (W3): dia da semana × período, preço da coleta sobre a média da própria rota. Só leitura.
with h as (
  select rota, date_trunc('hour', criado_em) as hr, min(preco_total) as p
  from voos.ofertas where valido and perna = 'rt' group by 1, 2
), m as (select rota, avg(p) as mp from h group by 1),
x as (
  select extract(isodow from h.hr at time zone 'America/Sao_Paulo')::int as dow,
         case when extract(hour from h.hr at time zone 'America/Sao_Paulo') < 7 then 'madrugada'
              when extract(hour from h.hr at time zone 'America/Sao_Paulo') < 12 then 'manhã'
              when extract(hour from h.hr at time zone 'America/Sao_Paulo') < 19 then 'tarde' else 'noite' end as periodo,
         h.p / m.mp as r
  from h join m using (rota)
)
select true as ok, ${DIAS},
  coalesce((select jsonb_agg(jsonb_build_object('dow', dow, 'periodo', periodo, 'indice', indice, 'n', n) order by dow, periodo)
            from (select dow, periodo, round(avg(r)::numeric, 4) as indice, count(*) as n from x group by 1, 2) g), '[]'::jsonb) as matriz,
  ${ULTIMA};`;

SQL.fontes = `-- 04d_ler_fontes (W3): quem acha mais barato nos últimos 30 dias. Só leitura.
with o as (
  select o.rota, (o.criado_em at time zone 'America/Sao_Paulo')::date as dia, coalesce(b.fonte, 'sem fonte') as fonte, o.preco_total
  from voos.ofertas o left join voos.buscas b on b.id = o.busca_id
  where o.valido and o.perna = 'rt' and o.criado_em >= now() - interval '30 days'
), menor as (select rota, dia, min(preco_total) as p from o group by 1, 2),
vence as (select distinct o.rota, o.dia, o.fonte from o join menor m on m.rota = o.rota and m.dia = o.dia and o.preco_total = m.p)
select true as ok, ${DIAS},
  coalesce((select jsonb_agg(jsonb_build_object('fonte', f.fonte, 'ofertas', f.n, 'menor', f.menor,
              'vezes_mais_barata', (select count(*) from vence v where v.fonte = f.fonte)) order by f.menor)
            from (select fonte, count(*) as n, min(preco_total) as menor from o group by 1) f), '[]'::jsonb) as fontes,
  ${ULTIMA};`;

SQL.saude = `-- 04e_ler_saude (W3): cota, execuções, erros, inválidas por motivo, cobertura por rota e horas sem coleta. Só leitura.
select true as ok,
  (select to_jsonb(c) from voos.v_cota_mes c order by c.mes desc limit 1) as cota,
  coalesce((select jsonb_agg(to_jsonb(e) order by e.dia desc, e.fonte, e.modo, e.status) from voos.v_execucoes_dia e
            where e.dia >= (now() at time zone 'America/Sao_Paulo')::date - 6), '[]'::jsonb) as execucoes,
  coalesce((select jsonb_agg(jsonb_build_object('fonte', fonte, 'status', status, 'n', n, 'ultima', ultima) order by n desc)
            from (select fonte, status, count(*) as n, to_char(max(buscado_em) at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as ultima
                  from voos.buscas where status not in ('ok', 'sem_tarifa') and buscado_em >= now() - interval '7 days' group by 1, 2) x), '[]'::jsonb) as erros,
  coalesce((select jsonb_agg(jsonb_build_object('motivo', motivo, 'n', n) order by n desc)
            from (select coalesce(motivo_invalido, 'sem motivo') as motivo, count(*) as n from voos.ofertas
                  where not valido and criado_em >= now() - interval '7 days' group by 1) x), '[]'::jsonb) as invalidas,
  coalesce((select jsonb_agg(jsonb_build_object('rota', rota, 'dias_de_historico', dias_de_historico,
              'primeira_coleta', to_char(primeira_coleta at time zone 'America/Sao_Paulo', 'YYYY-MM-DD'),
              'ultima_coleta', to_char(ultima_coleta at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')) order by rota)
            from voos.v_historico_rota), '[]'::jsonb) as cobertura,
  (select jsonb_build_object('horas_com_busca', horas_com_busca, 'horas_esperadas', horas_esperadas,
            'ultima_busca', to_char(ultima_busca at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')) from voos.v_horas_coletadas_24h) as horas,
  coalesce((select jsonb_agg(to_char(g at time zone 'America/Sao_Paulo', 'DD/MM HH24"h"') order by g)
            from generate_series(date_trunc('hour', now()) - interval '23 hours', date_trunc('hour', now()), interval '1 hour') g
            where not exists (select 1 from voos.buscas b where b.buscado_em >= g and b.buscado_em < g + interval '1 hour')), '[]'::jsonb) as horas_sem_coleta,
  ${ULTIMA};`;

SQL.token = `-- 02_ler_token (W3), como na 7.5. Só leitura. Nada desta saída vai para a página.
select segredo, valido_ate from voos.painel_tokens where servico = 'voos_italia_painel' and revogado_em is null;`;

// ------------------------------------------------------------------ nodes
function uuid(nome) {
  for (let sal = 0; ; sal++) {
    const h = sha256('Voos_Italia_Painel_GET/' + nome + (sal ? '#' + sal : ''));
    const id = [h.slice(0, 8), h.slice(8, 12), '4' + h.slice(13, 16), '8' + h.slice(17, 20), h.slice(20, 32)].join('-');
    if (!/[0-9]{10,}/.test(id.replace(/-/g, ''))) return id;
  }
}
const nos = [];
function no(nome, tipo, versao, x, y, parametros, extra) {
  nos.push(Object.assign({ id: uuid(nome), name: nome, type: tipo, typeVersion: versao, position: [x, y], parameters: parametros }, extra || {}));
}
const code = (nome, x, y) => no(nome, 'n8n-nodes-base.code', 2, x, y, { mode: 'runOnceForAllItems', jsCode: codigo(nome) });
const pg = (nome, x, y, query, opcoes, extra) => no(nome, 'n8n-nodes-base.postgres', 2.6, x, y, {
  resource: 'database', operation: 'executeQuery', query, options: opcoes || {},
}, Object.assign({ credentials: CRED.postgres }, extra || {}));
const condicao = (id, expr) => ({
  conditions: {
    options: { caseSensitive: true, leftValue: '', typeValidation: 'strict', version: 2 },
    conditions: [{ id: uuid('cond/' + id), leftValue: expr, rightValue: '', operator: { type: 'boolean', operation: 'true', singleValue: true } }],
    combinator: 'and',
  },
  options: {},
});
const se = (nome, x, y, expr) => no(nome, 'n8n-nodes-base.if', 2.2, x, y, condicao(nome, expr));
const responde = (nome, x, y, corpo, codigoHttp) => no(nome, 'n8n-nodes-base.respondToWebhook', 1.1, x, y, {
  respondWith: 'text', responseBody: corpo,
  options: { responseCode: codigoHttp, responseHeaders: { entries: [{ name: 'Content-Type', value: '={{ $json.content_type || "text/html; charset=utf-8" }}' }, { name: 'Cache-Control', value: 'no-store' }, { name: 'Referrer-Policy', value: 'no-referrer' }] } },
});

const DX = 240;
const L1 = 0, L2 = 420, L3 = 1060;

no('01_webhook_get', 'n8n-nodes-base.webhook', 2, 0, L1, { httpMethod: 'GET', path: CAMINHO, responseMode: 'responseNode', options: {} },
  { webhookId: uuid('webhook') });
code('00_config', DX, L1);
pg('02_ler_token', 2 * DX, L1, SQL.token, {}, { alwaysOutputData: true });
code('02b_compara_token', 3 * DX, L1);
se('02c_valida_token', 4 * DX, L1, '={{ $json.token_valido === true }}');
// 7.5 (v10): a negação é uma constante. O 02d não lê nada do item: corpo, código e cabeçalhos fixos.
no('02d_nega_acesso', 'n8n-nodes-base.respondToWebhook', 1.1, 5 * DX, L1 + 160, {
  respondWith: 'text', responseBody: 'Acesso negado',
  options: { responseCode: 401, responseHeaders: { entries: [{ name: 'Content-Type', value: 'text/plain; charset=utf-8' }, { name: 'Cache-Control', value: 'no-store' }] } },
});

const REGRAS = ['resumo', 'grafico', 'quando-comprar', 'fontes', 'saude'];
no('03_qual_aba', 'n8n-nodes-base.switch', 3.2, 0, L2 + 240, {
  mode: 'rules',
  rules: {
    values: REGRAS.map((a) => ({
      conditions: {
        options: { caseSensitive: true, leftValue: '', typeValidation: 'strict', version: 2 },
        conditions: [{ id: uuid('aba/' + a), leftValue: '={{ $json.aba }}', rightValue: a, operator: { type: 'string', operation: 'equals' } }],
        combinator: 'and',
      },
      renameOutput: true, outputKey: a,
    })),
  },
  options: { fallbackOutput: 0 },
});
const LEITURA = { resumo: '04a_ler_resumo', grafico: '04b_ler_grafico', 'quando-comprar': '04c_ler_quando_comprar', fontes: '04d_ler_fontes', saude: '04e_ler_saude' };
REGRAS.forEach((a, i) => {
  const opcoes = a === 'resumo' ? { queryReplacement: "={{ [ JSON.stringify($('02b_compara_token').first().json.janela) ] }}" } : {};
  pg(LEITURA[a], DX, L2 + i * 120, SQL[a], opcoes, { alwaysOutputData: true, onError: 'continueErrorOutput' });
});
se('04f_leitura_falhou', 2 * DX, L2 + 240, '={{ $json.ok !== true }}');
code('04g_nova_tentativa', 3 * DX, L2 + 480);
se('04h_desistir', 4 * DX, L2 + 480, '={{ $json.desistir === true }}');
no('04i_esperar_1s', 'n8n-nodes-base.wait', 1.1, 4 * DX, L2 + 680, { resume: 'timeInterval', amount: 1, unit: 'seconds' }, { webhookId: uuid('espera') });
code('05_montar_html', 5 * DX, L2 + 240);
responde('06_responde_webhook', 6 * DX, L2 + 240, '={{ $json.html }}', '={{ $json.status }}');

// ------------------------------------------------------------------ notas
const nota = (nome, x, y, w, h, cor, texto) => no(nome, 'n8n-nodes-base.stickyNote', 1, x, y, { color: cor, width: w, height: h, content: texto });
const LARG = 1100;
nota('Titulo', -80, L1 - 560, LARG, 400, 4, `## Voos_Italia_Painel_GET (W3) · Etapa 1, viagem Itália Out/2027
O painel da viagem, por GET em \`/webhook/${CAMINHO}?token=…&aba=…\`. Especificação: seções 7.1, 7.5 e 7.6.

- **5 abas:** resumo (padrão), grafico, quando-comprar, fontes e saude. Em todas, a idade do dado por rota.
- **Token:** fica só em \`voos.painel_tokens\`. Sem token, errado, vencido ou sem token cadastrado: a mesma resposta, "Acesso negado". O motivo fica só dentro da execução, e a execução não é guardada.
- A página nunca escreve o token: os links das abas trocam só o \`aba\` da URL. Gráficos em SVG escrito à mão, sem biblioteca.
- Falhou de verdade? O n8n chama o **Voos_Italia_Erro** (W4), que avisa quem opera.

Os Code nodes são cópias dos arquivos de \`workflows/src/\` (eurotrip): mudar aqui sem mudar lá quebra o teste do repositório.`);
nota('Etapa 1', -80, L1 - 140, LARG, 120, 7, `### 1 · Token
**01** recebe o GET. **00** guarda as regras. **02** lê o token vigente. **02b** compara e confere a validade, sem nunca devolver o token. **02c** segue ou **02d** nega.`);
nota('Etapa 2', -80, L2 - 160, LARG, 140, 7, `### 2 · Aba, leitura e página
**03** escolhe a aba. **04a a 04e**: uma consulta agregada por aba, só leitura. Se a leitura falhar, **04g** conta a tentativa, **04i** espera 1 s e tenta de novo; na segunda falha, **04h** desiste e a página diz que o banco não respondeu. **05** monta a página e **06** responde.`);

// ------------------------------------------------------------------ conexões
const lig = {};
function liga(de, para, saida) {
  const s = saida || 0;
  lig[de] = lig[de] || { main: [] };
  while (lig[de].main.length <= s) lig[de].main.push([]);
  lig[de].main[s].push({ node: para, type: 'main', index: 0 });
}
liga('01_webhook_get', '00_config');
liga('00_config', '02_ler_token');
liga('02_ler_token', '02b_compara_token');
liga('02b_compara_token', '02c_valida_token');
liga('02c_valida_token', '03_qual_aba', 0);
liga('02c_valida_token', '02d_nega_acesso', 1);
REGRAS.forEach((a, i) => {
  liga('03_qual_aba', LEITURA[a], i);
  liga(LEITURA[a], '04f_leitura_falhou', 0);
  liga(LEITURA[a], '04g_nova_tentativa', 1);
});
liga('04f_leitura_falhou', '04g_nova_tentativa', 0);
liga('04f_leitura_falhou', '05_montar_html', 1);
liga('04g_nova_tentativa', '04h_desistir');
liga('04h_desistir', '05_montar_html', 0);
liga('04h_desistir', '04i_esperar_1s', 1);
liga('04i_esperar_1s', '03_qual_aba');
liga('05_montar_html', '06_responde_webhook');

const DESCRICAO = 'Painel da Etapa 1 (viagem Itália Out/2027): 5 abas com o melhor por rota, gráficos, quando comprar, fontes e saúde. Só abre com o token vigente de voos.painel_tokens; a negação é sempre a mesma.';

const wf = {
  id: W3_ID,
  name: 'Voos_Italia_Painel_GET',
  description: DESCRICAO,
  active: false,
  tags: ['VIAGEM'],
  settings: {
    executionOrder: 'v1',
    timezone: 'America/Sao_Paulo',
    errorWorkflow: W4_ID,
    // A URL tem o token: nenhuma execução é guardada, nem a de erro (7.5: o token não aparece em log).
    saveDataSuccessExecution: 'none',
    saveDataErrorExecution: 'none',
    saveManualExecutions: false,
    saveExecutionProgress: false,
    availableInMCP: false,
  },
  nodes: nos,
  connections: lig,
};

// ------------------------------------------------------------------ manifesto
const manifesto = JSON.parse(fs.readFileSync(MANIFESTO, 'utf8'));
manifesto.w3_code_nodes = {
  workflow: 'Voos_Italia_Painel_GET',
  id: W3_ID,
  arquivo_json: 'Voos_Italia_Painel_GET.json',
  _nota: 'Como no W1 e no W2: cada Code node do W3 começa com o texto inteiro destes módulos, nesta ordem; depois vem o código do node.',
  nos: Object.keys(MODULOS).filter((n) => MODULOS[n].length).map((n) => ({ no: n, modulos: MODULOS[n].map((m) => ({ arquivo: m, sha256: sha256(ler(m)) })) })),
};
for (const m of new Set([].concat(...Object.values(MODULOS)))) manifesto.arquivos[m] = sha256(ler(m));

if (require.main === module) {
  fs.writeFileSync(SAIDA, JSON.stringify(wf, null, 2) + '\n');
  fs.writeFileSync(MANIFESTO, JSON.stringify(manifesto, null, 2) + '\n');
  console.log('gravado ' + path.relative(process.cwd(), SAIDA) + ' com ' + nos.length + ' nodes; manifesto atualizado.');
}
module.exports = { wf, MODULOS, codigo, SQL, CAMINHO };
