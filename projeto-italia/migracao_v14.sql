-- migracao_v14.sql — novas regras de 14/12/2026 (plano em projeto-italia/PLANO-V14.md)
--
-- SÓ ACRESCENTA. Nenhuma linha de voos.buscas ou voos.ofertas é apagada ou tem preço alterado.
-- As 7 views da v7 continuam existindo, iguais, para o W1/W2/W3 atuais seguirem funcionando
-- até a troca. Tudo numa transação: ou entra inteiro, ou nada muda.
--
-- Não há segredo nem dado pessoal aqui. Token e telefones continuam fora do repositório.
-- Sem cifrão seguido de aspa, & ou dígito: o nó Postgres do n8n passa a consulta por um replace do JavaScript.

begin;

-- ===========================================================================
-- 1. Registro de fontes (item 5). Plugar uma fonte nova = 1 linha aqui + 1
--    adaptador em workflows/src/v14/fontes.js. Só entra fonte de custo zero.
-- ===========================================================================
create table voos.fontes (
  id                    text        primary key,          -- o mesmo texto de voos.buscas.fonte
  provedor              text        not null,             -- a cota é contada por provedor
  descricao             text        not null,
  custo_zero            boolean     not null,
  ativo                 boolean     not null default false,
  limite_mensal_gratis  integer,                          -- nulo = a fonte não publica limite mensal
  teto_interno_mes      integer     not null,             -- o que o monitor se permite gastar
  aviso_pct             numeric(4,2) not null default 0.80,
  trava_pct             numeric(4,2) not null default 1.00,
  ao_estourar           text        not null,             -- o que a fonte faz quando a cota acaba
  onde_esta_a_trava     text        not null,
  motivo_inativa        text,
  constraint fontes_custo_zero_ck check (custo_zero or not ativo),   -- fonte paga nunca fica ativa
  constraint fontes_pct_ck check (aviso_pct > 0 and aviso_pct <= trava_pct and trava_pct <= 1)
);

insert into voos.fontes values
 ('serpapi_flights',  'serpapi',     'Google Voos detalhado (SerpApi google_flights)', true, true,
   250, 225, 0.80, 0.90,
   'Plano Free: a SerpApi recusa a busca quando o mês acaba; não há cobrança de excedente no plano Free',
   'Trava do W1 em 225 buscas (90%), lida pela Account API, com a v_cota_fontes_mes como plano B', null),
 ('serpapi_calendar', 'serpapi',     'Google Voos calendário (SerpApi google_flights_calendar)', true, true,
   250, 225, 0.80, 0.90,
   'Mesma conta e mesma cota do serpapi_flights',
   'A mesma trava: a cota é somada por provedor', null),
 ('aviasales_dates',  'travelpayouts','Aviasales Data API prices_for_dates (cache de 48h)', true, true,
   null, 6000, 0.80, 1.00,
   'API gratuita com token; sem cota mensal publicada, limite de 600 requisições por minuto (resposta 429, sem cobrança)',
   'Teto interno de 6.000 chamadas/mês no W1 (uso previsto ~4.400): aviso em 80%, parada em 100%', null),
 ('bcb_ptax',         'bcb',         'Banco Central do Brasil, PTAX (Olinda, dados abertos)', true, true,
   null, 200, 0.80, 1.00,
   'API pública sem chave e sem cadastro; não existe cobrança',
   'Teto interno de 200 chamadas/mês (uso previsto ~60)', null),
 ('amadeus_teste',    'amadeus',     'Amadeus Self-Service, ambiente de teste', true, false,
   null, 0, 0.80, 1.00,
   'Portal encerrado', 'Inativa', 'Portal Amadeus for Developers (Self-Service) encerrado em 17/07/2026, ambiente de teste incluído'),
 ('duffel',           'duffel',      'Duffel Flights API', false, false,
   null, 0, 0.80, 1.00,
   'Cobra por busca acima da proporção busca/emissão', 'Inativa', 'Custo por busca: viola a regra de custo zero');

alter table voos.buscas drop constraint buscas_fonte_ck;
alter table voos.buscas add  constraint buscas_fonte_fk foreign key (fonte) references voos.fontes(id);
alter table voos.buscas drop constraint buscas_modo_ck;
alter table voos.buscas add  constraint buscas_modo_ck  check (modo in ('calendario','detalhe','varredura','cambio'));
alter table voos.buscas drop constraint buscas_perna_ck;
alter table voos.buscas add  constraint buscas_perna_ck check (perna in ('rt','ida','volta','na'));

-- ===========================================================================
-- 2. Câmbio do dia (item 6). PTAX de venda, boletim de fechamento.
--    Fim de semana e feriado usam o último boletim, dito em boletim_de.
-- ===========================================================================
create table voos.cambio_diario (
  dia           date          not null,       -- dia da coleta, fuso de São Paulo
  moeda         text          not null,       -- USD | EUR
  cotacao_venda numeric(10,4) not null,       -- R$ por 1 unidade da moeda
  boletim_de    date          not null,       -- data do boletim usado
  fonte         text          not null default 'bcb_ptax' references voos.fontes(id),
  coletado_em   timestamptz   not null default now(),
  primary key (dia, moeda),
  constraint cambio_moeda_ck check (moeda in ('USD','EUR')),
  constraint cambio_valor_ck check (cotacao_venda > 0)
);

-- ===========================================================================
-- 3. Novas colunas em voos.ofertas (itens 2, 3, 5 e 6)
-- ===========================================================================
alter table voos.ofertas
  add column coletado_em             timestamptz,
  add column fonte                   text references voos.fontes(id),
  add column aeroporto_ida_origem    text,
  add column aeroporto_ida_destino   text,
  add column aeroporto_volta_origem  text,
  add column aeroporto_volta_destino text,
  add column confirmacao             text,
  add column retorno_separado        boolean not null default false,
  add column conexao_separada_min    integer,
  add column usd_brl                 numeric(10,4),
  add column eur_brl                 numeric(10,4),
  add column cambio_status           text,
  add column formato_versao          smallint not null default 14;

-- Backfill do histórico: carimbo, fonte, aeroportos exatos e câmbio sinalizado.
update voos.ofertas o set
  coletado_em   = coalesce(o.encontrado_em, o.criado_em),
  fonte         = b.fonte,
  confirmacao   = case when o.confirmada then 'detalhe' else 'vitrine' end,
  cambio_status = 'retroativo_nulo',
  formato_versao = 13
from voos.buscas b
where b.id = o.busca_id;

-- Aeroportos a partir da rota gravada. As rotas sempre foram por código de aeroporto (5.5).
update voos.ofertas set
  aeroporto_ida_origem    = case when perna in ('rt','ida') then split_part(rota, '→', 1) end,
  aeroporto_ida_destino   = case when perna in ('rt','ida') then left(split_part(replace(rota, '⇄', '→'), '→', 2), 3) end,
  aeroporto_volta_origem  = case
                              when rota = 'GRU⇄FCO' then 'FCO'
                              when perna = 'rt'    then split_part(split_part(rota, ' / ', 2), '→', 1)
                              when perna = 'volta' then split_part(rota, '→', 1) end,
  aeroporto_volta_destino = case when perna in ('rt','volta') then 'GRU' end
where formato_versao = 13;
update voos.ofertas set aeroporto_ida_origem = 'GRU' where rota = 'GRU⇄FCO' and formato_versao = 13;

alter table voos.ofertas alter column coletado_em set not null;
alter table voos.ofertas alter column coletado_em set default now();
alter table voos.ofertas alter column confirmacao set not null;
alter table voos.ofertas alter column confirmacao set default 'vitrine';
alter table voos.ofertas alter column cambio_status set not null;
alter table voos.ofertas alter column cambio_status set default 'pendente';

alter table voos.ofertas add constraint ofertas_confirmacao_ck  check (confirmacao in ('vitrine','detalhe','checkout'));
alter table voos.ofertas add constraint ofertas_cambio_status_ck check (cambio_status in ('ok','boletim_anterior','retroativo_nulo','pendente','falhou'));
alter table voos.ofertas add constraint ofertas_aero_sp_ck check (aeroporto_ida_origem is null or aeroporto_ida_origem in ('GRU','VCP','CGH'));
alter table voos.ofertas add constraint ofertas_aero_volta_sp_ck check (aeroporto_volta_destino is null or aeroporto_volta_destino in ('GRU','VCP','CGH'));
alter table voos.ofertas add constraint ofertas_aero_iata_ck check (
  coalesce(aeroporto_ida_origem,'AAA') similar to '[A-Z]{3}' and coalesce(aeroporto_ida_destino,'AAA') similar to '[A-Z]{3}' and
  coalesce(aeroporto_volta_origem,'AAA') similar to '[A-Z]{3}' and coalesce(aeroporto_volta_destino,'AAA') similar to '[A-Z]{3}');

-- 3b. Enquanto o W1 grava no formato da v13, um gatilho completa os campos novos na inserção:
--     fonte pela busca, confirmação pela coluna antiga, aeroportos pela rota e câmbio do dia, se já houver.
create function voos.ofertas_completar() returns trigger language plpgsql as $f$
declare v_dia date := (coalesce(new.coletado_em, new.encontrado_em, now()) at time zone 'America/Sao_Paulo')::date;
        v_anterior boolean;
begin
  new.coletado_em := coalesce(new.coletado_em, new.encontrado_em, now());
  if new.fonte is null then select b.fonte into new.fonte from voos.buscas b where b.id = new.busca_id; end if;
  if new.confirmacao is null or (new.confirmacao = 'vitrine' and new.confirmada) then
    new.confirmacao := case when new.confirmada then 'detalhe' else 'vitrine' end;
  end if;
  if new.aeroporto_ida_origem is null and new.aeroporto_volta_destino is null then
    if new.rota = 'GRU⇄FCO' then
      new.aeroporto_ida_origem := 'GRU'; new.aeroporto_ida_destino := 'FCO'; new.aeroporto_volta_origem := 'FCO'; new.aeroporto_volta_destino := 'GRU';
    elsif new.perna = 'volta' then
      new.aeroporto_volta_origem := split_part(new.rota, '→', 1); new.aeroporto_volta_destino := split_part(new.rota, '→', 2);
    else
      new.aeroporto_ida_origem := split_part(split_part(new.rota, ' / ', 1), '→', 1);
      new.aeroporto_ida_destino := split_part(split_part(new.rota, ' / ', 1), '→', 2);
      if new.perna = 'rt' then
        new.aeroporto_volta_origem := split_part(split_part(new.rota, ' / ', 2), '→', 1);
        new.aeroporto_volta_destino := split_part(split_part(new.rota, ' / ', 2), '→', 2);
      end if;
    end if;
  end if;
  if new.usd_brl is null and new.eur_brl is null then
    select max(cotacao_venda) filter (where moeda = 'USD'), max(cotacao_venda) filter (where moeda = 'EUR'),
           bool_or(c.boletim_de <> v_dia)
      into new.usd_brl, new.eur_brl, v_anterior
      from voos.cambio_diario c where c.dia = v_dia;
    new.cambio_status := case when new.usd_brl is null or new.eur_brl is null then 'pendente'
                              when v_anterior then 'boletim_anterior' else 'ok' end;
  end if;
  return new;
end $f$;
create trigger ofertas_completar_trg before insert on voos.ofertas for each row execute function voos.ofertas_completar();

create index ofertas_coletado_idx on voos.ofertas (rota, coletado_em desc) where valido and perna = 'rt';
create index ofertas_mapa_idx     on voos.ofertas (data_ida, noites, preco_total) where valido and perna = 'rt';

-- ===========================================================================
-- 4. Confirmação por simulação de compra (item 2). Só uma linha daqui gera 🟢.
-- ===========================================================================
create table voos.confirmacoes (
  id                      bigserial   primary key,
  oferta_id               bigint      references voos.ofertas(id),
  rota                    text        not null,
  data_ida                date        not null,
  data_volta              date        not null,
  aeroporto_ida_origem    text        not null check (aeroporto_ida_origem in ('GRU','VCP','CGH')),
  aeroporto_ida_destino   text        not null check (aeroporto_ida_destino similar to '[A-Z]{3}'),
  aeroporto_volta_origem  text        not null check (aeroporto_volta_origem similar to '[A-Z]{3}'),
  aeroporto_volta_destino text        not null check (aeroporto_volta_destino in ('GRU','VCP','CGH')),
  bilhetes                smallint    not null default 1 check (bilhetes in (1,2)),
  retorno_separado        boolean     not null default false,
  conexao_separada_min    integer,
  passageiros             smallint    not null check (passageiros = 2),
  inclui_taxas            boolean     not null check (inclui_taxas),
  bagagem_23kg_pp         boolean     not null check (bagagem_23kg_pp),
  preco_total             numeric(10,2) not null check (preco_total > 0),
  onde                    text        not null,          -- companhia ou agência
  coletado_em             timestamptz not null,          -- hora da tela de pagamento
  registrado_em           timestamptz not null default now(),
  observacao              text
);

-- ===========================================================================
-- 5. Âncoras (item 10). As 12 fixas começam com o histórico já coletado.
-- ===========================================================================
create table voos.ancoras (
  id        serial      primary key,
  rota      text        not null,
  data_ida  date        not null check (data_ida between '2027-10-01' and '2027-10-21'),
  noites    smallint    not null check (noites between 9 and 11),
  tipo      text        not null check (tipo in ('fixa','promovida')),
  desde     date        not null,     -- o histórico da âncora conta a partir daqui
  ativa     boolean     not null default true,
  motivo    text,
  criada_em timestamptz not null default now()
);
create unique index ancoras_ativa_idx on voos.ancoras (rota, data_ida, noites) where ativa;

insert into voos.ancoras (rota, data_ida, noites, tipo, desde, motivo)
select r, d, 10, 'fixa', date '2026-12-03', 'âncora inicial: início, meio e fim da janela'
from unnest(array['GRU⇄FCO','GRU→FCO / NAP→GRU','GRU→FCO / BRI→GRU','GRU→FCO / BDS→GRU']) r,
     unnest(array[date '2027-10-01', date '2027-10-11', date '2027-10-21']) d;

-- ===========================================================================
-- 6. Range de coleta (item 10). Uma linha só, presa aos limites duros.
-- ===========================================================================
create table voos.config_range (
  id            smallint    primary key default 1 check (id = 1),
  ida_de        date        not null default '2027-10-01',
  ida_ate       date        not null default '2027-10-21',
  noites_min    smallint    not null default 9,
  noites_max    smallint    not null default 11,
  atualizado_em timestamptz not null default now(),
  constraint range_limites_ck check (
    ida_de  >= '2027-10-01' and ida_ate <= '2027-10-21' and ida_de <= ida_ate and
    noites_min >= 9 and noites_max <= 11 and noites_min <= noites_max)
);
insert into voos.config_range default values;

-- ===========================================================================
-- 7. Acessos ao painel (item 9). Nunca guarda o token.
-- ===========================================================================
create table voos.painel_acessos (
  id             bigserial   primary key,
  acessado_em    timestamptz not null default now(),
  aba            text,
  resultado      text        not null check (resultado in ('ok','negado')),
  motivo_interno text,                       -- sem_token | errado | vencido | sem_token_cadastrado
  ip_hash        text,                       -- sha256 truncado, nunca o IP
  agente         text                        -- user-agent cortado em 80 caracteres
);
create index painel_acessos_tempo_idx on voos.painel_acessos (acessado_em desc);

-- ===========================================================================
-- 8. Custos fora da passagem (item 4). Padrões; o painel deixa editar na tela.
-- ===========================================================================
create table voos.custos_roteiro (
  id          serial      primary key,
  roteiro     text        not null check (roteiro in ('roma_sul','roma_veneza_florenca')),
  item        text        not null,
  aeroporto   text,                          -- roma_sul: aeroporto de volta a que o item se aplica
  valor_eur_2 numeric(10,2) not null check (valor_eur_2 >= 0),   -- para 2 pessoas, em euros
  fonte_valor text        not null,
  atualizado_em timestamptz not null default now()
);
insert into voos.custos_roteiro (roteiro, item, aeroporto, valor_eur_2, fonte_valor) values
 ('roma_veneza_florenca', 'Trem Roma → Florença',  null, 80,  'estimativa inicial, a conferir na Trenitalia/Italo'),
 ('roma_veneza_florenca', 'Trem Florença → Veneza', null, 70,  'estimativa inicial, a conferir na Trenitalia/Italo'),
 ('roma_veneza_florenca', 'Trem Veneza → Roma',     null, 110, 'estimativa inicial, a conferir na Trenitalia/Italo'),
 ('roma_sul', 'Deslocamento até o aeroporto de volta', 'FCO', 0,   'volta por Roma: sem deslocamento extra'),
 ('roma_sul', 'Deslocamento até o aeroporto de volta', 'NAP', 60,  'estimativa inicial, a conferir'),
 ('roma_sul', 'Deslocamento até o aeroporto de volta', 'BRI', 110, 'estimativa inicial, a conferir'),
 ('roma_sul', 'Deslocamento até o aeroporto de volta', 'BDS', 120, 'estimativa inicial, a conferir');

-- ===========================================================================
-- 9. Views novas. As 7 antigas ficam como estão.
-- ===========================================================================

-- 9.1 mínimo diário por rota, só nas âncoras ativas e só a partir do "desde" de cada uma
create view voos.v_hist_ancora_diario as
select o.rota,
       (o.coletado_em at time zone 'America/Sao_Paulo')::date as dia,
       min(o.preco_total) as preco_min
from voos.ofertas o
join voos.ancoras a
  on a.ativa and a.rota = o.rota and a.data_ida = o.data_ida and a.noites = o.noites
 and (o.coletado_em at time zone 'America/Sao_Paulo')::date >= a.desde
where o.valido and o.perna = 'rt'
group by 1,2;

-- 9.2 estatística do veredito (item 1): mediana, P25, mínimo e dias, sem o dia de hoje
create view voos.v_estatisticas_rota as
with h as (
  select * from voos.v_hist_ancora_diario
  where dia < (now() at time zone 'America/Sao_Paulo')::date
)
select r.rota,
       percentile_cont(0.5)  within group (order by h.preco_min) as mediana,
       percentile_cont(0.25) within group (order by h.preco_min) as p25,
       min(h.preco_min)                                          as minimo_ancoras,
       (select min(preco_total) from voos.ofertas x
         where x.valido and x.perna = 'rt' and x.rota = r.rota)  as menor_ja_visto,
       count(h.dia)                                              as dias_historico_valido
from (select distinct rota from voos.ancoras where ativa) r
left join h on h.rota = r.rota
group by r.rota;

-- 9.3 saúde por fonte nos últimos 7 dias (item 5). sem_tarifa é resposta válida, não falha.
create view voos.v_fontes_saude_7d as
select f.id as fonte,
       count(b.id)                                         as chamadas,
       count(b.id) filter (where b.status in ('ok','sem_tarifa')) as sucesso,
       count(b.id) filter (where b.status = 'erro')        as falha,
       round(100.0 * count(b.id) filter (where b.status in ('ok','sem_tarifa')) / nullif(count(b.id),0), 1) as taxa_sucesso_pct,
       max(b.buscado_em) filter (where b.status in ('ok','sem_tarifa')) as ultimo_sucesso
from voos.fontes f
left join voos.buscas b on b.fonte = f.id and b.buscado_em >= now() - interval '7 days'
where f.ativo
group by f.id;

-- 9.4 coletas seguidas com falha, por fonte. Uma coleta = as chamadas da fonte na mesma hora;
--     ela falha quando nenhuma chamada respondeu (ok ou sem_tarifa).
create view voos.v_fontes_falhas_seguidas as
with coletas as (
  select fonte, date_trunc('hour', buscado_em) as hora,
         bool_or(status in ('ok','sem_tarifa')) as respondeu
  from voos.buscas group by 1,2
), ultima_boa as (
  select fonte, max(hora) filter (where respondeu) as hora_boa from coletas group by 1
)
select f.id as fonte,
       count(c.hora) filter (where not c.respondeu and (u.hora_boa is null or c.hora > u.hora_boa)) as falhas_seguidas,
       u.hora_boa as ultima_coleta_boa,
       count(c.hora) filter (where not c.respondeu and (u.hora_boa is null or c.hora > u.hora_boa)) >= 3 as desatualizada
from voos.fontes f
left join ultima_boa u on u.fonte = f.id
left join coletas c on c.fonte = f.id
where f.ativo
group by f.id, u.hora_boa;

-- 9.5 cota do mês por provedor (item 5). SerpApi: o W1 continua preferindo a Account API.
create view voos.v_cota_fontes_mes as
select f.provedor,
       min(f.limite_mensal_gratis) as limite_mensal_gratis,
       min(f.teto_interno_mes)     as teto_interno_mes,
       coalesce(sum(case when b.id is null then 0 when f.provedor = 'serpapi' then b.cota_consumida else 1 end), 0) as usadas,
       round(100.0 * coalesce(sum(case when b.id is null then 0 when f.provedor = 'serpapi' then b.cota_consumida else 1 end), 0)
             / nullif(min(f.teto_interno_mes),0), 1) as pct_do_teto,
       coalesce(sum(case when b.id is null then 0 when f.provedor = 'serpapi' then b.cota_consumida else 1 end), 0)
         >= min(f.aviso_pct * coalesce(f.limite_mensal_gratis, f.teto_interno_mes)) as aviso_80,
       coalesce(sum(case when b.id is null then 0 when f.provedor = 'serpapi' then b.cota_consumida else 1 end), 0)
         >= min(f.teto_interno_mes) as travado
from voos.fontes f
left join voos.buscas b
  on b.fonte = f.id
 and date_trunc('month', b.buscado_em at time zone 'America/Sao_Paulo')
   = date_trunc('month', now() at time zone 'America/Sao_Paulo')
where f.ativo
group by f.provedor;

-- 9.6 mapa de calor (item 10): menor preço válido por saída × noites nos últimos 7 dias, com o detalhe
create view voos.v_mapa_calor as
select distinct on (o.data_ida, o.noites)
       o.data_ida, o.noites, o.preco_total, o.rota, o.aeroporto_volta_origem, o.cias, o.escalas,
       o.bilhetes, o.retorno_separado, o.confirmacao, o.fonte, o.coletado_em,
       exists (select 1 from voos.ancoras a where a.ativa and a.rota = o.rota
                 and a.data_ida = o.data_ida and a.noites = o.noites) as eh_ancora
from voos.ofertas o
where o.valido and o.perna = 'rt' and o.coletado_em >= now() - interval '7 days'
order by o.data_ida, o.noites, o.preco_total, o.coletado_em desc;

-- 9.7 variação em 24h do melhor preço de cada rota nas âncoras (itens 7 e 10)
create view voos.v_variacao_24h as
with base as (
  select o.rota, o.preco_total, o.coletado_em
  from voos.ofertas o
  join voos.ancoras a on a.ativa and a.rota = o.rota and a.data_ida = o.data_ida and a.noites = o.noites
  where o.valido and o.perna = 'rt' and o.coletado_em >= now() - interval '48 hours'
)
select rota,
       min(preco_total) filter (where coletado_em >= now() - interval '24 hours') as melhor_24h,
       min(preco_total) filter (where coletado_em <  now() - interval '24 hours') as melhor_24h_antes,
       round(100.0 * (min(preco_total) filter (where coletado_em >= now() - interval '24 hours')
                    - min(preco_total) filter (where coletado_em <  now() - interval '24 hours'))
             / nullif(min(preco_total) filter (where coletado_em < now() - interval '24 hours'), 0), 1) as variacao_pct
from base group by rota;

-- 9.8 acessos ao painel nos últimos 7 dias (item 9)
create view voos.v_painel_acessos_7d as
select (acessado_em at time zone 'America/Sao_Paulo')::date as dia, resultado, count(*) as n
from voos.painel_acessos
where acessado_em >= now() - interval '7 days'
group by 1,2;

commit;
