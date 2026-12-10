(function(){
 'use strict';
 const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n};
 const cache=new Map();
 async function render(root,guild,api,canEdit,notice){
  root.replaceChildren();
  if(!guild){root.append(el('p','Selecione um servidor para configurar as Metas.','warning-note'));return;}
  const wrap=el('section',undefined,'meta-admin-shell');
  const head=el('div',undefined,'meta-admin-head');head.append(el('span','SISTEMA INDEPENDENTE','module-kicker'),el('h2','Metas diárias'),el('p','Configurações exclusivas das Metas. Não compartilha cargos, canais ou dados com Recrutamento, Provas ou Bate-ponto.'));
  const reload=el('button','↻ Atualizar','button ghost');reload.type='button';reload.onclick=()=>{cache.delete(guild);render(root,guild,api,canEdit,notice)};head.append(reload);wrap.append(head);root.append(wrap);
  let data=cache.get(guild);
  if(!data){
   wrap.append(el('p','Carregando configurações e entregas deste servidor...','hint'));
   try{data=await api('metas?guildId='+encodeURIComponent(guild));cache.set(guild,data);}
   catch(e){wrap.replaceChildren(head,el('p',e.message,'error'));return;}
   if(!root.isConnected)return;
   wrap.replaceChildren(head);
  }
  if(!canEdit){wrap.append(el('p','Apenas o dono ou um Administrador real deste servidor pode alterar as configurações.','warning-note'));}
  const config={participantRoles:[...(data.config?.participantRoles||[])],reviewerRoles:[...(data.config?.reviewerRoles||[])],autoLogChannelId:data.config?.autoLogChannelId||'',resultChannelId:data.config?.resultChannelId||'',reviewChannelId:data.config?.reviewChannelId||'',bannerUrl:data.config?.bannerUrl||'',gifUrl:data.config?.gifUrl||''};
  const form=el('section',undefined,'meta-admin-card');form.append(el('h3','⚙️ Configurações do sistema'),el('p','Os três canais precisam ser diferentes. Os cargos participantes e avaliadores são escolhidos entre os cargos reais do servidor.'));
  const roles=Array.isArray(data.roles)?data.roles:[],channels=Array.isArray(data.channels)?data.channels:[];
  const multi=(label,key,required)=>{const box=el('div',undefined,'meta-admin-field');box.append(el('strong',label));const list=el('div',undefined,'meta-admin-checks');for(const role of roles){const line=el('label',undefined,'meta-admin-check'),cb=el('input');cb.type='checkbox';cb.checked=config[key].includes(role.id);cb.disabled=!canEdit;cb.onchange=()=>{config[key]=cb.checked?[...config[key],role.id]:config[key].filter(x=>x!==role.id)};line.append(cb,el('span',role.name));list.append(line)}box.append(list);if(required)box.append(el('small','Selecione pelo menos um cargo.'));form.append(box)};
  multi('Cargos participantes','participantRoles',true);multi('Cargos avaliadores','reviewerRoles',false);
  const channel=(label,key)=>{const box=el('label',undefined,'meta-admin-field');box.append(el('strong',label));const select=el('select');select.disabled=!canEdit;const empty=el('option','Selecione um canal');empty.value='';select.append(empty);for(const c of channels.filter(x=>[0,5].includes(x.type))){const op=el('option','#'+c.name);op.value=c.id;select.append(op)}select.value=config[key];select.onchange=()=>config[key]=select.value;box.append(select);form.append(box)};
  channel('Canal de autolog','autoLogChannelId');channel('Canal de resultado diário','resultChannelId');channel('Canal de análise de comprovantes','reviewChannelId');
  const urlField=(label,key,placeholder)=>{const box=el('label',undefined,'meta-admin-field');box.append(el('strong',label));const input=el('input');input.type='url';input.placeholder=placeholder;input.value=config[key];input.disabled=!canEdit;input.oninput=()=>config[key]=input.value;box.append(input);form.append(box)};
  urlField('Banner (URL HTTPS)','bannerUrl','https://...');urlField('GIF do painel (URL HTTPS)','gifUrl','https://...gif');
  const status=el('p','','meta-admin-status'),save=el('button','Salvar configurações das Metas','button');save.type='button';save.disabled=!canEdit;
  save.onclick=async()=>{save.disabled=true;status.textContent='Salvando no banco...';try{const result=await api('metas?guildId='+encodeURIComponent(guild),{method:'POST',body:JSON.stringify({action:'settings',config})});cache.set(guild,{...data,config:result.config});status.textContent='Configurações salvas e confirmadas no banco. O bot consulta essas opções pela API.';if(notice)await notice(status.textContent,'Metas atualizadas');}catch(e){status.textContent=e.message;status.className='meta-admin-status error';}finally{save.disabled=!canEdit}};
  form.append(save,status);wrap.append(form);
  const submissions=el('section',undefined,'meta-admin-card');submissions.append(el('h3','📥 Entregas recentes'),el('p','Comprovantes enviados no Discord e situação da análise.'));
  let reviewerId='';if(canEdit){try{const me=await api('me');reviewerId=String(me.user?.id||'')}catch{}}
  const list=Array.isArray(data.submissions)?data.submissions:[];
  if(!list.length)submissions.append(el('p','Nenhuma meta enviada recentemente.','hint'));
  for(const item of list.slice(0,100)){const card=el('article',undefined,'meta-admin-submission'),title=el('strong',(item.display_name||'Membro')+' · '+(item.rp_id||'ID não informado')),desc=el('p',item.description||'Sem descrição'),statusText=el('span',item.status==='approved'?'Aprovada':item.status==='rejected'?'Reprovada':'Pendente','meta-admin-state');card.append(title,statusText,desc,el('small',(item.day||'')+' · '+(item.submitted_at?new Date(item.submitted_at).toLocaleString('pt-BR'):'data indisponível')));
   if(item.evidence_url){const link=el('a','Abrir comprovante');link.href=item.evidence_url;link.target='_blank';link.rel='noopener noreferrer';card.append(link)}
   if(canEdit&&item.status==='pending'){const reason=el('input');reason.placeholder='Motivo se reprovar';const actions=el('div',undefined,'meta-admin-actions');for(const [label,status] of [['Aprovar','approved'],['Reprovar','rejected']]){const b=el('button',label,'button '+(status==='rejected'?'ghost':''));b.type='button';b.onclick=async()=>{b.disabled=true;try{const result=await api('metas?guildId='+encodeURIComponent(guild),{method:'POST',body:JSON.stringify({action:'decision',submissionId:item.id,status,reviewerId,reason:reason.value})});data.submissions=data.submissions.map(x=>x.id===item.id?{...x,status}:x);cache.set(guild,data);await render(root,guild,api,canEdit,notice);}catch(e){b.disabled=false;await notice(e.message,'Não foi possível analisar')}};actions.append(b)}card.append(reason,actions)}
   submissions.append(card);
  }
  wrap.append(submissions);
 }
 window.NeroMetasAdmin={render};
})();