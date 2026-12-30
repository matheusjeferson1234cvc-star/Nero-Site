'use strict';

// Compartilhado pela API principal e pela instalação independente de recrutamento.
const api='https://discord.com/api/v10';
const snowflake=id=>/^\d{15,25}$/.test(String(id));
function imageUrl(type,id,hash){
 if(!snowflake(id)||!/^(?:a_)?[a-f0-9]{32}$/i.test(hash))return undefined;
 return 'https://cdn.discordapp.com/'+type+'/'+id+'/'+hash+'.png?size=128';
}
async function discord(path,method,body,timeout=7000){
 const headers={Authorization:'Bot '+process.env.DISCORD_BOT_TOKEN};
 if(body&&!(body instanceof FormData)){
  headers['Content-Type']='application/json';
  body=JSON.stringify(body);
 }
 const response=await fetch(api+path,{method,headers,body,signal:AbortSignal.timeout(timeout)});
 if(!response.ok)throw Object.assign(Error('Discord '+response.status),{status:response.status});
 return response;
}

async function sendPrivate({guildId,userId,card,fallback,content,member}){
 if(!process.env.DISCORD_BOT_TOKEN||!snowflake(userId)||!snowflake(guildId))throw Error('Destinatário inválido');
 const dm=await (await discord('/users/@me/channels','POST',{recipient_id:userId})).json();
 if(!snowflake(dm.id))throw Error('Canal privado indisponível');
 const path='/channels/'+dm.id+'/messages';
 const noMentions={allowed_mentions:{parse:[]}};
 let form;
 try{
  const {render}=require('./dm-image');
  const guild=await discord('/guilds/'+guildId,'GET',undefined,1500).then(r=>r.json()).catch(()=>null);
  const person=member?.user||dm.recipients?.find(u=>u.id===userId);
  const png=await render({
   ...card,name:member?.nick||person?.global_name||person?.username||card.name||userId,
   guild:guild?.name||'Servidor '+guildId,
   avatar:imageUrl('avatars',userId,person?.avatar),
   icon:imageUrl('icons',guildId,guild?.icon)
  });
  const filename='nero.png';
  const payload={...noMentions,content,attachments:[{id:0,filename,description:card.title+' • '+card.status}]};
  const body=new FormData();
  body.set('payload_json',JSON.stringify(payload));
  body.set('files[0]',new Blob([png],{type:'image/png'}),filename);
  form=body;
 }catch{
  console.warn('[Nero PV] Imagem indisponível. Usando a mensagem em texto.');
 }
 if(form){
  try{
   await discord(path,'POST',form);
   return;
  }catch(error){
   // Nunca reenviar se a entrega for incerta, limitada ou bloqueada.
   if(![400,413].includes(error.status))throw error;
  }
 }
 await discord(path,'POST',{...fallback,...noMentions});
}

module.exports={sendPrivate};
