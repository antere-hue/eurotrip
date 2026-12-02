-- Etapa 1 · Viagem Itália Out/2027 — schema de coleta de passagens
-- ESPECIFICACAO-ETAPA-1.md versão 7 (02/12/2026), seção 3. Passo 1 da ordem.
--
-- v7: destinatarios.recebe_aviso_vazio virou recebe_operacional (cota, coletor
--     parado, erro e "sem tarifas" são a mesma classe de aviso, de um destinatário só).
--     Nenhuma outra mudança estrutural em relação à v6.
--
-- v6 corrigiu e acrescentou, em relação à v5:
--   * ofertas_dedupe_idx usava array_to_string, que é STABLE e o Postgres recusa em
--     índice ("functions in index expression must be marked IMMUTABLE"): a migração
--     inteira falhava e nada era criado. Agora usa coalesce(cias,'{}'::text[]),
--     que é imutável e ainda distingue {'a','b'} de {'a,b'};
--   * ofertas.perna, para guardar os preços de só ida do calendário sem que eles
--     poluam mínimos, médias e histórico (só perna='rt' entra nas views);
--   * voos.destinatarios, para os telefones saírem do código dos nós (o eurotrip é
--     um repositório público).
--
-- Rodar no Postgres da raregoat. Schema próprio: NÃO toca no public, que é do Evolution.
-- Transação única: em caso de erro, nada é aplicado.
--
-- Os CHECK aqui são só de domínio. A janela de datas e a regra de noites NÃO entram
-- como CHECK de propósito: dado fora da janela tem de poder ser gravado com
-- valido = false e motivo_invalido, nunca recusado pelo banco.

begin;

create schema if not exists voos;

-- ===========================================================================
-- voos.buscas — uma linha por chamada de API, inclusive as que falharam
-- ===========================================================================
create table voos.buscas (
  id               bigserial    primary key,
  fonte            text         not null,  -- serpapi_flights | serpapi_calendar | aviasales_dates
  modo             text         not null,  -- calendario | detalhe | varredura
  rota             text         not null,
  perna            text         not null,  -- rt | ida | volta
  data_ida         date,
  data_volta       date,
  noites           smallint,
  adultos          smallint     not null default 2,
  buscado_em       timestamptz  not null default now(),
  periodo          text         not null,  -- madrugada | manha | tarde
  status           text         not null,  -- ok | sem_tarifa | erro
  erro_detalhe     text,
  cota_consumida   smallint     not null default 1,  -- 0 = cache da SerpApi ou Aviasales
  retry            boolean      not null default false, -- no máximo 1 retry por busca
  latencia_ms      integer,
  intervalo_pedido daterange,              -- intervalo pedido ao google_flights_calendar
  datas_recebidas  smallint,               -- quantas datas voltaram; detecta truncamento
  requisicao       jsonb,                  -- query enviada, SEM api_key e SEM token
  constraint buscas_fonte_ck   check (fonte in ('serpapi_flights','serpapi_calendar','aviasales_dates')),
  constraint buscas_modo_ck    check (modo in ('calendario','detalhe','varredura')),
  constraint buscas_perna_ck   check (perna in ('rt','ida','volta')),
  constraint buscas_periodo_ck check (periodo in ('madrugada','manha','tarde')),
  constraint buscas_status_ck  check (status in ('ok','sem_tarifa','erro'))
);

create index buscas_tempo_idx   on voos.buscas (buscado_em desc);
create index buscas_rota_idx    on voos.buscas (rota, data_ida);
create index buscas_cota_idx    on voos.buscas (fonte, buscado_em) where cota_consumida > 0;
create index buscas_periodo_idx on voos.buscas (periodo, buscado_em desc);
create index buscas_detalhe_idx on voos.buscas (rota, data_ida, buscado_em desc) where modo = 'detalhe';

-- ===========================================================================
-- voos.ofertas — uma linha por opção.
-- perna = 'rt'   : viagem completa (1 bilhete, ou os 2 bilhetes somados). Entra no ranking.
-- perna = 'ida'  : preço de só ida GRU→FCO vindo do calendário. Insumo, não entra no ranking.
-- perna = 'volta': preço de só ida X→GRU vindo do calendário. Idem.
-- Em 'ida' e 'volta', preco_total é o total para 2 daquela perna e noites fica nulo.
-- Nada é apagado: dado sujo fica com valido = false e motivo_invalido.
-- ===========================================================================
create table voos.ofertas (
  id                  bigserial     primary key,
  busca_id            bigint        not null references voos.buscas(id) on delete cascade,
  busca_ida_id        bigint        references voos.buscas(id) on delete cascade,
  busca_volta_id      bigint        references voos.buscas(id) on delete cascade,
  rota                text          not null,
  perna               text          not null default 'rt',
  data_ida            date          not null,
  data_volta          date,
  noites              smallint,
  bilhetes            smallint      not null default 1,  -- 1 = único, 2 = reservas separadas
  preco_total         numeric(10,2) not null,            -- total para 2 adultos, BRL
  preco_pp            numeric(10,2) not null,
  moeda               text          not null default 'BRL',
  cias                text[],
  escalas             smallint,
  via                 text[],
  duracao_min         integer,
  espera_conexao_min  integer,
  pernoite_conexao    boolean,
  bagagem_despachada  text          not null default 'nao_informada',
  link                text,
  link_volta          text,                               -- só para bilhetes = 2
  confirmada          boolean       not null default false,
  valido              boolean       not null default true,
  motivo_invalido     text,
  regra_normalizacao  text,
  nivel_google        text,                               -- price_insights.price_level
  tipico_min          numeric(10,2),
  tipico_max          numeric(10,2),
  low_price           boolean,
  encontrado_em       timestamptz,                        -- found_at do Aviasales
  expira_em           timestamptz,                        -- expires_at do Aviasales
  criado_em           timestamptz   not null default now(),
  constraint ofertas_perna_ck    check (perna in ('rt','ida','volta')),
  constraint ofertas_bilhetes_ck check (bilhetes in (1,2)),
  constraint ofertas_nivel_ck    check (nivel_google is null or nivel_google in ('low','typical','high')),
  constraint ofertas_bagagem_ck  check (bagagem_despachada in ('incluida','nao_incluida','nao_informada')),
  constraint ofertas_invalido_ck check (valido or motivo_invalido is not null)
);

create index ofertas_rota_ida_idx    on voos.ofertas (rota, data_ida, preco_total);
create index ofertas_tempo_idx       on voos.ofertas (criado_em desc);
create index ofertas_barato_idx      on voos.ofertas (preco_total, criado_em desc);
create index ofertas_busca_idx       on voos.ofertas (busca_id);
create index ofertas_validas_idx     on voos.ofertas (rota, noites, bilhetes, preco_total) where valido and perna = 'rt';
create index ofertas_confirmadas_idx on voos.ofertas (rota, data_ida, criado_em desc) where confirmada and valido;
create index ofertas_pernas_idx      on voos.ofertas (perna, rota, data_ida, preco_total) where valido and perna <> 'rt';

-- impede a mesma oferta duas vezes na MESMA busca; entre buscas a repetição é o histórico
create unique index ofertas_dedupe_idx on voos.ofertas
  (busca_id, rota, perna, data_ida, coalesce(data_volta, '1900-01-01'::date), bilhetes,
   coalesce(escalas, -1), coalesce(cias, '{}'::text[]), preco_total);

-- ===========================================================================
-- voos.painel_tokens — token do painel, fora da planilha compartilhada
-- ===========================================================================
create table voos.painel_tokens (
  id          bigserial   primary key,
  servico     text        not null,
  segredo     text        not null,
  valido_ate  timestamptz,
  criado_em   timestamptz not null default now(),
  revogado_em timestamptz
);

-- um token vigente por serviço; rotação = inserir o novo e revogar o antigo
create unique index painel_tokens_vigente_idx on voos.painel_tokens (servico) where revogado_em is null;

-- ===========================================================================
-- voos.destinatarios — telefones fora do código dos nós (o eurotrip é público)
-- ===========================================================================
-- recebe_resumo      : os 3 resumos diarios
-- recebe_alerta      : alerta imediato de preco
-- recebe_operacional : cota, coletor parado, erro do W4 e aviso de "sem tarifas"
create table voos.destinatarios (
  id                 bigserial   primary key,
  nome               text        not null,
  numero             text        not null,
  recebe_resumo      boolean     not null default true,
  recebe_alerta      boolean     not null default true,
  recebe_operacional boolean     not null default false,
  ativo              boolean     not null default true,
  criado_em          timestamptz not null default now()
);

create unique index destinatarios_numero_idx on voos.destinatarios (numero) where ativo;

-- ===========================================================================
-- Views. Só perna = 'rt' alimenta histórico, mínimos e médias: um preço de
-- só ida é cerca de metade de uma viagem e destruiria o mínimo da rota.
-- ===========================================================================

-- 1. mínimo por rota + duração + tipo de bilhete + dia
create view voos.v_min_diario as
select rota,
       noites,
       bilhetes,
       (criado_em at time zone 'America/Sao_Paulo')::date as dia,
       min(preco_total) as preco_min
from voos.ofertas
where valido and perna = 'rt'
group by 1,2,3,4;

-- 2. referências do veredito, por combinação comparável.
--    min_hist_anterior e media_7d EXCLUEM hoje: a oferta não se compara consigo mesma.
create view voos.v_referencias as
select d.rota,
       d.noites,
       d.bilhetes,
       min(d.preco_min) filter (
         where d.dia < (now() at time zone 'America/Sao_Paulo')::date
       ) as min_hist_anterior,
       avg(d.preco_min) filter (
         where d.dia >= (now() at time zone 'America/Sao_Paulo')::date - 7
           and d.dia <  (now() at time zone 'America/Sao_Paulo')::date
       ) as media_7d,
       count(distinct d.dia) as dias_na_combinacao
from voos.v_min_diario d
group by 1,2,3;

-- 3. dias de histórico POR ROTA: o veredito exige >= 14
create view voos.v_historico_rota as
select rota,
       count(distinct (criado_em at time zone 'America/Sao_Paulo')::date) as dias_de_historico,
       min(criado_em) as primeira_coleta,
       max(criado_em) as ultima_coleta
from voos.ofertas
where valido and perna = 'rt'
group by 1;

-- 4. faixa típica do Google mais recente por rota
create view voos.v_tipico_rota as
select distinct on (rota)
       rota, tipico_min, tipico_max, criado_em
from voos.ofertas
where valido and perna = 'rt' and tipico_min is not null
order by rota, criado_em desc;

-- 5. cota SerpApi do mês. Plano Free: 250. Trava operacional: 225 (90%).
create view voos.v_cota_mes as
select date_trunc('month', buscado_em at time zone 'America/Sao_Paulo') as mes,
       coalesce(sum(cota_consumida) filter (where fonte like 'serpapi%'), 0) as serpapi_usadas,
       250 as serpapi_limite,
       225 as serpapi_trava,
       round(100.0 * coalesce(sum(cota_consumida) filter (where fonte like 'serpapi%'), 0) / 250, 1) as pct,
       coalesce(sum(cota_consumida) filter (where fonte like 'serpapi%'), 0) >= 225 as travado,
       coalesce(sum(cota_consumida) filter (where fonte like 'serpapi%'), 0) >= 200 as aviso_80
from voos.buscas
group by 1;

-- 6. execuções por dia: aviso diário e conferência de coletor parado
create view voos.v_execucoes_dia as
select (buscado_em at time zone 'America/Sao_Paulo')::date as dia,
       fonte, modo, status,
       count(*) as n,
       count(*) filter (where retry) as n_retry
from voos.buscas
group by 1,2,3,4;

-- 7. horas com coleta nas últimas 24h: base do alerta de coletor parado
create view voos.v_horas_coletadas_24h as
select count(distinct date_trunc('hour', buscado_em)) as horas_com_busca,
       24                                             as horas_esperadas,
       max(buscado_em)                                as ultima_busca
from voos.buscas
where buscado_em >= now() - interval '24 hours';

select current_database()                                                                                         as banco,
       (select count(*) from information_schema.tables  where table_schema='voos' and table_type='BASE TABLE')    as tabelas,
       (select count(*) from information_schema.views   where table_schema='voos')                                as views,
       (select count(*) from pg_indexes                 where schemaname  ='voos')                                as indices;
rollback;

-- Dados pessoais e segredos NÃO entram nesta migração nem em arquivo versionado.
-- Rode à mão, uma vez:
--   insert into voos.painel_tokens (servico, segredo, valido_ate)
--   values ('voos_italia_painel', '<segredo>', now() + interval '180 days');
--
--   insert into voos.destinatarios (nome, numero, recebe_resumo, recebe_alerta, recebe_operacional)
--   values ('<quem opera>', '<numero>', true, true, true),
--          ('<a outra pessoa>', '<numero>', true, true, false);

-- Conferência:
--   select table_name from information_schema.tables where table_schema='voos';  -- 4 tabelas + 7 views
--   select indexname from pg_indexes where schemaname='voos' order by 1;         -- 19 = 15 índices + 4 PK
--
-- Esta versão foi aplicada e exercitada num Postgres 16.15 descartável em 02/12/2026:
-- 4 tabelas, 7 views, 19 índices; linha inválida gravável; perna de só ida fora das views;
-- dedupe recusando a repetição e distinguindo {Iberia,TAP} de {"Iberia,TAP"}; um token
-- vigente por serviço; destinatário ativo repetido recusado.
