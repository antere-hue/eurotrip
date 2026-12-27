-- prova_v14d_semente.sql — 24 dias de coleta sintética, SÓ para um Postgres local descartável (nunca em produção).
-- Usada antes e depois da migracao_v14d.sql: 10 dias em todos os dias, 9 dias em 15 deles, 12 dias em 3, e as rotas do
-- Sul em 2 bilhetes. O preço muda por dia, saída, duração e rota, sempre do mesmo jeito.
insert into voos.buscas (fonte, modo, rota, perna, buscado_em, periodo, status, intervalo_pedido, datas_recebidas, requisicao)
select 'serpapi_calendar', 'calendario', 'GRU⇄FCO', 'rt', date_trunc('day', now()) - make_interval(days => k) + interval '6 hours', 'madrugada', 'ok',
       daterange('2027-10-01', '2027-10-21', '[]'), 21, jsonb_build_object('round_trip_days', d::text)
from generate_series(0, 23) k, unnest(array[9, 10, 12]) d
where d = 10 or (d = 9 and k < 15) or (d = 12 and k < 3);
insert into voos.ofertas (busca_id, rota, perna, data_ida, data_volta, noites, bilhetes, preco_total, preco_pp, cias, escalas, coletado_em, criado_em)
select b.id, 'GRU⇄FCO', 'rt', d.d, d.d + n.n, n.n, 1, p.p, p.p / 2, array['Companhia Ficticia A'], 1, b.buscado_em, b.buscado_em
from voos.buscas b
cross join lateral (select (b.requisicao->>'round_trip_days')::int as n) n
cross join lateral (select g::date as d from generate_series('2027-10-01'::date, '2027-10-21'::date, '1 day') g) d
cross join lateral (select 10400 + 40 * ((extract(day from b.buscado_em)::int * 7 + extract(day from d.d)::int * 3) % 25)
                         + case n.n when 12 then -900 when 9 then 300 else 0 end as p) p;
insert into voos.ofertas (busca_id, rota, perna, data_ida, data_volta, noites, bilhetes, preco_total, preco_pp, cias, escalas, coletado_em, criado_em)
select b.id, 'GRU→FCO / ' || a.a || '→GRU', 'rt', d.d, d.d + n.n, n.n, 2, p.p, p.p / 2, array['Companhia Ficticia B'], 1, b.buscado_em, b.buscado_em
from voos.buscas b
cross join unnest(array['NAP', 'BRI', 'BDS']) with ordinality a(a, i)
cross join unnest(array[9, 10, 11, 13]) n(n)
cross join unnest(array['2027-10-01', '2027-10-07', '2027-10-11', '2027-10-21']::date[]) d(d)
cross join lateral (select 11800 + 200 * a.i + 50 * ((extract(day from b.buscado_em)::int + n.n) % 9) as p) p
where b.requisicao->>'round_trip_days' = '10' and extract(day from b.buscado_em)::int % 2 = 0;
insert into voos.confirmacoes (rota, data_ida, data_volta, aeroporto_ida_origem, aeroporto_ida_destino, aeroporto_volta_origem, aeroporto_volta_destino,
  passageiros, inclui_taxas, bagagem_23kg_pp, preco_total, onde, coletado_em, registrado_em)
select 'GRU⇄FCO', '2027-10-11', '2027-10-11'::date + n, 'GRU', 'FCO', 'FCO', 'GRU', 2, true, true, 9900, 'Companhia Ficticia A',
       date_trunc('hour', now()) - interval '30 minutes', date_trunc('hour', now()) - interval '30 minutes'
from unnest(array[10, 12, 18]) n;
