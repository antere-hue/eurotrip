// v14/config.js — o objeto que a lógica v14 recebe: config.js da v13 + config_extra.js (as regras de 14/12/2026).
const CONFIG_V14 = Object.assign({}, require('../config.js'), require('./config_extra.js'));
module.exports = CONFIG_V14;
