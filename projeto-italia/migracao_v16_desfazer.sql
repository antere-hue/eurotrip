-- migracao_v16_desfazer.sql — pode rodar a qualquer momento: nenhum workflow lê a coluna.
alter table voos.destinatarios drop column recebe_formulario;
