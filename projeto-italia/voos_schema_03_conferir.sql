select current_database()                                                                                         as banco,
       (select count(*) from information_schema.tables  where table_schema='voos' and table_type='BASE TABLE')    as tabelas,
       (select count(*) from information_schema.views   where table_schema='voos')                                as views,
       (select count(*) from pg_indexes                 where schemaname  ='voos')                                as indices;

select table_name, table_type from information_schema.tables where table_schema='voos' order by 2,1;
select indexname from pg_indexes where schemaname='voos' order by 1;
