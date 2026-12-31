-- migracao_v14d.sql — duração flexível (seção 13 da especificação, decisões 50 a 57).
-- Só acrescenta ou alarga: nenhuma linha de voos.buscas, voos.ofertas ou voos.ancoras muda. O período continua 9 a 15 dias,
-- principal 10. Os workflows que estão no ar continuam funcionando, porque as views mantêm nome, colunas e resultado
-- enquanto a duração principal for 10. Rodar ANTES de gravar o W1, o W3, o W2 e o W6 novos.
-- Sem cifrão seguido de aspa, & ou crase: o nó Postgres do n8n passa a consulta por um replace do JavaScript.
begin;

-- 1. Travas no limite técnico (3 a 30 dias), o mesmo do workflows/src/v14/config_dias.js.
alter table voos.ancoras drop constraint ancoras_noites_check;
alter table voos.ancoras add constraint ancoras_noites_check check (noites between 3 and 30);
alter table voos.config_range add column dias_principal smallint not null default 10;
alter table voos.config_range drop constraint range_limites_ck;
alter table voos.config_range add constraint range_limites_ck check (
  ida_de >= '2027-10-01' and ida_ate <= '2027-10-21' and ida_de <= ida_ate and
  noites_min >= 3 and noites_max <= 30 and noites_min <= noites_max and
  dias_principal between noites_min and noites_max);

-- 2. Cada troca do período guarda o anterior e a hora, para poder voltar.
create table voos.config_range_historico (
  id             serial      primary key,
  ida_de         date        not null,
  ida_ate        date        not null,
  noites_min     smallint    not null,
  noites_max     smallint    not null,
  dias_principal smallint    not null,
  valeu_de       timestamptz not null,
  valeu_ate      timestamptz not null default now()
);
create function voos.config_range_guardar() returns trigger language plpgsql as $f$
begin
  insert into voos.config_range_historico (ida_de, ida_ate, noites_min, noites_max, dias_principal, valeu_de)
  values (old.ida_de, old.ida_ate, old.noites_min, old.noites_max, old.dias_principal, old.atualizado_em);
  return new;
end $f$;
create trigger config_range_guardar_trg after update on voos.config_range for each row
  when ((old.ida_de, old.ida_ate, old.noites_min, old.noites_max, old.dias_principal)
        is distinct from (new.ida_de, new.ida_ate, new.noites_min, new.noites_max, new.dias_principal))
  execute function voos.config_range_guardar();

-- 3. As âncoras de qualquer período: início, meio e fim da saída × a duração × as 4 rotas, mais as promovidas dessa
--    duração. As fixas contam desde a primeira coleta (desde nulo); a promovida continua começando do zero.
create function voos.ancoras_do_periodo(p_ida_de date, p_ida_ate date, p_dias integer)
returns table (rota text, data_ida date, noites smallint, desde date) language sql stable as $f$
  with fixas as (
    select distinct r.rota, d.data_ida
    from unnest(array['GRU⇄FCO', 'GRU→FCO / NAP→GRU', 'GRU→FCO / BRI→GRU', 'GRU→FCO / BDS→GRU']) as r(rota),
         unnest(array[p_ida_de, p_ida_de + ((p_ida_ate - p_ida_de) / 2), p_ida_ate]) as d(data_ida)
  )
  select f.rota, f.data_ida, p_dias::smallint, null::date from fixas f
  union all
  select a.rota, a.data_ida, a.noites, a.desde
  from voos.ancoras a
  where a.ativa and a.tipo = 'promovida' and a.noites = p_dias and a.data_ida between p_ida_de and p_ida_ate
    and not exists (select 1 from fixas f where f.rota = a.rota and f.data_ida = a.data_ida)
$f$;

create function voos.serie_do_periodo(p_ida_de date, p_ida_ate date, p_dias integer)
returns table (rota text, dia date, preco_min numeric) language sql stable as $f$
  select o.rota, (o.coletado_em at time zone 'America/Sao_Paulo')::date, min(o.preco_total)
  from voos.ofertas o
  join voos.ancoras_do_periodo(p_ida_de, p_ida_ate, p_dias) a
    on a.rota = o.rota and a.data_ida = o.data_ida and a.noites = o.noites
   and (a.desde is null or (o.coletado_em at time zone 'America/Sao_Paulo')::date >= a.desde)
  where o.valido and o.perna = 'rt'
  group by 1, 2
$f$;

create function voos.estatisticas_do_periodo(p_ida_de date, p_ida_ate date, p_dias integer)
returns table (rota text, mediana double precision, p25 double precision, minimo_ancoras numeric, menor_ja_visto numeric, dias_historico_valido bigint)
language sql stable as $f$
  select r.rota,
         percentile_cont(0.5)  within group (order by h.preco_min),
         percentile_cont(0.25) within group (order by h.preco_min),
         min(h.preco_min),
         (select min(x.preco_total) from voos.ofertas x
           where x.valido and x.perna = 'rt' and x.rota = r.rota and x.noites = p_dias and x.data_ida between p_ida_de and p_ida_ate),
         count(h.dia)
  from (select distinct a.rota from voos.ancoras_do_periodo(p_ida_de, p_ida_ate, p_dias) a) r
  left join voos.serie_do_periodo(p_ida_de, p_ida_ate, p_dias) h
    on h.rota = r.rota and h.dia < (now() at time zone 'America/Sao_Paulo')::date
  group by r.rota
$f$;

-- 4. As views do período salvo passam a usar as funções: só a duração principal, desde a primeira coleta.
create or replace view voos.v_hist_ancora_diario as
select s.rota, s.dia, s.preco_min
from voos.config_range c cross join lateral voos.serie_do_periodo(c.ida_de, c.ida_ate, c.dias_principal) s
where c.id = 1;

create or replace view voos.v_estatisticas_rota as
select e.rota, e.mediana, e.p25, e.minimo_ancoras, e.menor_ja_visto, e.dias_historico_valido
from voos.config_range c cross join lateral voos.estatisticas_do_periodo(c.ida_de, c.ida_ate, c.dias_principal) e
where c.id = 1;

create or replace view voos.v_variacao_24h as
with base as (
  select o.rota, o.preco_total, o.coletado_em
  from voos.config_range c
  cross join lateral voos.ancoras_do_periodo(c.ida_de, c.ida_ate, c.dias_principal) a
  join voos.ofertas o on o.rota = a.rota and o.data_ida = a.data_ida and o.noites = a.noites
  where c.id = 1 and o.valido and o.perna = 'rt' and o.coletado_em >= now() - interval '48 hours'
)
select rota,
       min(preco_total) filter (where coletado_em >= now() - interval '24 hours') as melhor_24h,
       min(preco_total) filter (where coletado_em <  now() - interval '24 hours') as melhor_24h_antes,
       round(100.0 * (min(preco_total) filter (where coletado_em >= now() - interval '24 hours')
                    - min(preco_total) filter (where coletado_em <  now() - interval '24 hours'))
             / nullif(min(preco_total) filter (where coletado_em < now() - interval '24 hours'), 0), 1) as variacao_pct
from base group by rota;

commit;
