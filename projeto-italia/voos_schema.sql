-- Etapa 1 · Viagem Itália Out/2027 — schema de coleta de passagens
-- Conforme ESPECIFICACAO-ETAPA-1.md versão 5 (02/12/2026), seção 3. Passo 1 da ordem.
-- v5: acrescenta voos.painel_tokens (o token do painel sai da planilha e vem para o banco).
-- Rodar no Postgres da raregoat. Schema próprio: NÃO toca no public, que é do Evolution API.
-- Roda inteiro numa transação; em caso de erro, nada é aplicado.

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
-- fila de prioridade do detalhe: qual combinação está com a confirmação mais antiga
create index buscas_detalhe_idx on voos.buscas (rota, data_ida, buscado_em desc) where modo = 'detalhe';

-- ===========================================================================
-- voos.ofertas — uma linha por opção. preco_total é SEMPRE o total para 2.
-- Nada é apagado: dado sujo fica com valido = false e motivo_invalido.
-- ===========================================================================
create table voos.ofertas (
  id                  bigserial     primary key,
  busca_id            bigint        not null references voos.buscas(id) on delete cascade,
  busca_ida_id        bigint        references voos.buscas(id) on delete cascade,
  busca_volta_id      bigint        references voos.buscas(id) on delete cascade,
  rota                text          not null,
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
  espera_conexao_min  integer,                            -- maior espera entre pernas
  pernoite_conexao    boolean,                            -- espera acima do limite configurado
  bagagem_despachada  text          not null default 'nao_informada',
  link                text,
  link_volta          text,                               -- só para bilhetes = 2
  confirmada          boolean       not null default false, -- veio de modo='detalhe'
  valido              boolean       not null default true,
  motivo_invalido     text,
  regra_normalizacao  text,                               -- obrigatória; 'aviasales_x2_adultos' etc.
  nivel_google        text,                               -- price_insights.price_level (opcional)
  tipico_min          numeric(10,2),
  tipico_max          numeric(10,2),
  low_price           boolean,                            -- do google_flights_calendar
  encontrado_em       timestamptz,                        -- found_at do Aviasales
  expira_em           timestamptz,                        -- expires_at do Aviasales
  criado_em           timestamptz   not null default now(),
  constraint ofertas_bilhetes_ck check (bilhetes in (1,2)),
  constraint ofertas_nivel_ck    check (nivel_google is null or nivel_google in ('low','typical','high')),
  constraint ofertas_bagagem_ck  check (bagagem_despachada in ('incluida','nao_incluida','nao_informada')),
  constraint ofertas_invalido_ck check (valido or motivo_invalido is not null)
);

create index ofertas_rota_ida_idx    on voos.ofertas (rota, data_ida, preco_total);
create index ofertas_tempo_idx       on voos.ofertas (criado_em desc);
create index ofertas_barato_idx      on voos.ofertas (preco_total, criado_em desc);
create index ofertas_busca_idx       on voos.ofertas (busca_id);
create index ofertas_validas_idx     on voos.ofertas (rota, noites, bilhetes, preco_total) where valido;
create index ofertas_confirmadas_idx on voos.ofertas (rota, data_ida, criado_em desc) where confirmada and valido;
-- impede a mesma oferta duas vezes na MESMA busca; entre buscas a repetição é o histórico
create unique index ofertas_dedupe_idx on voos.ofertas
  (busca_id, rota, data_ida, coalesce(data_volta,'1900-01-01'), bilhetes,
   coalesce(escalas,-1), coalesce(array_to_string(cias,','),''), preco_total);

-- ===========================================================================
-- voos.painel_tokens — token do painel, fora da planilha de tokens compartilhada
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
-- Views
-- ===========================================================================

-- 1. mínimo por rota + duração + tipo de bilhete + dia, só ofertas válidas
create view voos.v_min_diario as
select rota,
       noites,
       bilhetes,
       (criado_em at time zone 'America/Sao_Paulo')::date as dia,
       min(preco_total) as preco_min
from voos.ofertas
where valido
group by 1,2,3,4;

-- 2. referências do veredito, por combinação comparável.
--    min_hist_anterior e media_7d EXCLUEM o dia de hoje de propósito:
--    a oferta não pode ser comparada consigo mesma.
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

-- 3. dias de histórico POR ROTA: é o que o veredito exige >= 14
create view voos.v_historico_rota as
select rota,
       count(distinct (criado_em at time zone 'America/Sao_Paulo')::date) as dias_de_historico,
       min(criado_em) as primeira_coleta,
       max(criado_em) as ultima_coleta
from voos.ofertas
where valido
group by 1;

-- 4. faixa típica do Google mais recente por rota
create view voos.v_tipico_rota as
select distinct on (rota)
       rota, tipico_min, tipico_max, criado_em
from voos.ofertas
where valido and tipico_min is not null
order by rota, criado_em desc;

-- 5. cota SerpApi do mês. Limite do plano Free: 250. Trava operacional: 225 (90%).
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

-- 6. execuções por dia: base do aviso diário e do alerta de coletor parado
create view voos.v_execucoes_dia as
select (buscado_em at time zone 'America/Sao_Paulo')::date as dia,
       fonte, modo, status,
       count(*) as n,
       count(*) filter (where retry) as n_retry
from voos.buscas
group by 1,2,3,4;

commit;

-- O token do painel é inserido por você, não por esta migração, para não
-- deixar segredo em arquivo versionado:
--   insert into voos.painel_tokens (servico, segredo, valido_ate)
--   values ('voos_italia_painel', '<segredo>', now() + interval '180 days');

-- Conferência depois de rodar:
--   select table_name from information_schema.tables where table_schema='voos';  -- 3 tabelas + 6 views
--   select indexname from pg_indexes where schemaname='voos' order by 1;         -- 13 índices + 3 PK
