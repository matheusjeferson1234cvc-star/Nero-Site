(function(){
 'use strict';
 const groups=[
  ['Bate-ponto',['Visão geral','bateponto'],['Regras','bot-geral'],['Turnos','bot-turnos'],['Canais','bot-canais'],['Painel','bot-painel'],['Avisos','bot-alertas'],['APF','bot-relatorios']],
  ['Recrutamento',['Visão geral','recrutamento'],['Candidatos','recruitment-review']],
  ['Reuniões',['Histórico','bot-reunioes'],['Canais','bot-reunioes-config'],['Publicação','bot-reunioes-painel']],
  ['Atendimento',['Tickets','bot-atendimento'],['Configuração','bot-atendimento-config']],
  ['Justificativas',['Solicitações','justificativas'],['Configuração','bot-justificativas']],
  ['Boletins',['Registros','boletins'],['Configuração','bot-boletins']]
 ];
 const node=(tag,cls,copy)=>{
  const n=document.createElement(tag);n.className=cls;
  if(copy)n.textContent=copy;
  return n;
 };
 window.NeroNavigation=(tab,info,allowed,open)=>{
  const root=document.getElementById('content');
  root.querySelector(':scope > .nx-path')?.remove();
  root.dataset.screen=tab;
  const group=groups.find(([, ...links])=>links.some(([,id])=>tab===id));
  if(!group&&!tab.startsWith('bot-')&&tab!=='metas')return;
  const nav=node('nav','nx-path');nav.setAttribute('aria-label','Navegação do sistema');
  const [name,...links]=group||[info[tab][0]];
  nav.append(node('strong','',name));
  for(const [label,id] of [['Todos os ajustes','configuracoes'],...links]){
   if(!info[id]||!allowed(id))continue;
   const button=node('button','',label);button.type='button';button.onclick=()=>open(id);
   if(tab===id)button.setAttribute('aria-current','page');
   nav.append(button);
  }
  root.prepend(nav);
 };
 // Alterna os blocos sem reconstruir inputs nem perder o rascunho.
 window.NeroSections=(anchor,groups,key)=>{
  if(groups.length<2)return;
  const bar=node('div','nx-sections');bar.setAttribute('role','group');bar.setAttribute('aria-label','Seções do formulário');
  const buttons=[];
  const activate=i=>{
   groups.forEach(([, ...panels],j)=>{
    buttons[j].setAttribute('aria-pressed',String(i===j));
    for(const panel of panels)panel.hidden=i!==j;
   });
   if(key)state.editorSection={key,index:i};
  };
  groups.forEach(([label,...panels],index)=>{
   const button=node('button','',label);button.type='button';
   if(panels.some(p=>p.querySelector('.nx-invalid'))){
    button.append(node('span','nx-dot',' · Revisar'));
   }
   button.onclick=()=>activate(index);buttons.push(button);bar.append(button);
  });
  anchor.prepend(bar);
  const saved=key&&state.editorSection?.key===key?state.editorSection.index:0;
  activate(groups[saved]?saved:0);
 };
 window.NeroDiagnostics=editor=>{
  const root=document.querySelector('.nx-hub');
  if(!root||!editor?.config)return;
  const cfg=editor.config,m=cfg.modules||{};
  const sources={
   'bot-registro-config':m.registration,'bot-atendimento-config':m.support,
   'bot-reunioes-config':m.meetings,'bot-hierarquia':m.hierarchy,
   'bot-competicoes':m.competitions,'bot-boletins':m.boletins,
   'bot-justificativas':cfg.justifications,'bot-turnos':cfg.shifts,
   'bot-boasvindas':{welcome:cfg.welcome,audit:cfg.guildAudit},
   'bot-canais':{serviceRoleId:cfg.serviceRoleId,auditChannelId:cfg.auditChannelId,presenceChannelId:cfg.presenceChannelId},
   'bot-relatorios':{presenceLogChannelId:cfg.presenceLogChannelId}
  };
  const roles=new Map(editor.roles.map(x=>[x.id,x])),channels=new Map(editor.channels.map(x=>[x.id,x]));
  function count(value,key=''){
   if(!value)return 0;
   if(Array.isArray(value))return value.reduce((n,v)=>n+count(v,key),0);
   if(typeof value==='object')return Object.entries(value).reduce((n,[k,v])=>n+count(v,k),0);
   if(/role(ids?|s)?$/i.test(key))return Number(!roles.has(value)||(key==='serviceRoleId'&&roles.get(value).serviceRoleAllowed===false));
   if(key==='categoryId')return Number(channels.get(value)?.type!==4);
   if(/channelId$/i.test(key)||['announce','logs','winners'].includes(key))return Number(![0,5].includes(channels.get(value)?.type));
   return 0;
  }
  let total=0;
  for(const card of root.querySelectorAll('.nx-card')){
   const n=count(sources[card.dataset.target]);
   card.querySelector('.nx-issue')?.remove();
   card.classList.toggle('nx-review',n>0);
   if(n){total++;card.querySelector('.nx-copy').append(node('small','nx-issue',n===1?'1 item para revisar':n+' itens para revisar'))}
  }
  const toggle=root.querySelector('.nx-filter');
  toggle.hidden=!total;
  toggle.textContent='Revisar ('+total+')';
 };
 const areas=[
  ['Sistemas',['bot-registro-config','bot-atendimento-config','metas','bot-boasvindas','bot-reunioes-config','bot-reunioes-painel','recrutamento','bot-hierarquia','bot-competicoes','bot-boletins']],
  ['Ponto e presença',['bot-geral','bot-turnos','bot-canais','bot-painel','bot-justificativas','bot-alertas','bot-relatorios','folgas']],
  ['Site e acessos',['permissoes','site-preferencias','servidores','laboratorio']]
 ];
 const normalize=s=>s.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/[-_]/g,' ');
 window.NeroSettings=(items,allowed,open)=>{
  const catalog=new Map(items.map(item=>[item[0],item]));
  const box=node('section','nx-hub'),header=node('header','nx-head');
  const search=node('input','');search.type='search';search.placeholder='Buscar sistema, canal ou cargo…';
  search.setAttribute('aria-label','Buscar configurações');
  const toggle=node('button','nx-filter');toggle.type='button';toggle.hidden=true;
  toggle.setAttribute('aria-pressed','false');
  toggle.onclick=()=>{toggle.setAttribute('aria-pressed',String(toggle.getAttribute('aria-pressed')!=='true'));search.oninput()};
  header.append(node('h2','','Configurar bot'),toggle,search);box.append(header);
  const entries=[],sections=[];
  for(const [area,ids] of areas){
   const section=node('section','nx-section'),grid=node('div','nx-grid');
   for(const id of ids){
    if(!allowed(id)||!catalog.has(id)||(['recrutamento','metas'].includes(id)&&!allowed('bot-geral')))continue;
    const [,label,hint,icon]=catalog.get(id);
    const button=node('button','nx-card');button.type='button';button.dataset.target=id;
    const text=node('span','nx-copy');text.append(node('strong','',label.split(' · ')[0]),node('small','',hint));
    const badge=node('span','nx-icon');badge.append(svgIcon(icon));
    button.append(badge,text,node('span','nx-arrow','›'));button.onclick=()=>open(id);
    grid.append(button);entries.push([button,normalize([area,label,hint,area==='Ponto e presença'?'bate ponto jornada':'',id==='bot-atendimento-config'?'ticket suporte chamado':'',id==='bot-boasvindas'?'entrada saida boasvindas boas vindas convite boost':''].join(' '))]);
   }
   if(grid.childElementCount){section.append(node('h3','',area),grid);box.append(section);sections.push(section)}
  }
  const empty=node('p','','Nenhum ajuste encontrado. Tente outro nome.');empty.hidden=true;box.append(empty);
  search.oninput=()=>{
   const words=normalize(search.value.trim()).split(/\s+/);
   for(const [button,value] of entries)button.hidden=(toggle.getAttribute('aria-pressed')==='true'&&!button.classList.contains('nx-review'))||!words.every(w=>value.includes(w));
   for(const section of sections)section.hidden=!section.querySelector('button:not([hidden])');
   empty.hidden=sections.some(s=>!s.hidden);
  };
  search.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();entries.find(([button])=>!button.hidden)?.[0].click()}};
  document.getElementById('rows').append(box);
 };
})();
