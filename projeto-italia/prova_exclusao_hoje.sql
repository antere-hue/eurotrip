-- Prova, em Postgres descartável, de que v_referencias exclui o dia de hoje de min_hist_anterior e media_7d
-- (seções 3.4 e 6 da especificação v9). Rodar DEPOIS do voos_schema.sql, num banco de teste, nunca no db da raregoat.
-- Uso: psql -v ON_ERROR_STOP=1 -f voos_schema.sql -f prova_exclusao_hoje.sql
-- Esperado: hoje_fora_do_minimo = t, hoje_fora_da_media = t, ontem_e_anteontem_na_media = t.

begin;

insert into voos.buscas (id, fonte, modo, rota, perna, periodo, status)
values (1, 'serpapi_flights', 'detalhe', 'GRU⇄FCO', 'rt', 'manha', 'ok');

-- hoje (São Paulo): o mais barato de todos. Não pode virar o "mínimo anterior" nem entrar na média.
insert into voos.ofertas (busca_id, rota, perna, data_ida, noites, bilhetes, preco_total, preco_pp, regra_normalizacao, criado_em)
values (1, 'GRU⇄FCO', 'rt', '2027-10-05', 10, 1, 7000, 3500, 'nenhuma', now()),
-- ontem e 3 dias atrás: entram nos dois
       (1, 'GRU⇄FCO', 'rt', '2027-10-07', 10, 1, 9000, 4500, 'nenhuma', now() - interval '1 day'),
       (1, 'GRU⇄FCO', 'rt', '2027-10-09', 10, 1, 9600, 4800, 'nenhuma', now() - interval '3 days'),
-- 10 dias atrás: entra no mínimo histórico, fica fora da média de 7 dias
       (1, 'GRU⇄FCO', 'rt', '2027-10-11', 10, 1, 8800, 4400, 'nenhuma', now() - interval '10 days');

select min_hist_anterior,
       media_7d,
       min_hist_anterior = 8800                as hoje_fora_do_minimo,
       media_7d = 9300                         as hoje_fora_da_media,
       media_7d = (9000 + 9600) / 2.0          as ontem_e_anteontem_na_media
from voos.v_referencias
where rota = 'GRU⇄FCO' and noites = 10 and bilhetes = 1;

rollback;
