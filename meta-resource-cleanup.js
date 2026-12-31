'use strict';
// Bot-only compare-and-clear: never replace the full config supplied by a client.
const sid=x=>typeof x==='string'&&/^\d{15,25}$/.test(x);
function clearResource(current,{field,resourceId,channelId}={}){
 const config={...current};
 if(!sid(resourceId))return {invalid:true};
 if(['autoLogChannelId','resultChannelId','reviewChannelId'].includes(field)){
  if(config[field]!==resourceId)return {changed:false};
  config[field]=null;
 }else if(['participantRoles','reviewerRoles'].includes(field)){
  if(!Array.isArray(config[field])||!config[field].includes(resourceId))return {changed:false};
  config[field]=config[field].filter(id=>id!==resourceId);
 }else if(field==='panelChannelId'){
  if(config.panel?.channelId!==resourceId)return {changed:false};
  config.panel=null;
 }else if(field==='panelMessageId'){
  if(!sid(channelId))return {invalid:true};
  if(config.panel?.channelId!==channelId||config.panel?.messageId!==resourceId)return {changed:false};
  config.panel={...config.panel,messageId:null};
 }else return {invalid:true};
 return {changed:true,config};
}
module.exports={clearResource};
