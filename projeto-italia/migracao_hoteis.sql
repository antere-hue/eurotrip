-- migracao_hoteis.sql — pesquisa de hospedagem (pedido de 27/12/2026). Só acrescenta: 2 tabelas e 1 linha em voos.fontes.
-- Nada das passagens muda. A busca de hotel entra em voos.buscas com a fonte serpapi_hotels, para contar na mesma cota.
-- Sem cifrão seguido de aspa, & ou crase: o nó Postgres do n8n passa a consulta por um replace do JavaScript.
begin;

insert into voos.fontes (id, provedor, descricao, custo_zero, ativo, limite_mensal_gratis, teto_interno_mes, aviso_pct, trava_pct, ao_estourar, onde_esta_a_trava)
values ('serpapi_hotels', 'serpapi', 'Google Hotéis (SerpApi google_hotels)', true, true, 250, 225, 0.80, 0.90,
  'Mesma conta e mesma cota do serpapi_flights: a SerpApi recusa a busca, sem cobrança',
  'A mesma trava dos voos (25 buscas restantes), mais o limite de 1 busca de hotel por dia');

-- A faixa de cada cidade, em euros por noite para o quarto do casal. Muda pela página, com o token de escrita.
create table voos.hotel_faixas (
  cidade        text          primary key,
  preco_min     numeric(8,2)  not null default 0,
  preco_max     numeric(8,2)  not null default 100,
  nota_min      numeric(2,1)  not null default 4.0,
  atualizado_em timestamptz   not null default now(),
  constraint hotel_faixas_preco_ck check (preco_min >= 0 and preco_max > preco_min and preco_max <= 5000),
  constraint hotel_faixas_nota_ck  check (nota_min between 0 and 5)
);
insert into voos.hotel_faixas (cidade) values
 ('Roma'), ('Nápoles'), ('Sorrento'), ('Matera'), ('Polignano a Mare'), ('Veneza'), ('Florença');

-- Todo hotel visto em toda busca. Só recebe insert: nenhuma busca apaga nem altera a anterior.
create table voos.hotel_precos (
  id              bigserial     primary key,
  busca_id        bigint        not null references voos.buscas(id),
  coletado_em     timestamptz   not null default now(),
  cidade          text          not null references voos.hotel_faixas(cidade),
  check_in        date          not null,
  check_out       date          not null,
  noites          smallint      generated always as (check_out - check_in) stored,
  adultos         smallint      not null default 2,
  chave           text          not null,           -- property_token do Google, ou o nome em minúsculas
  hotel           text          not null,
  tipo            text,
  classe          smallint,
  nota            numeric(2,1),                     -- escala do Google, até 5
  avaliacoes      integer,
  diaria          numeric(10,2) not null,
  total           numeric(10,2) not null,
  moeda           text          not null default 'EUR',
  cancelamento_gratis boolean   not null,           -- o pedido foi feito com esse filtro
  link            text,
  lat             numeric(9,6),
  lng             numeric(9,6),
  valido          boolean       not null,
  motivo_invalido text,
  constraint hotel_precos_datas_ck  check (check_out > check_in),
  constraint hotel_precos_motivo_ck check (valido = (motivo_invalido is null))
);
create index hotel_precos_estadia_ix on voos.hotel_precos (cidade, check_in, check_out, coletado_em desc);
create index hotel_precos_busca_ix   on voos.hotel_precos (busca_id);

commit;
