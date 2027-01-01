'use strict';
const orderId = /^ORD[A-Za-z0-9]{5,61}$/;
function request(row,email){
 const amount=(row.amount_cents/100).toFixed(2);
 return {type:'online',processing_mode:'automatic',external_reference:row.id,total_amount:amount,
  payer:{email:email||'test_payer@example.com',first_name:'APRO'},
  transactions:{payments:[{amount,payment_method:{id:'pix',type:'bank_transfer'}}]}};
}
function validate(order,row,expected,collector,verifiedTestCollector){
 const payments=order.transactions?.payments;
 const p=payments?.[0],method=p?.payment_method;
 const amount=(row.amount_cents/100).toFixed(2);
 // A Orders API também identifica a conta pelo user_id e pode omitir live_mode.
 const sandbox=order.live_mode===false||
  (order.live_mode===undefined&&Boolean(verifiedTestCollector)&&String(order.user_id)===verifiedTestCollector);
 if(!orderId.test(order.id)||!sandbox||order.external_reference!==row.id||
    (expected&&order.id!==expected)||(row.provider_id&&order.id!==row.provider_id)||
    order.total_amount!==amount||!Array.isArray(payments)||payments.length!==1||
    p?.amount!==amount||method?.id!=='pix'||method.type!=='bank_transfer'||
    (order.country_code!==undefined&&order.country_code!=='BRA')||
    [order.currency_id,p.currency_id].some(v=>v!==undefined&&v!=='BRL')){
  throw Object.assign(Error('Order incompatível com o Pix de teste.'),{public:true,status:409});
 }

 const recipients=[order.user_id,order.collector_id,p.collector_id].filter(id=>id!=null);
 if(collector&&(!recipients.length||recipients.some(id=>String(id)!==collector)))throw Object.assign(Error('Conta recebedora divergente.'),{public:true,status:409});
 const approved=order.status==='processed'&&p.status==='processed'&&p.status_detail==='accredited'&&
   order.total_paid_amount===amount&&(p.paid_amount===undefined||p.paid_amount===amount);
 const terminal=[order.status,p.status].find(x=>['expired','canceled','cancelled'].includes(x));
 const expiresAt=p.date_of_expiration||order.date_of_expiration||null;
 return {id:order.id,expiresAt,status:terminal?(terminal==='expired'?'expired':'cancelled'):approved?'approved':'pending',point_of_interaction:{transaction_data:method}};
}
module.exports={orderId,request,validate};
