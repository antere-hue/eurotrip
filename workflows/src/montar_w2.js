// montar_w2.js — gera workflows/Voos_Italia_Resumo.json (W2) a partir dos módulos de workflows/src/.
// Uso: node workflows/src/montar_w2.js        (escreve o JSON e atualiza o manifesto de sha256)
//
// Mesmo método do montar_w1.js: cada Code node é o texto INTEIRO de um ou mais módulos, sem mudança, numa ordem fixa,
// seguido do código próprio do node. O runner (test.js) reconstrói esse começo a partir dos arquivos e compara.
// Este arquivo não vai para o n8n. Nenhum telefone, chave ou token aqui: telefones vêm de voos.destinatarios.

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const SRC = __dirname;
const SAIDA = path.join(SRC, '..', 'Voos_Italia_Resumo.json');
const MANIFESTO = path.join(SRC, 'manifesto_sha256.json');
const sha256 = (t) => crypto.createHash('sha256').update(t).digest('hex');
const ler = (n) => fs.readFileSync(path.join(SRC, n), 'utf8');

// 8.2
const CRED = {
  evolution: { httpHeaderAuth: { id: 'HUdYU4DsaLiopzhL', name: 'Header Auth - Evolution Camburí' } },
  postgres: { postgres: { id: 'ESsOJiJVbTZ5O5Ux', name: 'postgres_cloudfy' } },
};
const W2_ID = 'tXocpPjqOa9GKJlP';
const W4_ID = 'FMJxBOdhzPi7e74h';

// ------------------------------------------------------------------ código próprio dos Code nodes
const PROPRIO = {
  '00_config': `return [{ json: CONFIG_PADRAO }];`,

  '02_definir_janela': `// A hora de São Paulo (8.6: o workflow roda no fuso America/Sao_Paulo). Resumo.janela devolve dia e hora do começo
// e do fim da janela e da janela anterior; o SQL do 03 e do 04 converte em instante, sem supor fuso.
const agora = $now.setZone('America/Sao_Paulo');
return [{ json: Resumo.janela(agora.toFormat('yyyy-MM-dd'), agora.hour) }];`,

  '05_ranking_veredito': `const cfg = $('00_config').first().json;
const j = $('02_definir_janela').first().json;
const o = $('03_ler_ofertas_janela').first().json;
const r = $('04_ler_referencias').first().json;
// 7.2 (passo 9): a linha 📊 leva o token do painel. O 04 lê o token vigente e dentro da validade; sem ele, a linha não sai.
const link_painel = r.painel_segredo ? 'https://raregoat-n8n.cloudfy.live/webhook/voos-italia?token=' + encodeURIComponent(r.painel_segredo) : null;
const res = RankingResumo.montar({
  janela: j, fim_utc: o.fim_utc, ofertas: o.ofertas || [], ofertas_anteriores: o.ofertas_anteriores || [],
  ofertas_48h: o.ofertas_48h || [], buscas: o.buscas || {}, total_ofertas: o.total_ofertas, referencias: r.referencias || [], historico: r.historico || {},
  tipico: r.tipico || {}, horas: r.horas || {}, cota_usadas: r.cota_usadas, link_painel,
}, cfg);
return [{ json: res }];`,

  '06_vale_enviar': `// 7.4: o único estado do W2 é o dia do último aviso de janela vazia (1 por dia). O resto sai do banco.
const r = $input.first().json;
const estado = $getWorkflowStaticData('global');
const m = Resumo.mensagens(r, estado.aviso_vazio_dia === r.data);
if (m.marcar_aviso_vazio) estado.aviso_vazio_dia = r.data;
// Nada a mandar (sem busca ok na janela, ou vazio já avisado hoje): o workflow para aqui, sem erro.
if (!m.mensagens.length) return [];
return [{ json: { acao: m.acao, mensagens: m.mensagens } }];`,
};

const MODULOS = {
  '00_config': ['config.js'],
  '02_definir_janela': ['resumo.js'],
  '05_ranking_veredito': ['veredito.js', 'dois_bilhetes.js', 'mensagem.js', 'resumo.js', 'ranking_resumo.js'],
  '06_vale_enviar': ['resumo.js'],
};

function codigo(no) {
  const mods = MODULOS[no];
  return mods.map(ler).join('') + '\n// ---- código do node ' + no + ' (W2). Acima: ' + mods.join(', ') + ' inteiros, sem mudança. ----\n' + PROPRIO[no] + '\n';
}

// ------------------------------------------------------------------ SQL (só leitura, só com parâmetro)
// A janela entra como dia e hora de São Paulo; "at time zone 'America/Sao_Paulo'" converte em instante.
const T_JANELA = (campo) => `((j->'${campo}'->>'data')::date + make_interval(hours => (j->'${campo}'->>'hora')::int)) at time zone 'America/Sao_Paulo'`;

const SQL_OFERTAS = `-- 03_ler_ofertas_janela (W2): as ofertas de ida e volta da janela e da janela anterior, e as buscas da janela.
-- Só leitura. Parâmetro único ($1, jsonb): a janela do 02_definir_janela, em dia e hora de São Paulo.
with p as (select $1::jsonb as j),
t as (
  select ${T_JANELA('inicio')} as inicio,
         ${T_JANELA('fim')} as fim,
         ${T_JANELA('anterior_inicio')} as anterior
  from p
),
o as (
  select o.*, b.fonte from voos.ofertas o left join voos.buscas b on b.id = o.busca_id, t
  where o.perna = 'rt' and o.criado_em >= t.anterior and o.criado_em < t.fim
)
select
  to_char(t.fim at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as fim_utc,
  coalesce((select jsonb_agg(jsonb_build_object('id', o.id, 'rota', o.rota, 'perna', o.perna, 'bilhetes', o.bilhetes, 'data_ida', o.data_ida,
              'data_volta', o.data_volta, 'noites', o.noites, 'preco_total', o.preco_total, 'preco_pp', o.preco_pp, 'cias', o.cias,
              'escalas', o.escalas, 'via', o.via, 'duracao_min', o.duracao_min, 'espera_conexao_min', o.espera_conexao_min,
              'pernoite_conexao', o.pernoite_conexao, 'bagagem_despachada', o.bagagem_despachada, 'link', o.link, 'link_volta', o.link_volta,
              'confirmada', o.confirmada, 'valido', o.valido, 'motivo_invalido', o.motivo_invalido, 'nivel_google', o.nivel_google,
              'tipico_min', o.tipico_min, 'tipico_max', o.tipico_max, 'fonte', o.fonte,
              'criado_em', to_char(o.criado_em at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')) order by o.preco_total)
            from o where o.criado_em >= t.inicio), '[]'::jsonb) as ofertas,
  coalesce((select jsonb_agg(jsonb_build_object('rota', o.rota, 'perna', o.perna, 'bilhetes', o.bilhetes, 'data_ida', o.data_ida,
              'data_volta', o.data_volta, 'noites', o.noites, 'preco_total', o.preco_total, 'confirmada', o.confirmada, 'valido', o.valido,
              'cias', o.cias, 'escalas', o.escalas, 'duracao_min', o.duracao_min, 'espera_conexao_min', o.espera_conexao_min,
              'pernoite_conexao', o.pernoite_conexao, 'bagagem_despachada', o.bagagem_despachada, 'nivel_google', o.nivel_google)
              order by o.preco_total)
            from o where o.criado_em < t.inicio and o.valido), '[]'::jsonb) as ofertas_anteriores,
  -- Passo 8: "Melhor por rota" usa o último valor conhecido. As 20 válidas mais baratas de cada rota nas 48h até o fim
  -- da janela; o 05 aplica a qualidade (4.3) e fica com a melhor, com a idade.
  coalesce((select jsonb_agg(jsonb_build_object('id', x.id, 'rota', x.rota, 'perna', x.perna, 'bilhetes', x.bilhetes, 'data_ida', x.data_ida,
              'data_volta', x.data_volta, 'noites', x.noites, 'preco_total', x.preco_total, 'preco_pp', x.preco_pp, 'cias', x.cias,
              'escalas', x.escalas, 'via', x.via, 'duracao_min', x.duracao_min, 'espera_conexao_min', x.espera_conexao_min,
              'pernoite_conexao', x.pernoite_conexao, 'bagagem_despachada', x.bagagem_despachada, 'confirmada', x.confirmada,
              'valido', x.valido, 'nivel_google', x.nivel_google,
              'criado_em', to_char(x.criado_em at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')) order by x.rota, x.preco_total)
            from (select r.*, row_number() over (partition by r.rota order by r.preco_total, r.criado_em desc) as n
                  from voos.ofertas r
                  where r.valido and r.perna = 'rt' and r.criado_em >= t.fim - interval '48 hours' and r.criado_em < t.fim) x
            where x.n <= 20), '[]'::jsonb) as ofertas_48h,
  (select count(*) from voos.ofertas x where x.valido and x.criado_em >= t.inicio and x.criado_em < t.fim)::int as total_ofertas,
  (select jsonb_build_object('ok', count(*) filter (where b.status = 'ok'), 'sem_tarifa', count(*) filter (where b.status = 'sem_tarifa'),
                             'erro', count(*) filter (where b.status not in ('ok', 'sem_tarifa')))
   from voos.buscas b where b.buscado_em >= t.inicio and b.buscado_em < t.fim) as buscas
from t;`;

const SQL_REFERENCIAS = `-- 04_ler_referencias (W2): referências, histórico, faixa típica, cota e coletor, contados até o fim da janela.
-- A mesma conta das views v_referencias, v_historico_rota, v_tipico_rota, v_cota_mes e v_horas_coletadas_24h, com o
-- fim da janela no lugar de now(): no ar dá o mesmo resultado, e o teste local reproduz um dia passado.
-- Só leitura. Parâmetro único ($1, jsonb): a janela do 02_definir_janela.
with p as (select $1::jsonb as j),
t as (
  select f, (f at time zone 'America/Sao_Paulo')::date as dia
  from (select ${T_JANELA('fim')} as f from p) x
),
diario as (
  select o.rota, o.noites, o.bilhetes, (o.criado_em at time zone 'America/Sao_Paulo')::date as dia, min(o.preco_total) as preco_min
  from voos.ofertas o, t
  where o.valido and o.perna = 'rt' and o.criado_em < t.f
  group by 1, 2, 3, 4
)
select
  coalesce((select jsonb_agg(jsonb_build_object('rota', r.rota, 'noites', r.noites, 'bilhetes', r.bilhetes,
              'min_hist_anterior', r.min_hist_anterior, 'media_7d', r.media_7d))
            from (select d.rota, d.noites, d.bilhetes,
                         min(d.preco_min) filter (where d.dia < t.dia) as min_hist_anterior,
                         round(avg(d.preco_min) filter (where d.dia >= t.dia - 7 and d.dia < t.dia), 2) as media_7d
                  from diario d, t group by 1, 2, 3) r), '[]'::jsonb) as referencias,
  coalesce((select jsonb_object_agg(rota, n) from (select rota, count(distinct dia) as n from diario group by 1) h), '{}'::jsonb) as historico,
  coalesce((select jsonb_object_agg(rota, jsonb_build_object('tipico_min', tipico_min, 'tipico_max', tipico_max))
            from (select distinct on (o.rota) o.rota, o.tipico_min, o.tipico_max from voos.ofertas o, t
                  where o.valido and o.perna = 'rt' and o.tipico_min is not null and o.criado_em < t.f
                  order by o.rota, o.criado_em desc) x), '{}'::jsonb) as tipico,
  (select coalesce(sum(b.cota_consumida) filter (where b.fonte like 'serpapi%'), 0) from voos.buscas b
   where b.buscado_em >= date_trunc('month', t.f at time zone 'America/Sao_Paulo') at time zone 'America/Sao_Paulo'
     and b.buscado_em < t.f)::int as cota_usadas,
  (select jsonb_build_object('horas_com_busca', count(distinct date_trunc('hour', b.buscado_em)), 'horas_esperadas', 24,
            'ultima_busca', to_char(max(b.buscado_em) at time zone 'America/Sao_Paulo', 'DD/MM HH24:MI'))
   from voos.buscas b where b.buscado_em >= t.f - interval '24 hours' and b.buscado_em < t.f) as horas,
  -- Passo 9: o token vigente do painel, para a linha 📊 (7.2). Vencido ou revogado não sai.
  (select v.segredo from voos.painel_tokens v where v.servico = 'voos_italia_painel' and v.revogado_em is null
     and (v.valido_ate is null or v.valido_ate > t.f) limit 1) as painel_segredo
from t;`;

const SQL_DESTINATARIOS = `-- 07_ler_destinatarios (W2): cada mensagem do 06 vezes quem a recebe. Os números ficam no banco, nunca neste texto.
-- 'resumo' vai a quem tem recebe_resumo; 'operacional' (janela vazia, coletor parado) a quem tem recebe_operacional.
-- As mensagens entram como parâmetro único ($1, jsonb).
select d.nome, d.numero, m.tipo, m.texto
from jsonb_to_recordset($1::jsonb) as m(ordem int, tipo text, texto text)
join voos.destinatarios d
  on d.ativo and ((m.tipo = 'resumo' and d.recebe_resumo) or (m.tipo = 'operacional' and d.recebe_operacional))
order by m.ordem, d.nome;`;

// ------------------------------------------------------------------ nodes
function uuid(nome) {
  for (let sal = 0; ; sal++) {
    const h = sha256('Voos_Italia_Resumo/' + nome + (sal ? '#' + sal : ''));
    const id = [h.slice(0, 8), h.slice(8, 12), '4' + h.slice(13, 16), '8' + h.slice(17, 20), h.slice(20, 32)].join('-');
    if (!/[0-9]{10,}/.test(id.replace(/-/g, ''))) return id;
  }
}
const nos = [];
function no(nome, tipo, versao, x, y, parametros, extra) {
  nos.push(Object.assign({ id: uuid(nome), name: nome, type: tipo, typeVersion: versao, position: [x, y], parameters: parametros }, extra || {}));
}
const code = (nome, x, y) => no(nome, 'n8n-nodes-base.code', 2, x, y, { mode: 'runOnceForAllItems', jsCode: codigo(nome) });
const pg = (nome, x, y, query, parametro, extra) => no(nome, 'n8n-nodes-base.postgres', 2.6, x, y, {
  resource: 'database', operation: 'executeQuery', query, options: { queryReplacement: parametro },
}, Object.assign({ credentials: CRED.postgres }, extra || {}));

const DX = 240;
const L1 = 0, L2 = 520, L3 = 1040;
const JANELA = "={{ [ JSON.stringify($('02_definir_janela').first().json) ] }}";

no('01_agendamento_resumo', 'n8n-nodes-base.scheduleTrigger', 1.2, 0, L1, { rule: { interval: [{ field: 'cronExpression', expression: '0 7,12,19 * * *' }] } });
code('00_config', DX, L1);
code('02_definir_janela', 2 * DX, L1);

pg('03_ler_ofertas_janela', 0, L2, SQL_OFERTAS, JANELA);
pg('04_ler_referencias', DX, L2, SQL_REFERENCIAS, JANELA, { executeOnce: true });
code('05_ranking_veredito', 2 * DX, L2);

code('06_vale_enviar', 0, L3);
pg('07_ler_destinatarios', DX, L3, SQL_DESTINATARIOS, '={{ [ JSON.stringify($json.mensagens) ] }}', { executeOnce: true });
no('08_enviar_whatsapp', 'n8n-nodes-base.httpRequest', 4.4, 2 * DX, L3, {
  method: 'POST',
  url: 'https://dominantgrouper-evolution.cloudfy.live/message/sendText/rodrigo-camburi',
  authentication: 'genericCredentialType', genericAuthType: 'httpHeaderAuth',
  sendBody: true, specifyBody: 'json',
  jsonBody: '={{ { "number": $json.numero, "text": $json.texto } }}',
  options: { batching: { batch: { batchSize: 1, batchInterval: 2000 } } },
}, { credentials: CRED.evolution, retryOnFail: true, maxTries: 2, waitBetweenTries: 2000 });

// ------------------------------------------------------------------ notas (8.6: título no canto superior esquerdo, etapas numeradas)
const nota = (nome, x, y, w, h, cor, texto) => no(nome, 'n8n-nodes-base.stickyNote', 1, x, y, { color: cor, width: w, height: h, content: texto });
const LARG = 900;
nota('Titulo', -80, L1 - 780, LARG, 440, 4, `## Voos_Italia_Resumo (W2) · Etapa 1, viagem Itália Out/2027
Os 3 resumos do dia no WhatsApp, às **7h, 12h e 19h** (hora de São Paulo). Especificação: seções 7.2, 7.4 e 8.4.

- Cada resumo cobre uma janela: **7h** = madrugada (19h→7h), **12h** = manhã (7h→12h), **19h** = tarde (12h→19h).
- Lê as ofertas que o **W1 (Voos_Italia_Coleta)** gravou na janela, dá o veredito 🟢🟡🔴, destaca o forte candidato e monta o Top 5 e o "Melhor por rota", com a opção de roteiro de cada rota: GRU⇄FCO serve às opções 1 e 2; as voltas por NAP, BRI e BDS, só à opção 1.
- Silêncio quando não houve busca na janela; linha curta quando nada mudou; às 7h confere se o coletor parou.
- Falhou de verdade? O n8n chama o **Voos_Italia_Erro** (W4), que avisa quem opera.

**Nasce inativo; o passo 8 ativa.** Nenhum telefone, chave ou token neste workflow: quem recebe está em \`voos.destinatarios\` (marcas \`recebe_resumo\` e \`recebe_operacional\`), e a chave da Evolution fica na credencial.
Os Code nodes são cópias dos arquivos de \`workflows/src/\` (eurotrip): mudar aqui sem mudar lá quebra o teste do repositório.`);
nota('Etapa 1', -80, L1 - 300, LARG, 270, 7, `### 1 · Hora e janela
**01** dispara às 7h, 12h e 19h. **00** guarda os números de regra (é o \`config.js\`, o mesmo do W1). **02** decide a janela deste resumo: começo, fim e a janela anterior, que serve para o "nada mudou".`);
nota('Etapa 2', -80, L2 - 300, LARG, 270, 7, `### 2 · Banco e ranking
**03** lê as ofertas de ida e volta da janela e da anterior, e quantas buscas deram certo. **04** lê as referências (mínimo anterior e média de 7 dias, sem o dia de hoje), os dias de histórico, a faixa típica do Google, a cota da SerpApi e as horas com busca nas últimas 24h. **05** dá o veredito (o mesmo \`veredito.js\` do alerta do W1) e monta a mensagem.

**Se falhar:** banco fora ou erro no código para o workflow, e o W4 avisa.`);
nota('Etapa 3', -80, L3 - 300, LARG, 270, 7, `### 3 · Vale enviar? E envio
**06** aplica a regra de silêncio (7.4): sem busca ok na janela, nada; nenhuma oferta, 1 aviso por dia a quem opera; nada mudou, uma linha curta; senão, o resumo completo. Às 7h, coletor com menos da metade das horas: aviso a quem opera. **07** junta cada mensagem com quem a recebe. **08** manda pela Evolution, uma por vez.`);

// ------------------------------------------------------------------ conexões
const lig = {};
function liga(de, para) {
  lig[de] = lig[de] || { main: [[]] };
  lig[de].main[0].push({ node: para, type: 'main', index: 0 });
}
liga('01_agendamento_resumo', '00_config');
liga('00_config', '02_definir_janela');
liga('02_definir_janela', '03_ler_ofertas_janela');
liga('03_ler_ofertas_janela', '04_ler_referencias');
liga('04_ler_referencias', '05_ranking_veredito');
liga('05_ranking_veredito', '06_vale_enviar');
liga('06_vale_enviar', '07_ler_destinatarios');
liga('07_ler_destinatarios', '08_enviar_whatsapp');

const DESCRICAO = 'Resumos da Etapa 1 (viagem Itália Out/2027): às 7h, 12h e 19h, lê as ofertas que o W1 gravou na janela, dá o veredito e manda Top 5 e melhor por rota no WhatsApp. Silêncio e "nada mudou" vêm do banco. Nasce inativo; o passo 8 ativa.';

const wf = {
  id: W2_ID,
  name: 'Voos_Italia_Resumo',
  description: DESCRICAO,
  active: false,
  tags: ['VIAGEM'],
  settings: {
    executionOrder: 'v1',
    timezone: 'America/Sao_Paulo',
    errorWorkflow: W4_ID,
    saveDataSuccessExecution: 'none',
    saveDataErrorExecution: 'all',
    availableInMCP: false,
  },
  nodes: nos,
  connections: lig,
};

// ------------------------------------------------------------------ manifesto
const manifesto = JSON.parse(fs.readFileSync(MANIFESTO, 'utf8'));
manifesto.w2_code_nodes = {
  workflow: 'Voos_Italia_Resumo',
  id: W2_ID,
  arquivo_json: 'Voos_Italia_Resumo.json',
  _nota: 'Como no W1: cada Code node do W2 começa com o texto inteiro destes módulos, nesta ordem; depois vem o código do node.',
  nos: Object.keys(MODULOS).map((n) => ({ no: n, modulos: MODULOS[n].map((m) => ({ arquivo: m, sha256: sha256(ler(m)) })) })),
};
for (const m of new Set([].concat(...Object.values(MODULOS)))) manifesto.arquivos[m] = sha256(ler(m));
for (const c of manifesto.copias_nos_nodes) {
  if (c.workflow === 'Voos_Italia_Resumo' && c.no === '05_ranking_veredito') c.situacao = 'no JSON desde o passo 7';
}
manifesto._nota = 'Manifesto do teste 22 (seções 8.5 e 10.1 da especificação v13). arquivos: o sha256 de cada módulo que vai colado em Code node. copias_nos_nodes: os nodes que começam com o veredito.js (W1 e W2). w1_code_nodes e w2_code_nodes: os módulos de cada Code node, na ordem.';

if (require.main === module) {
  fs.writeFileSync(SAIDA, JSON.stringify(wf, null, 2) + '\n');
  fs.writeFileSync(MANIFESTO, JSON.stringify(manifesto, null, 2) + '\n');
  console.log('gravado ' + path.relative(process.cwd(), SAIDA) + ' com ' + nos.length + ' nodes; manifesto atualizado.');
}
module.exports = { wf, MODULOS, codigo, SQL_OFERTAS, SQL_REFERENCIAS, SQL_DESTINATARIOS };
