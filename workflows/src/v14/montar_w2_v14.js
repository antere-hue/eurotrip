// v14/montar_w2_v14.js — gera workflows/Voos_Italia_Resumo.json (W2) com as regras de 14/12/2026 (PLANO-V14.md, item 7).
// Uso: node workflows/src/v14/montar_w2_v14.js
//
// Parte do W2 da v13 (montar_w2.js, congelado em workflows/v13/Voos_Italia_Resumo.json) e muda só o que o item 7 pede:
//   01_agendamento_resumo  só às 07:00 (saem as 12:00 e as 19:00)
//   00_config              config.js + v14/config_extra.js
//   03_ler_ofertas_janela  melhor preço de cada rota nas âncoras (24 h, o mais fresco primeiro), confirmações das
//                          últimas 6 h, série diária das âncoras e variação em 24 h
//   04_ler_referencias     cota por fonte, fontes desatualizadas, horas com busca, token do painel e o do formulário
//                          de confirmação (W6, etapa 5); o SQL_EXTRAS exportado para o W3 fica sem este último
//   05_ranking_veredito    veredito v14 por rota e texto do resumo (AlertasV14.resumo07), com o link de cada passagem (LinkOferta)
//   06_vale_enviar         o resumo sai todo dia; aviso a quem opera se o coletor parou. Sem estado.
//   notas                  texto novo
// 02, 07 e 08, as credenciais, as conexões e os settings ficam como estão.
// Este arquivo não vai para o n8n. Nenhum telefone, chave ou token aqui.

const fs = require('fs');
const path = require('path');
const SRC = path.join(__dirname, '..');
const SAIDA = path.join(SRC, '..', 'Voos_Italia_Resumo.json');
const ler = (n) => fs.readFileSync(path.join(SRC, n), 'utf8');

const base = require(path.join(SRC, 'montar_w2.js'));
const wf = JSON.parse(JSON.stringify(base.wf));
const nos = wf.nodes;
const acha = (nome) => { const n = nos.find((x) => x.name === nome); if (!n) throw new Error('nó ausente: ' + nome); return n; };

const PROPRIO = {
  '00_config': `return [{ json: Object.assign({}, CONFIG_PADRAO, CONFIG_V14_EXTRA) }];`,

  '05_ranking_veredito': `const cfg = $('00_config').first().json;
const o = $('03_ler_ofertas_janela').first().json;
const r = $('04_ler_referencias').first().json;
// O veredito usa o fim da janela (07:00 de São Paulo) como "agora": preço com mais de 6 h vira só histórico (item 2).
const ctx = { agora: o.fim_utc, hoje: o.hoje };
const reais = (v) => 'R$ ' + Math.round(Number(v)).toLocaleString('pt-BR');
const ddmm = (d) => String(d).slice(0, 10).split('-').reverse().slice(0, 2).join('/');
const FASE = 'fase de observação até';
const ordem = Object.keys(cfg.rotas_retorno);
const rotas = ordem.filter((x) => (o.rotas || []).indexOf(x) >= 0).concat((o.rotas || []).filter((x) => ordem.indexOf(x) < 0));
const desat = {};
for (const f of r.falhas || []) desat[f.fonte] = f;
const separado = (x) => Number(x.bilhetes) === 2 || x.retorno_separado === true;
const economia = (x) => (separado(x) && Number(x.unico_min) > 0 ? 1 - Number(x.preco_total) / Number(x.unico_min) : null);

const linhas = [];
const detalhe = [];
for (const rota of rotas) {
  // Item 1: mediana, P25 e dias de histórico só das âncoras, sem o dia de hoje.
  const est = VereditoV14.estatisticas((o.serie || []).filter((s) => s.rota === rota), o.hoje);
  const v24 = (o.variacao || {})[rota] || {};
  const variacao_pct = Number(v24.melhor_24h) > 0 && Number(v24.melhor_24h_antes) > 0
    ? Math.round(1000 * (Number(v24.melhor_24h) / Number(v24.melhor_24h_antes) - 1)) / 10 : null;
  const avaliadas = [];
  // Item 2: só a simulação de compra (voos.confirmacoes) pode dar 🟢. Ela vem antes da vitrine.
  for (const c of (o.confirmacoes || []).filter((c) => c.rota === rota)) {
    const x = Object.assign({}, c, { perna: 'rt', valido: true, fonte: 'confirmacao', economia_vs_unico_pct: economia(c),
      confirmacao: { tipo: 'checkout', passageiros: c.passageiros, inclui_taxas: c.inclui_taxas, bagagem_23kg_pp: c.bagagem_23kg_pp } });
    avaliadas.push({ x, v: VereditoV14.avaliar(x, est, ctx, cfg), conf: true });
  }
  for (const c of (o.candidatas || []).filter((c) => c.rota === rota)) {
    const x = Object.assign({}, c, { economia_vs_unico_pct: economia(c), confirmacao: { tipo: c.confirmacao } });
    avaliadas.push({ x, v: VereditoV14.avaliar(x, est, ctx, cfg), conf: false });
  }
  const boas = avaliadas.filter((a) => !a.v.fora.length);
  const e = boas.find((a) => a.conf && !a.v.so_historico) || boas.find((a) => !a.v.so_historico) || boas[0] || null;
  if (!e) { linhas.push({ rota, preco_total: null }); detalhe.push({ rota, est, variacao_pct, escolhida: null }); continue; }
  const fonteDesat = desat[e.x.fonte] && desat[e.x.fonte].desatualizada === true;
  const quando = '📅 ' + ddmm(e.x.data_ida) + '→' + ddmm(e.x.data_volta) + ' (' + e.x.noites + ' noites)' + (e.conf ? ' · ✅ confirmado (' + e.x.onde + ')' : '');
  // Item 3: bilhete separado sempre leva o aviso, qualquer que seja a cor.
  const motivos = [quando].concat(separado(e.x) ? ['⚠️ bilhetes separados: sem proteção se perder a conexão'] : [],
    (e.v.motivos || []).filter((m) => m.indexOf(FASE) !== 0));
  linhas.push({ rota, preco_total: Number(e.x.preco_total), cor: e.v.cor, motivos, variacao_pct,
    idade_horas: e.v.idade_horas, status_preco: e.v.so_historico || fonteDesat ? 'desatualizado' : 'atual',
    voo: e.conf ? e.x.onde || null : LinkOferta.voo(e.x), links: LinkOferta.links(e.x) });
  detalhe.push({ rota, est, variacao_pct, escolhida: { preco_total: Number(e.x.preco_total), fonte: e.x.fonte, confirmada: e.conf,
    data_ida: e.x.data_ida, data_volta: e.x.data_volta, veredito: e.v } });
}

const extras = [];
if (VereditoV14.fase(o.hoje, cfg) === 'observacao') {
  extras.push('🔎 Fase de observação até ' + ddmm(cfg.fase_observacao_ate) + '/' + cfg.fase_observacao_ate.slice(0, 4) + ': no máximo 🟡, salvo preço confirmado de até ' + reais(cfg.observacao_excecao_total) + ' (' + reais(cfg.observacao_excecao_total / 2) + '/pp).');
}
extras.push('ℹ️ Preço de vitrine nunca vira 🟢: só a simulação de compra para 2, com taxas e mala de 23 kg.');
if (linhas.some((l) => l.links && l.links.length)) extras.push(LinkOferta.AVISO);
const NOME = { serpapi: 'Google Voos (SerpApi)', travelpayouts: 'Aviasales', bcb: 'Banco Central (PTAX)' };
for (const c of r.cota || []) {
  if (c.travado === true) extras.push('⛔ Cota ' + (NOME[c.provedor] || c.provedor) + ' no teto (' + c.usadas + ' de ' + c.teto_interno_mes + '): parada até o mês virar.');
  else if (c.aviso_80 === true) extras.push('⚠️ Cota ' + (NOME[c.provedor] || c.provedor) + ': ' + c.usadas + ' de ' + c.teto_interno_mes + ' no mês.');
}
for (const f of Object.values(desat)) {
  if (f.desatualizada === true) extras.push('⚠️ Fonte ' + f.fonte + ' falhou ' + f.falhas_seguidas + ' coletas seguidas: os preços dela estão desatualizados.');
}
if (r.painel_segredo) {
  extras.push('📊 Painel (link pessoal, só leitura, não repasse): https://raregoat-n8n.cloudfy.live/webhook/voos-italia?token=' + encodeURIComponent(r.painel_segredo));
  if (r.painel_vence_em_dias !== null && r.painel_vence_em_dias !== undefined && Number(r.painel_vence_em_dias) <= cfg.token_aviso_vencimento_dias) {
    extras.push('🔑 O link do painel vence em ' + r.painel_vence_em_dias + ' dia(s).');
  }
}
if (r.confirmacao_segredo) {
  extras.push('✍️ Confirmar preço depois de simular a compra (link pessoal de escrita, não repasse): https://raregoat-n8n.cloudfy.live/webhook/voos-italia-confirmar?token=' + encodeURIComponent(r.confirmacao_segredo));
  if (r.confirmacao_vence_em_dias !== null && r.confirmacao_vence_em_dias !== undefined && Number(r.confirmacao_vence_em_dias) <= cfg.token_aviso_vencimento_dias) {
    extras.push('🔑 O link de confirmação vence em ' + r.confirmacao_vence_em_dias + ' dia(s).');
  }
}
return [{ json: { data: o.hoje, texto: LinkOferta.noTexto(AlertasV14.resumo07(linhas, extras), linhas), linhas, detalhe, horas: r.horas || {} } }];`,

  '06_vale_enviar': `// Item 7: o resumo das 7h sai todo dia, mesmo sem preço novo (a linha diz "sem preço atual").
// Aviso a quem opera quando o coletor teve busca em menos da metade das últimas 24 horas. Sem estado.
const r = $input.first().json;
const mensagens = [{ ordem: 1, tipo: 'resumo', texto: r.texto }];
const h = r.horas || {};
if (Number(h.horas_com_busca || 0) < Number(h.horas_esperadas || 24) / 2) {
  mensagens.push({ ordem: 2, tipo: 'operacional', texto: '⚠️ *Coletor*: só ' + Number(h.horas_com_busca || 0) + ' de ' + (h.horas_esperadas || 24) +
    ' horas com busca nas últimas 24h' + (h.ultima_busca ? ' (última às ' + h.ultima_busca + ')' : ' (nenhuma busca)') + '. Conferir o W1.' });
}
return [{ json: { acao: 'resumo', mensagens } }];`,
};

const MODULOS = {
  '00_config': ['config.js', 'v14/config_extra.js'],
  '05_ranking_veredito': ['v14/veredito.js', 'v14/alertas.js', 'v14/link_oferta.js'],
  '06_vale_enviar': [],
};
function codigo(no) {
  const mods = MODULOS[no];
  const cabeca = mods.length ? '\n// ---- código do node ' + no + ' (W2 v14). Acima: ' + mods.join(', ') + ' inteiros, sem mudança. ----\n'
    : '// ---- código do node ' + no + ' (W2 v14). Sem módulo colado. ----\n';
  return mods.map(ler).join('') + cabeca + PROPRIO[no] + '\n';
}

// ------------------------------------------------------------------ SQL (só leitura, parâmetro único: a janela do 02)
const T_FIM = `((j->'fim'->>'data')::date + make_interval(hours => (j->'fim'->>'hora')::int)) at time zone 'America/Sao_Paulo'`;

const SQL_ROTAS = `-- 03_ler_ofertas_janela (W2 v14): o que o resumo das 7h precisa, contado até o fim da janela (07:00 de São Paulo).
-- candidatas: as 10 melhores de cada rota nas âncoras ativas nas últimas 24 h, as de até 6 h primeiro.
-- confirmacoes: simulações de compra das últimas 6 h. serie: mínimo diário das âncoras (v_hist_ancora_diario), sem hoje.
-- variacao: melhor preço nas âncoras, 24 h contra as 24 h anteriores. unico_min: o melhor bilhete único da mesma rota,
-- saída e noites nas últimas 24 h (para a economia do bilhete separado, item 3). Só leitura. Parâmetro único ($1, jsonb).
with p as (select $1::jsonb as j),
t as (select f, (f at time zone 'America/Sao_Paulo')::date as dia from (select ${T_FIM} as f from p) x),
anc as (select a.rota, a.data_ida, a.noites from voos.ancoras a where a.ativa),
base as (
  select o.*, t.f as t_f
  from voos.ofertas o
  join anc a on a.rota = o.rota and a.data_ida = o.data_ida and a.noites = o.noites
  cross join t
  where o.valido and o.perna = 'rt' and o.coletado_em >= t.f - interval '48 hours' and o.coletado_em < t.f
),
unicos as (
  select o.rota, o.data_ida, o.noites, min(o.preco_total) as unico_min
  from voos.ofertas o cross join t
  where o.valido and o.perna = 'rt' and o.bilhetes = 1 and coalesce(o.retorno_separado, false) = false
    and o.coletado_em >= t.f - interval '24 hours' and o.coletado_em < t.f
  group by 1, 2, 3
),
cand as (
  select b.*, u.unico_min,
         row_number() over (partition by b.rota order by (b.coletado_em >= b.t_f - interval '6 hours') desc, b.preco_total, b.coletado_em desc) as n
  from base b
  left join unicos u on u.rota = b.rota and u.data_ida = b.data_ida and u.noites = b.noites
  where b.coletado_em >= b.t_f - interval '24 hours'
)
select
  to_char(t.f at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as fim_utc,
  to_char(t.dia, 'YYYY-MM-DD') as hoje,
  coalesce((select jsonb_agg(distinct rota) from anc), '[]'::jsonb) as rotas,
  coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'rota', c.rota, 'perna', c.perna, 'valido', c.valido, 'bilhetes', c.bilhetes,
              'data_ida', c.data_ida, 'data_volta', c.data_volta, 'noites', c.noites, 'preco_total', c.preco_total, 'cias', c.cias,
              'escalas', c.escalas, 'duracao_min', c.duracao_min, 'espera_conexao_min', c.espera_conexao_min,
              'pernoite_conexao', c.pernoite_conexao, 'bagagem_despachada', c.bagagem_despachada, 'fonte', c.fonte_coleta,
              'aeroporto_ida_origem', c.aeroporto_ida_origem, 'aeroporto_ida_destino', c.aeroporto_ida_destino,
              'aeroporto_volta_origem', c.aeroporto_volta_origem, 'aeroporto_volta_destino', c.aeroporto_volta_destino,
              'confirmacao', c.confirmacao, 'retorno_separado', c.retorno_separado, 'conexao_separada_min', c.conexao_separada_min,
              'link', c.link, 'link_volta', c.link_volta, 'via', c.via, 'unico_min', c.unico_min, 'coletado_em', to_char(c.coletado_em at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'))
              order by c.rota, c.n)
            from cand c where c.n <= 10), '[]'::jsonb) as candidatas,
  coalesce((select jsonb_agg(jsonb_build_object('id', c.id, 'rota', c.rota, 'data_ida', c.data_ida, 'data_volta', c.data_volta,
              'noites', c.data_volta - c.data_ida, 'bilhetes', c.bilhetes, 'retorno_separado', c.retorno_separado,
              'conexao_separada_min', c.conexao_separada_min, 'passageiros', c.passageiros, 'inclui_taxas', c.inclui_taxas,
              'bagagem_23kg_pp', c.bagagem_23kg_pp, 'preco_total', c.preco_total, 'onde', c.onde,
              'aeroporto_ida_origem', c.aeroporto_ida_origem, 'aeroporto_ida_destino', c.aeroporto_ida_destino,
              'aeroporto_volta_origem', c.aeroporto_volta_origem, 'aeroporto_volta_destino', c.aeroporto_volta_destino,
              'unico_min', u.unico_min, 'coletado_em', to_char(c.coletado_em at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'))
              order by c.preco_total)
            from voos.confirmacoes c
            left join unicos u on u.rota = c.rota and u.data_ida = c.data_ida and u.noites = c.data_volta - c.data_ida
            where c.coletado_em >= t.f - interval '6 hours' and c.coletado_em < t.f), '[]'::jsonb) as confirmacoes,
  coalesce((select jsonb_agg(jsonb_build_object('rota', h.rota, 'dia', to_char(h.dia, 'YYYY-MM-DD'), 'preco_min', h.preco_min) order by h.rota, h.dia)
            from voos.v_hist_ancora_diario h where h.dia < t.dia), '[]'::jsonb) as serie,
  coalesce((select jsonb_object_agg(v.rota, jsonb_build_object('melhor_24h', v.a, 'melhor_24h_antes', v.b))
            from (select b.rota, min(b.preco_total) filter (where b.coletado_em >= t.f - interval '24 hours') as a,
                         min(b.preco_total) filter (where b.coletado_em < t.f - interval '24 hours') as b
                  from base b group by b.rota) v), '{}'::jsonb) as variacao
from t;`;

const SQL_EXTRAS = `-- 04_ler_referencias (W2 v14): cota do mês por fonte, coletas seguidas com falha, horas com busca nas 24 h
-- até o fim da janela e o token vigente do painel (com os dias até vencer). Só leitura. Parâmetro único ($1, jsonb).
with p as (select $1::jsonb as j),
t as (select ${T_FIM} as f from p)
select
  coalesce((select jsonb_agg(to_jsonb(c) order by c.provedor) from voos.v_cota_fontes_mes c), '[]'::jsonb) as cota,
  coalesce((select jsonb_agg(to_jsonb(x) order by x.fonte) from voos.v_fontes_falhas_seguidas x), '[]'::jsonb) as falhas,
  (select jsonb_build_object('horas_com_busca', count(distinct date_trunc('hour', b.buscado_em)), 'horas_esperadas', 24,
            'ultima_busca', to_char(max(b.buscado_em) at time zone 'America/Sao_Paulo', 'DD/MM HH24:MI'))
   from voos.buscas b where b.buscado_em >= t.f - interval '24 hours' and b.buscado_em < t.f and b.fonte <> 'bcb_ptax') as horas,
  (select v.segredo from voos.painel_tokens v where v.servico = 'voos_italia_painel' and v.revogado_em is null
     and (v.valido_ate is null or v.valido_ate > t.f) order by v.valido_ate desc nulls last limit 1) as painel_segredo,
  (select floor(extract(epoch from (v.valido_ate - t.f)) / 86400)::int from voos.painel_tokens v
    where v.servico = 'voos_italia_painel' and v.revogado_em is null and v.valido_ate > t.f
    order by v.valido_ate desc limit 1) as painel_vence_em_dias
from t;`;

// ------------------------------------------------------------------ nós
acha('01_agendamento_resumo').parameters.rule.interval[0].expression = '0 7 * * *';
for (const n of Object.keys(PROPRIO)) acha(n).parameters.jsCode = codigo(n);
acha('03_ler_ofertas_janela').parameters.query = SQL_ROTAS;
// Etapa 5 (D1, 14/12/2026): o 04 do W2 também lê o token de escrita do formulário de confirmação (W6). O SQL_EXTRAS
// exportado continua sem ele, porque o 04a do painel (W3) é montado a partir dele e não deve ver nenhum token.
const SQL_EXTRAS_W2 = SQL_EXTRAS.replace(/\n-- até o fim da janela e o token vigente do painel \(com os dias até vencer\)\./,
  '\n-- até o fim da janela, o token vigente do painel e o do formulário de confirmação (com os dias até vencer).')
  .replace(/ as painel_vence_em_dias\nfrom t;$/, ` as painel_vence_em_dias,
  (select v.segredo from voos.painel_tokens v where v.servico = 'voos_italia_confirmacao' and v.revogado_em is null
     and (v.valido_ate is null or v.valido_ate > t.f) order by v.valido_ate desc nulls last limit 1) as confirmacao_segredo,
  (select floor(extract(epoch from (v.valido_ate - t.f)) / 86400)::int from voos.painel_tokens v
    where v.servico = 'voos_italia_confirmacao' and v.revogado_em is null and v.valido_ate > t.f
    order by v.valido_ate desc limit 1) as confirmacao_vence_em_dias
from t;`);
if (SQL_EXTRAS_W2 === SQL_EXTRAS || SQL_EXTRAS_W2.indexOf('confirmacao_segredo') < 0) throw new Error('SQL_EXTRAS_W2 não montou');
acha('04_ler_referencias').parameters.query = SQL_EXTRAS_W2;

const nota = (nome, texto) => { acha(nome).parameters.content = texto; };
nota('Titulo', `## Voos_Italia_Resumo (W2) · v14, viagem Itália Out/2027
**Um resumo por dia, às 7h** (hora de São Paulo). Saíram os das 12h e 19h. Regras: \`projeto-italia/PLANO-V14.md\`, item 7.

- Para cada rota: o melhor preço nas **datas âncora** das últimas 24 h (o de até 6 h primeiro), o veredito 🟢🟡🔴 e a variação em 24 h.
- O veredito usa mediana e P25 das âncoras (sem o dia de hoje), teto de R$ 10.000 e a fase do calendário. Vitrine nunca dá 🟢: só uma simulação de compra registrada em \`voos.confirmacoes\`.
- Embaixo de cada rota: companhia, escala e duração, e o **link que abre a busca** no Google Voos (o salvo na oferta ou, no preço de calendário, um montado com a mesma rota e as mesmas datas).
- Preço com mais de 6 h aparece como desatualizado (só histórico).
- Rodapé: fase, cotas perto do teto, fontes falhando e o link do painel.
- Falhou de verdade? O n8n chama o **Voos_Italia_Erro** (W4).

Nenhum telefone, chave ou token neste workflow: quem recebe está em \`voos.destinatarios\`, e a chave da Evolution fica na credencial.
Os Code nodes são cópias dos arquivos de \`workflows/src/\` e \`workflows/src/v14/\` (eurotrip).`);
nota('Etapa 1', `### 1 · Hora e janela
**01** dispara às 7h. **00** guarda os números de regra (\`config.js\` + \`v14/config_extra.js\`). **02** marca o fim da janela (7h de hoje), que serve de "agora" para o banco e para o veredito.`);
nota('Etapa 2', `### 2 · Banco e veredito
**03** lê, nas âncoras, as melhores ofertas de cada rota nas últimas 24 h, as confirmações das últimas 6 h, o mínimo diário de cada dia (para mediana e P25) e o melhor preço de 24 h contra as 24 h anteriores. **04** lê a cota de cada fonte, as fontes com coletas seguidas falhando, as horas com busca e o token do painel. **05** dá o veredito v14 de cada rota e monta o texto.

**Se falhar:** banco fora ou erro no código para o workflow, e o W4 avisa.`);
nota('Etapa 3', `### 3 · Envio
**06** manda o resumo todo dia e, se o coletor teve busca em menos da metade das últimas 24 horas, um aviso a quem opera. **07** junta cada mensagem com quem a recebe. **08** manda pela Evolution, uma por vez.`);
wf.description = 'Resumo diário da viagem Itália Out/2027 (regras v14): às 7h, melhor preço de cada rota nas datas âncora, veredito 🟢🟡🔴 por mediana e P25 e variação em 24h, pelo WhatsApp.';
wf.active = true;

// ------------------------------------------------------------------ conferências
const texto = JSON.stringify(wf);
if (/[0-9]{11,}/.test(texto.replace(/"id":"[^"]+"/g, ''))) throw new Error('sequência de 11+ dígitos no JSON: parece telefone');
for (const n of nos.filter((x) => x.type === 'n8n-nodes-base.postgres')) {
  if (/\$['&`]/.test(n.parameters.query)) throw new Error(n.name + ': cifrão antes de aspa ou & (o n8n faz replace do JavaScript)');
}

if (require.main === module) {
  fs.writeFileSync(SAIDA, JSON.stringify(wf, null, 2) + '\n');
  console.log('gravado ' + path.relative(process.cwd(), SAIDA) + ' com ' + nos.length + ' nodes');
}
module.exports = { wf, MODULOS, codigo, PROPRIO, SQL_ROTAS, SQL_EXTRAS, SQL_EXTRAS_W2 };
