'use strict';
const handler=require('./index');
module.exports=(req,res)=>{req.centralRoute='exams';return handler(req,res);};
