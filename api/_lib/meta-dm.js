'use strict';
const {sendPrivate}=require('../../recrutamento/lib/private-message');

// O painel do site e o painel do bot usam a mesma ficha, após a decisão persistida.
async function sendMetaDecision(guildId,row,status,reason){
 const approved=status==='approved';
 const fields=[
  ['Membro',row.display_name],['ID RP',row.rp_id],['Data da meta',row.day],
  ['Tipo de entrega',row.delivery_type||row.description],['Quantidade',row.quantity==null?null:Number(row.quantity).toLocaleString('pt-BR')],
  ['Responsável',row.reviewed_by],['Protocolo',row.id]
 ];
 if(!approved)fields.push(['Motivo da reprovação',reason]);
 const card={
  title:'Meta diária',status:approved?'Aprovada':'Reprovada',tone:approved?'green':'red',
  name:row.display_name,
  fields:fields.filter(([,v])=>v!=null&&v!=='').map(([label,v])=>[label,String(v)])
 };
 const embed={
  title:card.title+' • '+card.status,color:approved?0x22c55e:0xef4444,
  fields:card.fields.map(([name,value])=>({name,value:value.slice(0,1024)}))
 };
 const evidence=row.evidence_url;
 const hasEvidence=typeof evidence==='string'&&/^https:\/\/[^\s<>]+$/i.test(evidence)&&evidence.length<=1900;
 if(hasEvidence)embed.image={url:evidence};
 try{
  await sendPrivate({guildId,userId:row.user_id,card,fallback:{embeds:[embed]},
   content:hasEvidence?'Comprovante enviado: <'+evidence+'>':undefined});
  return true;
 }catch{return false}
}
module.exports={sendMetaDecision};
