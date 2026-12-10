'use strict';
// Rota explícita para ambientes que executam handlers por arquivo.
const handler = require('./index.js');
module.exports = (req, res) => {
  req.centralRoute = 'bot-sync';
  return handler(req, res);
};
