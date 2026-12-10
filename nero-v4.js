/* Nero V4 — arquitetura de apresentação. Não lê segredos, não altera API ou banco. */
(function(){
 'use strict';
 const $=id=>document.getElementById(id);
 const emojis={"inicio":"🏠","sistemas":"🧩","bateponto":"⏱️","metas":"🎯","boletins":"📋","ativos":"🟢","presenca":"✅","recrutamento":"📋","provas":"📝","bot-reunioes":"📅","bot-atendimento":"🎫","justificativas":"📝","bot-boasvindas":"👋","ranking":"🏆","relatorios":"📊","administracao":"🛡️","configuracoes":"⚙️","servidores":"🔄","atualizacoes":"📢","comunicados":"💬"};
 const node=(tag,cls,content)=>{
   const x=document.createElement(tag);
   if(cls)x.className=cls;
   if(content!==undefined)x.textContent=String(content);
   return x;
 };
 const svg=name=>{
   const x=document.createElementNS('http://www.w3.org/2000/svg','svg');
   x.setAttribute('class','ico');x.setAttribute('aria-hidden','true');
   const use=document.createElementNS('http://www.w3.org/2000/svg','use');
   use.setAttribute('href','#ico-'+name);x.append(use);return x;
 };
 function button(label,target,ctx,cls=''){
   const b=node('button',cls,label);b.type='button';
   b.onclick=()=>ctx.openTab(target);
   return b;
 }
 function head(title,caption,rightAction){
   const wrap=node('div','v4-section-title'),copy=node('div');
   copy.append(node('h3','',title));
   if(caption)copy.append(node('p','',caption));
   wrap.append(copy);
   if(rightAction)wrap.append(rightAction);
   return wrap;
 }
 function metric(label,value,small,icon){
   const x=node('article','v4-metric');x.dataset.metricIcon=icon;x.title=small;const top=node('div','v4-metric-top');
   top.append(node('span','v4-metric-label',label));
   const i=node('span','v4-metric-icon');i.append(svg(icon));top.append(i);
   x.append(top,node('strong','v4-metric-value',value),node('span','v4-metric-note',small));
   return x;
 }
 function tool(ctx,tab,title,description,icon,tag,primary){
   if(ctx.allowedFeature&&!ctx.allowedFeature(tab))return null;
   const b=node('button','v4-tool'+(primary?' v4-tool-primary':''));
   b.type='button';b.dataset.module=tab;b.setAttribute('aria-label','Abrir '+title);
   const i=node('span','v4-tool-icon manager-module-emoji',emojis[tab]||({clock:'⏱️',file:'📄',calendar:'📅',users:'👥',settings:'⚙️',shield:'🛡️',bar:'📊',activity:'📈',check:'✅'})[icon]||'📌');i.setAttribute('aria-hidden','true');
   const content=node('span','v4-tool-content');
   content.append(node('strong','',title),node('small','',description));
   if(tag)content.append(node('span','v4-tool-tag',tag));
   b.append(i,content);b.onclick=()=>ctx.openTab(tab);
   return b;
 }
 function group(ctx,items,title,description){
   const section=node('section','v4-surface');
   if(title||description)section.append(head(title,description));
   const grid=node('div','v4-tool-grid');
   for(const item of items){const b=tool(ctx,...item);if(b)grid.append(b)}
   if(!grid.childElementCount)return null;
   section.append(grid);return section;
 }
 function intro(kicker,title,description,icon){
   const section=node('section','v4-module-intro'),copy=node('div');
   copy.append(node('span','v4-kicker',kicker),node('h2','',title),node('p','',description));
   const seal=node('div','v4-module-icon');seal.append(svg(icon));section.append(copy,seal);
   return section;
 }
 function mini(ctx,text,tab){
   const b=button(text,tab,ctx);b.className='';return b;
 }
 function activeEntries(ctx,max=5){
   const all=ctx.state.data?.cards||[];
   const m=new Map((ctx.state.data?.members||[]).map(x=>[String(x.user_id),x]));
   return all.filter(c=>c.status==='Ativo').slice(0,max).map(c=>{
     const member=m.get(String(c.user_id)),item=node('div','v4-live-item');
     const avatar=node('span','v4-live-avatar',(member?.display_name||'?').slice(0,1).toUpperCase());
     if(member?.avatar_url&&/^https:\/\//.test(member.avatar_url)){
       const img=document.createElement('img');img.src=member.avatar_url;img.alt='';
       img.onerror=()=>img.remove();avatar.replaceChildren(img);
     }
     const content=node('span','v4-live-main');
     content.append(node('strong','',member?.display_name||'Membro do servidor'));
     content.append(node('small','',String(c.shift||'Turno não informado')+' · '+String(c.kind||'Ponto normal')));
     item.append(avatar,content,node('span','v4-state','Em serviço'));
     return item;
   });
 }
 function alertNote(text){
   const box=node('div','v4-help');box.append(svg('shield'),node('span','',text));return box;
 }
 function renderOverview(ctx){
   const {state,fmt,totaled,cards,inPeriod,requiredHours}=ctx;
   const root=$('rows');if(!root)return false;
   const data=state.data||{},all=cards(),period=all.filter(inPeriod),normal=period.filter(c=>c.kind==='Normal');
   const live=all.filter(c=>c.status==='Ativo'),complete=period.filter(c=>c.status==='Validado');
   const pending=(data.justifications||[]).filter(x=>x.status==='pending').length;
   const guild=state.guilds.find(g=>String(g.guild_id)===String(state.guild));
   const dash=node('div','v4-dashboard');
   const section=node('section','manager-metrics-section');
   const metrics=node('div','v4-metrics');
   const snapshot=state.canEdit&&state.moduleReports?.guild===state.guild?state.moduleReports.snapshot:null;
   const meetings=Array.isArray(snapshot?.meetings)?snapshot.meetings:null,tickets=Array.isArray(snapshot?.tickets)?snapshot.tickets:null;
   metrics.append(metric('Horas validadas',fmt(totaled(complete)),'No período selecionado','clock'));
   metrics.append(metric('Em serviço',live.length,'Cartões ativos','activity'));
   metrics.append(metric('Membros',(data.members||[]).length,'Com acesso ao ponto','users'));
   metrics.append(metric('Justificativas',pending,'Pendentes de análise','file'));
   section.append(metrics);dash.append(section);
   const modules=group(ctx,[['bateponto','Sistema de Bate-ponto','Controle de horas, equipes, turnos e registros dos membros.','clock'],['metas','Metas diárias','Registros, comprovantes, análises e fechamento automático.','check'],['boletins','Central de Boletins','Configurações de boletim e apreensão de veículo.','file'],['recrutamento','Sistema de Recrutamento','Processo seletivo, provas, aprovação e revisão de candidatos.','users'],['provas','Sistema de Provas','Avaliações escritas por ticket, notas e resultados.','file'],['bot-reunioes','Sistema de Reuniões','Organize reuniões, presença, faltas e justificativas.','calendar'],['bot-atendimento','Sistema de Tickets','Atendimentos, responsáveis e histórico de solicitações.','users'],['justificativas','Sistema de Justificativas','Solicitações de ausência, análise e histórico.','file'],['boasvindas','Boas-vindas e saída','Mensagens automáticas, canais e identidade visual.','users'],['administracao','Central do líder','Consulte advertências, folgas e registros administrativos.','shield'],['configuracoes','Configurações do Bate-ponto','Regras de horas, turnos, canais e painéis exclusivos do ponto.','settings']],'','');
   if(modules){
    modules.classList.add('manager-modules');
    const stats={bateponto:[[all.length,'Total'],[live.length,'Em aberto']],justificativas:[[(data.justifications||[]).length,'Total'],[pending,'Pendentes']], 'bot-reunioes':meetings?[[meetings.length,'Recentes']]:null,'bot-atendimento':tickets?[[tickets.length,'Recentes'],[tickets.filter(t=>!t.closed).length,'Abertos']]:null};
    for(const card of modules.querySelectorAll('.v4-tool')){
     const values=stats[card.dataset.module],footer=node('span','manager-card-summary');
     if(values){for(const [value,label] of values){const item=node('span','manager-card-stat');item.append(node('strong','',value),node('small','',label));footer.append(item);}}
     else{footer.append(node('span','manager-card-link',(['bot-reunioes','bot-atendimento'].includes(card.dataset.module))?'Consultar registros':'Abrir sistema'),node('span','manager-card-arrow','›'));}
     card.append(footer);
    }
    dash.append(modules);
   }
   const details=node('details','manager-dashboard-details');details.open=!!state.managerDetailsOpen;details.addEventListener('toggle',()=>{state.managerDetailsOpen=details.open;});
   details.append(node('summary','','Acompanhamento do bate-ponto'));
   const cols=node('div','v4-columns');
   const first=node('section','v4-surface');
   first.append(head('Cartões em andamento','Acompanhe os registros ativos',button('Ver todos','ativos',ctx)));
   const items=node('div','v4-list'),entries=activeEntries(ctx,5);
   if(entries.length)items.append(...entries);else items.append(node('div','v4-empty','Nenhum cartão ativo no momento. Os próximos registros aparecerão aqui.'));
   first.append(items);
   const second=node('section','v4-surface');
   second.append(head('Acesso rápido','O que você precisa fazer agora?'));
   const links=node('div','v4-quick-grid');
   const shortcuts=[
     ['Cartões','ativos','activity'],['Presença','presenca','check'],
     ['Ranking','ranking','bar'],['Justificativas','justificativas','file'],
     ['Recrutamento','recrutamento','users'],['Configurações','configuracoes','settings']
   ];
   for(const [label,tab,icon] of shortcuts){
     if(ctx.allowedFeature&&!ctx.allowedFeature(tab))continue;
     const link=node('button','v4-shortcut');link.type='button';
     link.append(svg(icon),node('span','',label));
     const arrow=node('span','v4-arrow','›');link.append(arrow);link.onclick=()=>ctx.openTab(tab);
     links.append(link);
   }
   second.append(links);cols.append(first,second);details.append(cols);
   const rule=node('div','v4-bottom-note');
   rule.append(svg('clock'),node('span','', 'Meta obrigatória atual: '+requiredHours()+'h para todos os turnos. Alterações podem ser feitas nas configurações do bate-ponto.'));
   details.append(rule);dash.append(details);root.append(dash);return true;
 }

 async function renderMetas(ctx,content){
  content.querySelector('[data-metas-root]')?.remove();
  const guildId=String(ctx.state.guild||'');
  const area=node('section','v4-surface');area.dataset.metasRoot='true';area.append(head('Painel de metas','Meta diária: 00:00 até 00:00 · horário de Brasília.'));
  const status=node('div','v4-help','Carregando configurações e entregas…');area.append(status);content.append(area);
  const api=async(method='GET',body)=>{const r=await fetch('/api/metas?guildId='+encodeURIComponent(guildId),{method,credentials:'same-origin',headers:{'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined});const d=await r.json().catch(()=>({}));if(!r.ok)throw Error(d.error||'Falha ao carregar Metas');return d};
  try{
   const data=await api(),cfg=data.config||{},submissions=data.submissions||[];
   area.replaceChildren(head('Painel de metas','Meta diária: 00:00 até 00:00 · horário de Brasília.'));status.textContent='Configurações e entregas carregadas.';area.append(status);
   const metrics=node('div','v4-metrics');
   const count=(s)=>submissions.filter(x=>x.status===s).length;
   metrics.append(metric('Entregas',submissions.length,'Registros recebidos','file'),metric('Pendentes',count('pending'),'Aguardando análise','alert'),metric('Aprovadas',count('approved'),'Metas cumpridas','check'),metric('Reprovadas',count('rejected'),'Com motivo registrado','shield'));
   area.append(metrics);
   const form=node('form','v4-surface');form.style.marginTop='18px';form.append(head('Configurações','As alterações são compartilhadas com o painel do Discord.'));
   const field=(label,element)=>{const wrap=node('label','v4-field');wrap.append(node('span','',label),element);return wrap};
   const roles=node('select','');roles.multiple=true;roles.size=5;
   for(const role of data.roles||[]){const o=node('option','',role.name);o.value=role.id;o.selected=(cfg.participantRoles||[]).includes(role.id);roles.append(o);}
   const reviewers=node('select','');reviewers.multiple=true;reviewers.size=5;
   for(const role of data.roles||[]){const o=node('option','',role.name);o.value=role.id;o.selected=(cfg.reviewerRoles||[]).includes(role.id);reviewers.append(o);}
   const channel=(current)=>{const s=node('select','');for(const ch of data.channels||[]){const o=node('option','','#'+ch.name);o.value=ch.id;o.selected=String(current||'')===String(ch.id);s.append(o);}return s};
   const autoLogChannel=channel(cfg.autoLogChannelId),resultChannel=channel(cfg.resultChannelId),reviewChannel=channel(cfg.reviewChannelId);
   const banner=node('input','');banner.type='url';banner.placeholder='https://...';banner.value=cfg.bannerUrl||'';
   const gif=node('input','');gif.type='url';gif.placeholder='https://exemplo.com/painel.gif';gif.value=cfg.gifUrl||'';
   const gifPreview=node('img','');gifPreview.alt='Prévia do GIF do painel de Metas';gifPreview.loading='lazy';gifPreview.style.maxWidth='min(100%,520px)';gifPreview.style.maxHeight='240px';gifPreview.style.objectFit='contain';gifPreview.style.display=gif.value?'block':'none';gifPreview.style.borderRadius='12px';gifPreview.style.marginTop='10px';
   if(gif.value)gifPreview.src=gif.value;
   gif.addEventListener('input',()=>{gifPreview.src=gif.value.trim();gifPreview.style.display=gif.value.trim()?'block':'none';});
   form.append(field('Cargos que participam',roles),field('Cargos que analisam os comprovantes',reviewers),field('Canal do autolog (quem enviou / não enviou)',autoLogChannel),field('Canal do resultado (meta cumprida / não cumprida)',resultChannel),field('Canal de análise dos comprovantes',reviewChannel),field('Banner do painel (URL HTTPS)',banner),field('GIF do painel (URL HTTPS)',gif),gifPreview);
   const save=node('button','button','Salvar configurações');save.type='submit';form.append(save);
   form.addEventListener('submit',async e=>{e.preventDefault();save.disabled=true;try{await api('POST',{action:'settings',config:{participantRoles:[...roles.selectedOptions].map(o=>o.value),reviewerRoles:[...reviewers.selectedOptions].map(o=>o.value),autoLogChannelId:autoLogChannel.value,resultChannelId:resultChannel.value,reviewChannelId:reviewChannel.value,bannerUrl:banner.value.trim(),gifUrl:gif.value.trim()}});status.textContent='Configurações salvas e sincronizadas com o Discord.';status.className='v4-help';}catch(err){status.textContent=err.message;}finally{save.disabled=false;}});
   area.append(form);
   const list=node('section','v4-surface');list.style.marginTop='18px';list.append(head('Entregas e análises','Comprovantes enviados pelos membros.'));
   if(!submissions.length)list.append(node('div','v4-empty','Nenhuma meta registrada neste servidor.'));
   for(const item of submissions){
    const card=node('article','v4-live-item');card.style.alignItems='flex-start';card.style.padding='14px 0';
    const details=node('div','v4-live-main');
    details.append(node('strong','',item.display_name+' · ID RP '+item.rp_id),node('small','', '<@'+item.user_id+'> · '+item.day+' · '+item.status));
    details.append(node('p','',item.description));
    if(item.evidence_url){const img=document.createElement('img');img.src=item.evidence_url;img.alt='Comprovante da meta';img.loading='lazy';img.style.maxWidth='min(100%,420px)';img.style.maxHeight='320px';img.style.objectFit='contain';img.style.borderRadius='10px';img.style.display='block';img.style.marginTop='12px';details.append(img);}
    if(item.status==='rejected'&&item.rejection_reason)details.append(node('small','', 'Motivo: '+item.rejection_reason));
    card.append(details);
    if(item.status==='pending'){
     const actions=node('div','v4-nav-line');
     const approve=node('button','button','Aprovar');approve.type='button';approve.onclick=async()=>{approve.disabled=true;try{await api('POST',{action:'decision',submissionId:item.id,status:'approved'});await renderMetas(ctx,content);}catch(err){status.textContent=err.message;approve.disabled=false;}};
     const reject=node('button','button ghost','Reprovar');reject.type='button';reject.onclick=async()=>{const reason=prompt('Informe o motivo da reprovação:');if(!reason||reason.trim().length<3)return;reject.disabled=true;try{await api('POST',{action:'decision',submissionId:item.id,status:'rejected',reason:reason.trim()});await renderMetas(ctx,content);}catch(err){status.textContent=err.message;reject.disabled=false;}};
     actions.append(approve,reject);card.append(actions);
    }
    list.append(card);
   }
   content.append(list);
  }catch(e){status.textContent=e.message;status.className='v4-help';}
 }
 async function renderBoletins(ctx,content){
  const guildId=String(ctx.state.guild||'');
  const area=node('section','v4-surface');area.dataset.boletinsRoot='true';
  area.append(head('Central de Boletins','Configure separadamente os canais e cargos dos boletins de prisão e apreensão de veículo.'));
  const status=node('div','v4-help','Carregando configurações do servidor…');area.append(status);content.append(area);
  const api=async(method='GET',body)=>{const r=await fetch('/api/metas?guildId='+encodeURIComponent(guildId),{method,credentials:'same-origin',headers:{'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined});const d=await r.json().catch(()=>({}));if(!r.ok)throw Error(d.error||'Falha ao carregar Boletins');return d};
  const field=(label,element)=>{const wrap=node('label','v4-field');wrap.append(node('span','',label),element);return wrap};
  const makeSelect=(items,current,emptyLabel)=>{const s=node('select','');const empty=node('option','',emptyLabel);empty.value='';s.append(empty);for(const item of items){const o=node('option','',item.name.startsWith('#')?item.name:'#'+item.name);o.value=item.id;o.selected=String(current||'')===String(item.id);s.append(o);}return s;};
  try{
   const data=await api(),cfg=data.config?.boletins||{};
   const panel=node('section','v4-surface');panel.style.marginTop='16px';panel.append(head('📄 Boletim de prisão','Defina onde os boletins de prisão serão publicados e quem pode preencher o formulário.'));
   const prisonChannel=makeSelect(data.channels||[],cfg.prisonChannelId,'Selecionar canal de publicação');
   const prisonRole=makeSelect(data.roles||[],cfg.prisonRoleId,'Todos os membros (sem restrição de cargo)');
   panel.append(field('Canal do boletim de prisão',prisonChannel),field('Cargo autorizado para boletim de prisão',prisonRole));
   const vehicle=node('section','v4-surface');vehicle.style.marginTop='16px';vehicle.append(head('🚘 Apreensão de veículo','Defina o canal e o cargo autorizado para este formulário.'));
   const vehicleChannel=makeSelect(data.channels||[],cfg.vehicleChannelId,'Selecionar canal de publicação');
   const vehicleRole=makeSelect(data.roles||[],cfg.vehicleRoleId,'Todos os membros (sem restrição de cargo)');
   vehicle.append(field('Canal da apreensão de veículo',vehicleChannel),field('Cargo autorizado para apreensão',vehicleRole));
   const save=node('button','button','Salvar configurações dos Boletins');save.type='button';
   save.onclick=async()=>{save.disabled=true;status.textContent='Salvando e sincronizando com o Nero Bot…';try{await api('POST',{action:'boletins-settings',config:{prisonChannelId:prisonChannel.value||null,prisonRoleId:prisonRole.value||null,vehicleChannelId:vehicleChannel.value||null,vehicleRoleId:vehicleRole.value||null}});status.textContent='Configurações dos Boletins salvas. O bot aplicará na próxima interação do painel.';status.className='v4-help';}catch(err){status.textContent=err.message;status.className='v4-help';}finally{save.disabled=false;}};
   area.append(panel,vehicle,save);
  }catch(err){status.textContent=err.message;status.className='v4-help';}
 }

 function renderHub(key,ctx){
   const root=$('rows');if(!root)return false;
   const d=ctx.state.data||{};
   const topics={
     sistemas:{
       kicker:'NERO V4 • PLATAFORMA',title:'Central de Sistemas',desc:'Cada sistema tem sua própria área. Escolha o que deseja administrar neste servidor.',icon:'spark',
       groups:[
        ['Sistemas disponíveis','Selecione uma ferramenta para começar.',[
         ['bateponto','Bate-ponto','Jornada, equipes, cartões e presença.','clock','SISTEMA ATIVO',true],
         ['metas','Metas diárias','Comprovantes, análises e relatório automático à meia-noite.','check','NOVO'],
         ['recrutamento','Recrutamento','Provas, candidatos e resultados no Discord.','users','SISTEMA ATIVO'],
         ['provas','Provas','Avaliações escritas, tickets e notas manuais.','file','NOVO'],
         ['bot-reunioes','Reuniões V2','Presenças, faltas e justificativas em um relatório.','calendar','NOVO'],
         ['bot-atendimento','Atendimento','Histórico de tickets.','users','NOVO'],
         ['boasvindas','Boas-vindas e saída','Mensagens automáticas, canais e identidade visual.','users','SISTEMA ATIVO'],
         ['atualizacoes','Atualizações oficiais','Publicações permanentes no seu servidor.','file'],
        ]],
        ['Organização e acesso','Outras ferramentas da plataforma.',[
         ['servidores','Meus servidores','Gerencie os ambientes autorizados.','users'],
         ['configuracoes','Configurações','Ajuste o Nero e os painéis do seu servidor.','settings'],
         ['comunicados','Comunicados','Publique mensagens no Discord.','file']
        ]]
       ]
     },
     bateponto:{
       kicker:'WORKSPACE • CENTRAL DE HORAS',title:'Bate-ponto',desc:'Jornada por turnos, cartões ativos, registros e administração. A meta de horas é única para todos os turnos.',icon:'clock',
       groups:[
        ['Operação','Acompanhe o que está acontecendo agora.',[
         ['ativos','Cartões em andamento','Pontos ativos e integrantes em serviço.','activity','AO VIVO',true],
         ['presenca','Controle de presença','Cumprimentos, faltas e justificativas.','check'],
         ['turno','Turnos e cargos','Horários e membros de cada turno.','calendar'],
         ['mensal','Histórico mensal','Consulte as horas registradas no mês.','clock']
        ]],
        ['Resultados','Acesse a evolução da equipe.',[
         ['ranking','Ranking de horas','Classificação semanal e mensal.','bar'],
         ['relatorios','Relatórios detalhados','Pesquise cartões e períodos.','file'],
         ['membros','Membros do servidor','Consulte os integrantes por cargo.','users']
        ]],
        ['Controle e configuração','Permissões e auditorias organizadas.',[
         ['justificativas','Justificativas','Solicitações de ausência e motivos.','file'],
         ['cancelados','Cartões cancelados','Registro dos motivos e responsáveis.','x'],
         ['configuracoes','Configurações de ponto','Horas obrigatórias, equipes, cargos e canais.','settings']
        ]]
       ]
     },
     configuracoes:{
       kicker:'NERO V4 • AJUSTES',title:'Configurações',desc:'Um local para ajustar o bot, as regras de ponto, os canais e a aparência, com permissões validadas pelo Discord.',icon:'settings',
       groups:[
        ['Regras do bate-ponto','O mesmo valor de horas obrigatórias vale para todos os turnos.',[
         ['bot-geral','Horas obrigatórias e equipes','Defina a meta, modo individual ou equipe e convites.','clock','META ÚNICA',true],
         ['bot-turnos','Turnos e cargos','Horários, cargos e responsáveis.','calendar'],
         ['bot-alertas','Avisos automáticos','Mensagens privadas e advertências.','alert']
        ]],
        ['Painéis e integrações','Personalize sem sair do workspace.',[
         ['bot-painel','Painel do bate-ponto','Título, descrição e GIF do painel.','clock'],
         ['bot-justificativas','Painel de justificativas','Canais, análise e aparência da solicitação de ausência.','file'],
         ['bot-canais','Canais e logs','Presença, auditoria e canais do Discord.','list']
        ]],
        ['Acesso e preferências','Controle de permissões do servidor.',[
         ['permissoes','Permissões','Defina os cargos autorizados no site.','shield'],
         ['site-preferencias','Preferências do site','Ajustes locais de navegação e aparência.','settings'],
         ['servidores','Trocar servidor','Selecione outro ambiente autorizado.','users']
        ]]
       ]
     },
     administracao:{
       kicker:'NERO V4 • GESTÃO',title:'Administração',desc:'Revise solicitações e registros com histórico e permissões por servidor.',icon:'shield',
       groups:[
        ['Solicitações e auditorias','Tudo o que exige conferência.',[
          ['justificativas','Justificativas','Veja o motivo informado e a decisão.','file','REQUER ANÁLISE',true],
          ['advertencias','Advertências','Histórico dos níveis e situações.','alert'],
          ['cancelados','Cancelamentos','Motivos dos cartões cancelados.','x'],
          ['folgas','Folgas','Defina folgas por turno ou para todos.','calendar']
        ]]
       ]
     },
     resultados:{
       kicker:'NERO V4 • ANÁLISE',title:'Resultados e relatórios',desc:'Consulte desempenho, classificações e histórico de cartões.',icon:'bar',
       groups:[
        ['Painéis de acompanhamento','Acesso direto aos dados existentes.',[
         ['ranking','Ranking','Top 10 do período selecionado.','bar','MAIS ACESSADOS',true],
         ['relatorios','Relatórios','Histórico completo com filtros.','file'],
         ['membros','Membros','Acompanhe participantes do servidor.','users'],
         ['mensal','Por mês','Horas registradas em cada mês.','calendar']
        ]]
       ]
     },
     jornada:{
       kicker:'NERO V4 • OPERAÇÃO',title:'Jornada e cartões',desc:'Controle de presença e horários de trabalho em um mesmo espaço.',icon:'clock',
       groups:[
        ['Registro de jornada','Acompanhe a operação do seu turno.',[
         ['ativos','Cartões ativos','Pontos em andamento.','activity','AO VIVO',true],
         ['presenca','Presença','Registro de horas e ausências.','check'],
         ['turno','Turnos','Horários e membros.','clock'],
         ['mensal','Histórico','Cartões validados por mês.','calendar']
        ]]
       ]
     },
     boasvindas:{
       kicker:'NERO V4 • IDENTIDADE DO SERVIDOR',title:'Boas-vindas e saída',desc:'Configure as mensagens automáticas de entrada e saída sem misturar esses ajustes com o Bate-ponto.',icon:'users',
       groups:[['Configurações deste sistema','Canais, mensagens e identidade visual próprias.',[['bot-boasvindas','Configurações de boas-vindas','Edite mensagens, canais, cores, avatar, banner e animações.','users','CONFIGURAR',true]]]]
     },
     metas:{
       kicker:'NERO V4 • SISTEMA DIÁRIO',title:'Metas diárias',desc:'Receba comprovantes, revise entregas e acompanhe o fechamento automático às 00:00.',icon:'check',
       groups:[['Operação diária','Configurações compartilhadas com o Discord.',[['metas','Painel de Metas','Cargos, canais, banner, GIF, entregas e análises.','check','SISTEMA ATIVO',true]]]]
     },
     boletins:{
       kicker:'NERO V4 • REGISTROS RP',title:'Central de Boletins',desc:'Configure os canais de publicação e os cargos autorizados de cada tipo de boletim.',icon:'file',
       groups:[['Configuração dos formulários','Cada tipo de registro possui canal e permissão próprios.',[['boletins','Configurações dos Boletins','Boletim de prisão e apreensão de veículo.','file','CONFIGURAR',true]]]]
     }
   };
   const def=topics[key];if(!def)return false;
   const content=node('div','v4-module');
   content.append(intro(def.kicker,def.title,def.desc,def.icon));
   if(key==='metas'){renderMetas(ctx,content);root.append(content);return true;}
   if(key==='boletins'){renderBoletins(ctx,content);root.append(content);return true;}
   if(key==='bateponto'){
     const bar=node('div','v4-nav-line');
     bar.append(mini(ctx,'Trocar servidor','servidores'),mini(ctx,'Meu painel de configurações','bot-geral'));
     content.append(bar);
     const status=node('div','v4-bottom-note');
     const active=(d.cards||[]).filter(c=>c.status==='Ativo').length;
     status.append(svg('activity'),node('span','',active+' cartão(ões) ativo(s) · Meta do servidor: '+ctx.requiredHours()+' horas, igual para todos os turnos.'));
     content.append(status);
   }
   for(const [title,description,items] of def.groups){const section=group(ctx,items,title,description);if(section)content.append(section)}
   if(key==='sistemas')content.append(alertNote('Módulos independentes: as horas do bate-ponto não são misturadas com outras modalidades.'));
   if(key==='configuracoes')content.append(alertNote('Mudanças são salvas pela API e sincronizadas com o bot. As permissões continuam verificadas no Discord.'));
   root.append(content);return true;
 }
 function onRenderNav(state){
   if(!state)return;
   const group=state.tab;
   const nav=$('sidebar')?.querySelectorAll('.v4-nav [data-tab]')||[];
   const related={
     bateponto:new Set(['bateponto','ativos','presenca','jornada','turno','mensal','membros','justificativas','cancelados']),
     relatorios:new Set(['relatorios','resultados']),
     ranking:new Set(['ranking']),
     administracao:new Set(['administracao','advertencias','folgas']),
     configuracoes:new Set(['configuracoes','bot-geral','bot-turnos','bot-canais','bot-painel','bot-justificativas','bot-alertas','permissoes','site-preferencias']),
     recrutamento:new Set(['recrutamento'])
   };
   for(const b of nav){
     const tab=b.dataset.tab;
     const current=tab===group||(![...nav].some(x=>x.dataset.tab===group)&&(related[tab]?.has(group)===true));
     b.classList.toggle('active',current);
     if(current)b.setAttribute('aria-current','page');
     else b.removeAttribute('aria-current');
   }
 }
 window.NeroV4={renderOverview,renderHub,onRenderNav};
})();