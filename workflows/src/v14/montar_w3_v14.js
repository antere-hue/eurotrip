// v14/montar_w3_v14.js — gera workflows/Voos_Italia_Painel_GET.json (W3, o painel) com as regras de 14/12/2026.
// Uso: node workflows/src/v14/montar_w3_v14.js
//
// Parte do W3 da v13 (montar_w3.js, congelado em workflows/v13/Voos_Italia_Painel_GET.json) e muda:
//   00_config            config.js + v14/config_extra.js + v14/config_dias.js
//   02_ler_token         lê também o período salvo (voos.config_range)
//   02b_compara_token    8 abas, aviso de vencimento do token, registro do acesso (sem token, sem IP) e o período do
//                        endereço, conferido contra o limite técnico (seção 13.2)
//   02e_registrar_acesso NOVO: grava ok/negado em voos.painel_acessos (o único insert do painel; falha não derruba)
//   02c_valida_token     lê o resultado do 02b pelo nome (o 02e fica no meio)
//   03_qual_aba          lê a aba do 02b pelo nome; saídas "mapa" e "roteiro"
//   04a_ler_resumo       as consultas do resumo v14 (W2) + estatística da duração principal, custos, PTAX do euro
//   04b, 04c, 04d        gráfico, quando comprar e fontes com o período por parâmetro
//   04e_ler_saude        + saúde das fontes (7 dias), falhas seguidas, cota por provedor, última coleta por duração, acessos
//   04j_ler_mapa         NOVO: a melhor oferta de cada saída × duração do período
//   04k_ler_roteiro      NOVO: a melhor oferta de cada rota e saída na duração principal
//   04l_ler_norte        NOVO (seção 16): o menor preço de cada rota, saída e duração, para o rascunho do roteiro norte
//   05_montar_html       PainelPaginaV14 (moldura da v13, abas novas, barra do período)
//   notas                texto novo
// Credenciais, webhook, settings, 02d, 04f..04i e 06 ficam como estão.

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const SRC = path.join(__dirname, '..');
const SAIDA = path.join(SRC, '..', 'Voos_Italia_Painel_GET.json');
const ler = (n) => fs.readFileSync(path.join(SRC, n), 'utf8');
const sha256 = (t) => crypto.createHash('sha256').update(t).digest('hex');

const base = require(path.join(SRC, 'montar_w3.js'));
const W2V14 = require('./montar_w2_v14.js');
const wf = JSON.parse(JSON.stringify(base.wf));
const nos = wf.nodes;
const acha = (nome) => { const n = nos.find((x) => x.name === nome); if (!n) throw new Error('nó ausente: ' + nome); return n; };
const CRED_PG = acha('02_ler_token').credentials;

function uuid(nome) {
  for (let sal = 0; ; sal++) {
    const h = sha256('Voos_Italia_Painel_GET/' + nome + (sal ? '#' + sal : ''));
    const id = [h.slice(0, 8), h.slice(8, 12), '4' + h.slice(13, 16), '8' + h.slice(17, 20), h.slice(20, 32)].join('-');
    if (!/[0-9]{10,}/.test(id.replace(/-/g, ''))) return id;
  }
}

const PROPRIO = {
  '00_config': `return [{ json: Object.assign({}, CONFIG_PADRAO, CONFIG_V14_EXTRA, CONFIG_DIAS) }];`,

  '02b_compara_token': `// 7.5 e item 9: compara o ?token= com o vigente e confere a validade. Nenhuma saída leva o token (só a máscara).
const cfg = $('00_config').first().json;
const ent = $('01_webhook_get').first().json;
const q = ent.query || {};
const linhas = $input.all().map((i) => i.json).filter((l) => l && l.segredo);
const vigente = linhas[0] || null;
const r = PainelToken.validar(q.token, vigente, new Date());
const pedida = String(q.aba || '').trim().toLowerCase();
const aba = PainelAcesso.ABAS.indexOf(pedida) >= 0 ? pedida : 'resumo';
const dias = vigente && vigente.valido_ate ? Math.floor((new Date(vigente.valido_ate).getTime() - Date.now()) / 86400000) : null;
const aviso = r.token_valido && dias !== null && dias <= cfg.token_aviso_vencimento_dias ? 'O link do painel vence em ' + dias + ' dia(s).' : null;
// Seção 13.2: o período vem do endereço, conferido aqui; com qualquer valor inválido, vale o salvo inteiro, com aviso.
const salvo = Periodo.salvo(vigente ? vigente.periodo_salvo : null, cfg);
const v = r.token_valido ? Periodo.validar(q, salvo, cfg) : { periodo: salvo, erros: [], avisos: [] };
const P = v.periodo;
let ida = null;
if (String(q.ida || '').trim() !== '') {
  ida = String(q.ida).trim();
  if (!Periodo.dataValida(ida) || ida < P.ida_de || ida > P.ida_ate) { ida = null; if (r.token_valido) v.avisos.push('A saída escolhida para o roteiro está fora do período: vale a mais barata.'); }
}
const visao = { periodo: P, periodo_salvo: salvo, erros: v.erros, avisos: v.avisos, ida, roteiro: ['1', '2'].indexOf(String(q.roteiro)) >= 0 ? Number(q.roteiro) : 3, linhas: q.linhas === 'duracoes' ? 'duracoes' : 'rotas' };
// O "agora" do resumo v14: o começo da próxima hora de São Paulo (as consultas contam até antes dele).
const agora = $now.setZone('America/Sao_Paulo');
const agente = String(((ent.headers || {})['user-agent']) || '').slice(0, 120);
return [{ json: { token_valido: r.token_valido, motivo: r.motivo, token: r.token, aba, aviso_vencimento: aviso,
  janela: { fim: { data: agora.toFormat('yyyy-MM-dd'), hora: agora.hour + 1 }, periodo: P }, visao,
  registro: { aba, resultado: r.token_valido ? 'ok' : 'negado', motivo_interno: r.motivo, agente } } }];`,

  '05_montar_html': `const cfg = $('00_config').first().json;
const t = $('02b_compara_token').first().json;
const d = $input.first().json;
const agora = new Date().toISOString();
if (d.desistir === true) return [{ json: PainelPaginaV14.paginaErro(t.aba, agora) }];
return [{ json: PainelPaginaV14.pagina(t.aba, d, cfg, agora, { aviso_vencimento: t.aviso_vencimento, visao: t.visao }) }];`,
};
const MODULOS = {
  '00_config': ['config.js', 'v14/config_extra.js', 'v14/config_dias.js'],
  '02b_compara_token': ['painel_token.js', 'v14/painel_acesso.js', 'v14/periodo.js'],
  '05_montar_html': ['painel.js', 'v14/periodo.js', 'v14/veredito.js', 'v14/alertas.js', 'v14/roteiros.js', 'v14/roteiro_dias.js', 'v14/cambio.js', 'v14/painel_v14.js', 'v14/link_oferta.js', 'v14/resumo_v14.js', 'v14/quando_comprar.js', 'v14/roteiro_norte.js', 'v14/painel_pagina_v14.js'],
};
function codigo(no) {
  const mods = MODULOS[no];
  return mods.map(ler).join('') + '\n// ---- código do node ' + no + ' (W3 v14). Acima: ' + mods.join(', ') + ' inteiros, sem mudança. ----\n' + PROPRIO[no] + '\n';
}

// ------------------------------------------------------------------ SQL (só leitura, salvo o registro de acesso)
const semFim = (sql) => sql.trim().replace(/;\s*$/, '');
const ULTIMA = `(select coalesce(jsonb_object_agg(u.rota, to_char(u.m at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')), '{}'::jsonb)
   from (select rota, max(coletado_em) as m from voos.ofertas where valido and perna = 'rt' group by 1) u) as ultima_por_rota`;
const SEGREDO = /\(select v\.segredo from voos\.painel_tokens[\s\S]*?\) as painel_segredo/;
if (!SEGREDO.test(W2V14.SQL_EXTRAS)) throw new Error('montar_w3_v14: não achei a leitura do token no 04 do W2 v14');

// O período de toda aba vem no parâmetro único ($1, jsonb), já conferido pelo 02b. Nada do endereço entra no texto do SQL.
const P = (campo, tipo) => `(($1::jsonb)->'periodo'->>'${campo}')::${tipo}`;
const PER = `per as (select ${P('ida_de', 'date')} as ida_de, ${P('ida_ate', 'date')} as ida_ate, ${P('noites_min', 'int')} as noites_min, ${P('noites_max', 'int')} as noites_max, ${P('dias_principal', 'int')} as dias_principal)`;
const NO_PERIODO = (o) => `${o}.valido and ${o}.perna = 'rt' and ${o}.data_ida between per.ida_de and per.ida_ate and ${o}.noites between per.noites_min and per.noites_max`;
const NA_PRINCIPAL = (o) => `${o}.valido and ${o}.perna = 'rt' and ${o}.data_ida between per.ida_de and per.ida_ate and ${o}.noites = per.dias_principal`;
const DIA = (c) => `(${c} at time zone 'America/Sao_Paulo')::date`;

const SQL_RESUMO = `-- 04a_ler_resumo (W3 v14): o mesmo que o 03 e o 04 do W2 v14 leem (sem o token), mais a estatística por rota,
-- os custos dos roteiros, a última PTAX do euro e as âncoras promovidas. Só leitura. Parâmetro único ($1, jsonb):
-- o fim da contagem (começo da próxima hora de São Paulo), do 02b_compara_token.
select true as ok, a.*, b.*,
  coalesce((select jsonb_agg(to_jsonb(e) order by e.rota) from voos.estatisticas_do_periodo(${P('ida_de', 'date')}, ${P('ida_ate', 'date')}, ${P('dias_principal', 'int')}) e), '[]'::jsonb) as estatisticas,
  coalesce((select jsonb_agg(jsonb_build_object('roteiro', c.roteiro, 'item', c.item, 'aeroporto', c.aeroporto, 'valor_eur_2', c.valor_eur_2) order by c.id)
            from voos.custos_roteiro c), '[]'::jsonb) as custos,
  (select c.cotacao_venda from voos.cambio_diario c where c.moeda = 'EUR' order by c.dia desc limit 1) as eur_brl,
  coalesce((select jsonb_agg(jsonb_build_object('rota', x.rota, 'desde', to_char(x.desde, 'YYYY-MM-DD')) order by x.id)
            from voos.ancoras x where x.ativa and x.tipo = 'promovida' and x.noites = ${P('dias_principal', 'int')}), '[]'::jsonb) as promovidas,
  ${ULTIMA}
from (
${semFim(W2V14.SQL_ROTAS)}
) a cross join (
${semFim(W2V14.SQL_EXTRAS).replace(SEGREDO, 'null::text as painel_segredo')}
) b;`;

const SQL_GRAFICO = `-- 04b_ler_grafico (W3 v14): a série das âncoras com a PTAX do dia, as camadas calendário e confirmada, tudo na duração
-- principal, e a série de cada duração do período. Só leitura. Parâmetro único ($1, jsonb): o período do 02b.
with ${PER},
s as (
  select o.rota, ${DIA('o.criado_em')} as dia, case when o.confirmada then 'confirmada' else 'calendario' end as camada, min(o.preco_total) as preco
  from voos.ofertas o cross join per where ${NA_PRINCIPAL('o')} and o.criado_em >= now() - interval '60 days' group by 1, 2, 3
), c as (
  select o.rota, o.data_ida, case when o.confirmada then 'confirmada' else 'calendario' end as camada, min(o.preco_total) as preco
  from voos.ofertas o cross join per where ${NA_PRINCIPAL('o')} and o.criado_em >= now() - interval '48 hours' group by 1, 2, 3
), q as (
  select o.rota, o.noites, ${DIA('o.criado_em')} as dia, min(o.preco_total) as preco
  from voos.ofertas o cross join per where ${NO_PERIODO('o')} and o.criado_em >= now() - interval '60 days' group by 1, 2, 3
)
select true as ok,
  coalesce((select jsonb_agg(jsonb_build_object('rota', rota, 'dia', dia, 'camada', camada, 'preco', preco) order by dia) from s), '[]'::jsonb) as serie,
  coalesce((select jsonb_agg(jsonb_build_object('rota', rota, 'data_ida', data_ida, 'camada', camada, 'preco', preco)) from c), '[]'::jsonb) as calor,
  coalesce((select jsonb_agg(jsonb_build_object('rota', rota, 'noites', noites, 'dia', dia, 'preco', preco) order by dia, noites) from q), '[]'::jsonb) as serie_duracoes,
  coalesce((select jsonb_agg(jsonb_build_object('rota', h.rota, 'dia', to_char(h.dia, 'YYYY-MM-DD'), 'preco', h.preco_min,
              'usd_brl', u.cotacao_venda, 'eur_brl', e.cotacao_venda,
              'cambio_status', case when u.cotacao_venda is null or e.cotacao_venda is null then 'sem câmbio'
                                    when u.boletim_de <> h.dia or e.boletim_de <> h.dia then 'boletim_anterior' else 'ok' end) order by h.dia, h.rota)
            from per cross join lateral voos.serie_do_periodo(per.ida_de, per.ida_ate, per.dias_principal) h
            left join voos.cambio_diario u on u.dia = h.dia and u.moeda = 'USD'
            left join voos.cambio_diario e on e.dia = h.dia and e.moeda = 'EUR'
            where h.dia >= ${DIA('now()')} - 60), '[]'::jsonb) as serie_ancoras,
  ${ULTIMA};`;

const DIAS_COM_PRECO = `(select coalesce(max(n), 0) from (select h.rota, count(distinct ${DIA('h.criado_em')}) as n from h group by 1) z)::int as dias_historico`;
const SQL_QUANDO = `-- 04c_ler_quando_comprar (W3 v14, seção 15): a meta, o dia da semana e a hora da compra. Só leitura. Parâmetro único ($1, jsonb).
-- g: só o calendário do Google, que é preço lido na hora (o Aviasales devolve preço guardado). manha: a leitura da madrugada.
-- dias: cada dia contra os 3 antes e os 3 depois, na mesma saída, duração e rota; precisa de vizinho dos dois lados.
-- horas: a leitura do termômetro contra a madrugada do mesmo dia.
with ${PER},
g as (
  select o.rota, o.data_ida, o.noites, ${DIA('o.criado_em')} as dia, extract(hour from o.criado_em at time zone 'America/Sao_Paulo')::int as hora, min(o.preco_total) as p
  from voos.ofertas o cross join per
  where ${NO_PERIODO('o')} and o.fonte_coleta = 'serpapi_calendar' and o.bilhetes = 1 group by 1, 2, 3, 4, 5
), manha as (select rota, data_ida, noites, dia, min(p) as p from g where hora < 7 group by 1, 2, 3, 4),
viz as (
  select dia, p, sum(p) over antes as sa, count(*) over antes as na, sum(p) over depois as sd, count(*) over depois as nd
  from manha
  window antes as (partition by rota, data_ida, noites order by dia range between interval '3 days' preceding and interval '1 day' preceding),
         depois as (partition by rota, data_ida, noites order by dia range between interval '1 day' following and interval '3 days' following)
), dias as (
  select dia, extract(isodow from dia)::int as dow, round(avg(p / ((sa + sd) / (na + nd)))::numeric, 5) as r
  from viz where na > 0 and nd > 0 group by 1, 2
), horas as (
  select g.dia, g.hora, round(avg(g.p / m.p)::numeric, 5) as r
  from g join manha m using (rota, data_ida, noites, dia) where g.hora >= 7 group by 1, 2
), ult as (
  select m.dia, m.noites from manha m cross join per where m.dia >= (select max(dia) from manha) - 7
  order by (m.noites = per.dias_principal) desc, m.dia desc limit 1
), leque as (select m.* from manha m join ult using (dia, noites)),
novas as (
  select distinct on (o.rota, o.data_ida, o.noites) o.*
  from voos.ofertas o cross join per where ${NO_PERIODO('o')} and o.coletado_em >= now() - interval '7 days'
  order by o.rota, o.data_ida, o.noites, o.coletado_em desc, o.preco_total
), baratas as (select * from novas order by preco_total, coletado_em desc limit 5)
select true as ok,
  coalesce((select jsonb_agg(jsonb_build_object('dia', dia, 'dow', dow, 'r', r) order by dia) from dias), '[]'::jsonb) as dias,
  coalesce((select jsonb_agg(jsonb_build_object('dia', dia, 'hora', hora, 'r', r) order by dia, hora) from horas), '[]'::jsonb) as horas,
  (select jsonb_build_object('dia', min(dia), 'noites', min(noites), 'menor', min(p), 'maior', max(p),
            'menor_ida', (array_agg(data_ida order by p, data_ida))[1], 'maior_ida', (array_agg(data_ida order by p desc, data_ida))[1])
     from leque having count(*) > 1) as leque,
  coalesce((select jsonb_agg(jsonb_build_object('dia', x.dia, 'menor', x.menor) order by x.dia)
            from (select ${DIA('o.criado_em')} as dia, min(o.preco_total) as menor from voos.ofertas o cross join per
                  where ${NO_PERIODO('o')} and o.criado_em >= now() - interval '60 days' group by 1) x), '[]'::jsonb) as menor_por_dia,
  coalesce((select jsonb_agg(jsonb_build_object(${W2V14.CAMPOS_OFERTA('b')}) order by b.preco_total) from baratas b), '[]'::jsonb) as ofertas,
  ${ULTIMA};`;

const SQL_FONTES = `-- 04d_ler_fontes (W3 v14): quem acha mais barato nos últimos 30 dias, só ofertas do período. "Vezes a mais barata" compara a
-- mesma rota, dia e duração. Só leitura. Parâmetro único ($1, jsonb).
with ${PER},
h as (select o.rota, o.criado_em from voos.ofertas o cross join per where ${NO_PERIODO('o')}),
o as (
  select o.rota, o.noites, ${DIA('o.criado_em')} as dia, coalesce(o.fonte_coleta, 'sem fonte') as fonte, o.preco_total
  from voos.ofertas o cross join per where ${NO_PERIODO('o')} and o.criado_em >= now() - interval '30 days'
), menor as (select rota, noites, dia, min(preco_total) as p from o group by 1, 2, 3),
vence as (select distinct o.rota, o.noites, o.dia, o.fonte from o join menor m on m.rota = o.rota and m.noites = o.noites and m.dia = o.dia and o.preco_total = m.p)
select true as ok, ${DIAS_COM_PRECO},
  coalesce((select jsonb_agg(jsonb_build_object('fonte', f.fonte, 'ofertas', f.n, 'menor', f.menor,
              'vezes_mais_barata', (select count(*) from vence v where v.fonte = f.fonte)) order by f.menor)
            from (select fonte, count(*) as n, min(preco_total) as menor from o group by 1) f), '[]'::jsonb) as fontes,
  ${ULTIMA};`;

const SAUDE_EXTRA = `,
  coalesce((select jsonb_agg(to_jsonb(s) order by s.fonte) from voos.v_fontes_saude_7d s), '[]'::jsonb) as saude_fontes,
  coalesce((select jsonb_agg(to_jsonb(f) order by f.fonte) from voos.v_fontes_falhas_seguidas f), '[]'::jsonb) as falhas,
  coalesce((select jsonb_agg(to_jsonb(c) order by c.provedor) from voos.v_cota_fontes_mes c), '[]'::jsonb) as cota_fontes,
  coalesce((select jsonb_agg(jsonb_build_object('dia', to_char(a.dia, 'YYYY-MM-DD'), 'resultado', a.resultado, 'n', a.n) order by a.dia desc, a.resultado)
            from voos.v_painel_acessos_7d a), '[]'::jsonb) as acessos,
  coalesce((select jsonb_agg(jsonb_build_object('noites', n.noites, 'ultima', to_char(n.ultima at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'),
              'calendario', to_char(k.m at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')) order by n.noites)
            from (select o.noites, max(o.coletado_em) as ultima from voos.ofertas o where o.valido and o.perna = 'rt' and o.rota = 'GRU⇄FCO' group by 1) n
            left join (select b.requisicao->>'round_trip_days' as d, max(b.buscado_em) as m from voos.buscas b
                       where b.fonte = 'serpapi_calendar' and b.perna = 'rt' and b.status = 'ok' group by 1) k on k.d = n.noites::text), '[]'::jsonb) as duracoes`;

const CAMPOS = W2V14.CAMPOS_OFERTA;
const SQL_MAPA = `-- 04j_ler_mapa (W3 v14): a melhor oferta de cada saída × duração do período. Vale o menor preço dos últimos 7 dias; sem ele,
-- o menor de até 14 dias. Só leitura. Parâmetro único ($1, jsonb): o período do 02b.
with ${PER},
m as (
  select distinct on (o.data_ida, o.noites) o.*
  from voos.ofertas o cross join per
  where ${NO_PERIODO('o')} and o.coletado_em >= now() - interval '14 days'
  order by o.data_ida, o.noites, (o.coletado_em >= now() - interval '7 days') desc, o.preco_total, o.coletado_em desc
)
select true as ok,
  coalesce((select jsonb_agg(jsonb_build_object(${CAMPOS('m')},
              'eh_ancora', exists (select 1 from per cross join lateral voos.ancoras_do_periodo(per.ida_de, per.ida_ate, per.dias_principal) a
                                   where a.rota = m.rota and a.data_ida = m.data_ida and a.noites = m.noites)) order by m.noites, m.data_ida) from m), '[]'::jsonb) as mapa,
  ${ULTIMA};`;

const SQL_ROTEIRO = `-- 04k_ler_roteiro (W3 v14): a melhor oferta de cada rota e saída na duração principal (7 dias; sem ela, até 14), para as datas
-- do roteiro. Só leitura. Parâmetro único ($1, jsonb): o período do 02b.
with ${PER},
m as (
  select distinct on (o.rota, o.data_ida) o.*
  from voos.ofertas o cross join per
  where ${NA_PRINCIPAL('o')} and o.coletado_em >= now() - interval '14 days'
  order by o.rota, o.data_ida, (o.coletado_em >= now() - interval '7 days') desc, o.preco_total, o.coletado_em desc
)
select true as ok, coalesce((select jsonb_agg(jsonb_build_object(${CAMPOS('m')}) order by m.preco_total) from m), '[]'::jsonb) as ofertas;`;

const SQL_NORTE = `-- 04l_ler_norte (W3 v14, seção 16): o menor preço de cada rota, saída e duração (7 dias; sem ele, até 14), em listas curtas,
-- para o rascunho do roteiro norte. Não segue a barra do período: a duração muda na tela. Só leitura.
with m as (
  select distinct on (o.rota, o.data_ida, o.noites) o.rota, o.data_ida, o.noites, o.preco_total, o.cias, o.coletado_em, o.bilhetes
  from voos.ofertas o
  where o.valido and o.perna = 'rt' and o.coletado_em >= now() - interval '14 days'
  order by o.rota, o.data_ida, o.noites, (o.coletado_em >= now() - interval '7 days') desc, o.preco_total, o.coletado_em desc
)
select true as ok, coalesce((select jsonb_agg(jsonb_build_array(m.rota, m.data_ida, m.noites, m.preco_total, to_jsonb(m.cias), ${DIA('m.coletado_em')}, m.bilhetes) order by m.preco_total) from m), '[]'::jsonb) as ofertas;`;

const SQL_ACESSO = `insert into voos.painel_acessos (aba, resultado, motivo_interno, agente)
select x->>'aba', x->>'resultado', x->>'motivo_interno', left(x->>'agente', 120) from (select $1::jsonb as x) s
returning id;`;

// O SQL da v13 termina com "${'$'}{ULTIMA};" — a coluna nova entra antes do ultima_por_rota.
function acrescentar(sql, extra, marca) {
  const i = sql.lastIndexOf(marca);
  if (i < 0) throw new Error('ponto de inserção não encontrado');
  return sql.slice(0, i).replace(/,\s*$/, '') + extra + ',\n  ' + sql.slice(i);
}

// ------------------------------------------------------------------ nós
for (const n of Object.keys(PROPRIO)) acha(n).parameters.jsCode = codigo(n);
acha('04a_ler_resumo').parameters.query = SQL_RESUMO;
const COM_PERIODO = { queryReplacement: "={{ [ JSON.stringify($('02b_compara_token').first().json.janela) ] }}" };
for (const [nome, sql] of [['04b_ler_grafico', SQL_GRAFICO], ['04c_ler_quando_comprar', SQL_QUANDO], ['04d_ler_fontes', SQL_FONTES]]) {
  acha(nome).parameters.query = sql;
  acha(nome).parameters.options = Object.assign({}, COM_PERIODO);
}
// O 02 lê também o período salvo, para o 02b conferir o que veio no endereço.
acha('02_ler_token').parameters.query = `-- 02_ler_token (W3 v14): o token vigente (nada dele vai para a página) e o período salvo. Só leitura.
select t.segredo, t.valido_ate,
  (select jsonb_build_object('ida_de', r.ida_de, 'ida_ate', r.ida_ate, 'noites_min', r.noites_min, 'noites_max', r.noites_max, 'dias_principal', r.dias_principal)
     from voos.config_range r where r.id = 1) as periodo_salvo
from voos.painel_tokens t where t.servico = 'voos_italia_painel' and t.revogado_em is null;`;
acha('04e_ler_saude').parameters.query = acrescentar(acha('04e_ler_saude').parameters.query, SAUDE_EXTRA, '(select coalesce(jsonb_object_agg(u.rota')
  .replace('-- 04e_ler_saude (W3):', '-- 04e_ler_saude (W3 v14):');

const [tx, ty] = acha('02b_compara_token').position;
const [cx, cy] = acha('02c_valida_token').position;
nos.push({ id: uuid('02e_registrar_acesso'), name: '02e_registrar_acesso', type: 'n8n-nodes-base.postgres', typeVersion: 2.6,
  position: [tx + 120, ty + 200], parameters: { resource: 'database', operation: 'executeQuery', query: SQL_ACESSO,
    options: { queryReplacement: '={{ [ JSON.stringify($json.registro) ] }}' } },
  credentials: CRED_PG, alwaysOutputData: true, onError: 'continueRegularOutput', executeOnce: true });
acha('02c_valida_token').parameters.conditions.conditions[0].leftValue = "={{ $('02b_compara_token').first().json.token_valido === true }}";

const sw = acha('03_qual_aba');
for (const r of sw.parameters.rules.values) r.conditions.conditions[0].leftValue = "={{ $('02b_compara_token').first().json.aba }}";
const [ex, ey] = acha('04e_ler_saude').position;
const NOVAS = [['mapa', '04j_ler_mapa', SQL_MAPA], ['roteiro', '04k_ler_roteiro', SQL_ROTEIRO], ['norte', '04l_ler_norte', SQL_NORTE]];
NOVAS.forEach(([aba, nome, query], i) => {
  const regra = JSON.parse(JSON.stringify(sw.parameters.rules.values[0]));
  regra.conditions.conditions[0].id = uuid('aba/' + aba);
  regra.conditions.conditions[0].rightValue = aba;
  regra.outputKey = aba;
  sw.parameters.rules.values.push(regra);
  nos.push({ id: uuid(nome), name: nome, type: 'n8n-nodes-base.postgres', typeVersion: 2.6, position: [ex, ey + 120 * (i + 1)],
    parameters: { resource: 'database', operation: 'executeQuery', query, options: query.indexOf('$1') < 0 ? {} : Object.assign({}, COM_PERIODO) },
    credentials: CRED_PG, alwaysOutputData: true, onError: 'continueErrorOutput' });
});

// ------------------------------------------------------------------ conexões
const lig = wf.connections;
lig['02b_compara_token'].main[0] = [{ node: '02e_registrar_acesso', type: 'main', index: 0 }];
lig['02e_registrar_acesso'] = { main: [[{ node: '02c_valida_token', type: 'main', index: 0 }]] };
for (const [, nome] of NOVAS) {
  lig['03_qual_aba'].main.push([{ node: nome, type: 'main', index: 0 }]);
  lig[nome] = { main: [[{ node: '04f_leitura_falhou', type: 'main', index: 0 }], [{ node: '04g_nova_tentativa', type: 'main', index: 0 }]] };
}

// ------------------------------------------------------------------ notas
const nota = (nome, texto) => { acha(nome).parameters.content = texto; };
nota('Titulo', `## Voos_Italia_Painel_GET (W3) · v14, viagem Itália Out/2027
O painel da viagem, por GET em \`/webhook/${base.CAMINHO}?token=…&aba=…\`. Regras: \`projeto-italia/PLANO-V14.md\` (itens 1, 4, 5, 6, 9 e 10).

- **8 abas:** resumo (padrão), grafico, mapa, roteiro, norte, quando-comprar, fontes e saude. Em todas, menos norte, a **barra do período** (\`ida_de\`, \`ida_ate\`, \`dias_min\`, \`dias_max\`, \`dias\`: só muda a tela; o salvo fica em \`voos.config_range\` e muda pelo W6), a faixa "não encaminhe o link" e, perto do vencimento, o aviso do token.
- **Resumo:** melhor por rota nas âncoras com o veredito v14, mediana, P25, menor já visto e dias de histórico, e o custo total dos roteiros (editável só na tela).
- **Gráfico:** preço nas âncoras em R$, € e US$ (PTAX do dia), ou uma linha por duração. **Mapa:** saída × duração do período. **Roteiro:** mapa das paradas e dia a dia com datas (Milão a Capri, Roma e Sul, ou Roma, Veneza e Florença). **Roteiro norte:** rascunho para mexer em cidades, trajetos e voo, só na tela. **Quando comprar:** a meta, o dia da semana e a hora da compra.
- **Abrir a passagem:** no Resumo e no detalhe do Mapa, cada preço tem o link da busca no Google Voos.
- **Saúde:** taxa de sucesso por fonte (7 dias), falhas seguidas, cota por provedor e acessos ao painel.
- **Token:** só em \`voos.painel_tokens\`, com validade. Negação sempre igual. Cada acesso (ok ou negado) vira uma linha em \`voos.painel_acessos\`, sem token e sem IP.
- Falhou de verdade? O n8n chama o **Voos_Italia_Erro** (W4).

Os Code nodes são cópias dos arquivos de \`workflows/src/\` e \`workflows/src/v14/\` (eurotrip).`);
nota('Etapa 1', `### 1 · Token e registro
**01** recebe o GET. **00** guarda as regras. **02** lê o token vigente e o período salvo. **02b** compara o token, confere a validade e valida o período do endereço (inválido: vale o salvo), sem nunca devolver o token. **02e** registra o acesso (falha no registro não derruba o painel). **02c** segue ou **02d** nega.`);
nota('Etapa 2', `### 2 · Aba, leitura e página
**03** escolhe a aba. **04a a 04e, 04j, 04k e 04l**: uma consulta agregada por aba, só leitura, com o período como parâmetro. Se a leitura falhar, **04g** conta a tentativa, **04i** espera 1 s e tenta de novo; na segunda falha, **04h** desiste e a página diz que o banco não respondeu. **05** monta a página e **06** responde.`);
wf.description = 'Painel da viagem Itália Out/2027 (regras v14): 8 abas (resumo com mediana e P25, gráfico em R$/€/US$, mapa de calor, roteiro, roteiro norte, quando comprar, fontes, saúde). Token com validade, só leitura, acessos registrados.';
wf.active = true;

// ------------------------------------------------------------------ conferências
const texto = JSON.stringify(wf);
if (/[0-9]{11,}/.test(texto.replace(/"id":"[^"]+"/g, ''))) throw new Error('sequência de 11+ dígitos no JSON: parece telefone');
const PainelAcesso = require('./painel_acesso.js');
for (const n of nos.filter((x) => x.type === 'n8n-nodes-base.postgres')) {
  if (/\$['&`]/.test(n.parameters.query)) throw new Error(n.name + ': cifrão antes de aspa ou & (o n8n faz replace do JavaScript)');
  const sql = n.parameters.query.replace(/^\s*--.*$/gm, '').trim();
  if (!PainelAcesso.consultaPermitida(sql)) throw new Error(n.name + ': o painel só lê (e só grava o registro de acesso)');
}
const nomes = new Set(nos.map((n) => n.name));
for (const [de, v] of Object.entries(lig)) for (const s of v.main) for (const c of s) {
  if (!nomes.has(de) || !nomes.has(c.node)) throw new Error('conexão com nó que não existe: ' + de + ' → ' + c.node);
}

if (require.main === module) {
  fs.writeFileSync(SAIDA, JSON.stringify(wf, null, 2) + '\n');
  console.log('gravado ' + path.relative(process.cwd(), SAIDA) + ' com ' + nos.length + ' nodes');
}
module.exports = { wf, MODULOS, codigo, PROPRIO, SQL_RESUMO, SQL_GRAFICO, SQL_QUANDO, SQL_FONTES, SQL_MAPA, SQL_ROTEIRO, SQL_NORTE, SQL_ACESSO };
