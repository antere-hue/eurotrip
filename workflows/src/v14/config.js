// v14/config.js — o objeto que a lógica v14 recebe: config.js da v13 + config_extra.js (regras de 14/12/2026) +
// config_dias.js (duração flexível) + config_pesquisa.js (página de pesquisa, para conferir a cota somada).
const CONFIG_V14 = Object.assign({}, require('../config.js'), require('./config_extra.js'), require('./config_dias.js'), require('./config_pesquisa.js'));
module.exports = CONFIG_V14;
