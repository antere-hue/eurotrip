-- migracao_v16.sql — coluna recebe_formulario em voos.destinatarios (01/01/2027). APLICADA em 01/01/2027.
-- Era para o resumo das 7h ir sem o link de escrita do formulário a quem não tivesse a marca. O Rodrigo decidiu, no
-- mesmo dia, que todos os que recebem o resumo recebem o link. Nenhum workflow lê esta coluna hoje.
begin;
alter table voos.destinatarios add column recebe_formulario boolean not null default false;
update voos.destinatarios set recebe_formulario = true where recebe_resumo;
commit;
