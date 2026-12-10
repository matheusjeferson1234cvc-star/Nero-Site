'use strict';
// Rota explícita para a API de provas, compartilhada pelo servidor da Discloud.
const handler=require('./index.js');
module.exports=(req,res)=>{req.centralRoute='exams';return handler(req,res)};
