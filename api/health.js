'use strict';
// Rota explícita para ambientes que executam handlers por arquivo.
const handler = require('./index.js');
module.exports = (req, res) => {
  req.centralRoute = 'health';
  return handler(req, res);
};
