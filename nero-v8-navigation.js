/* NERO V8 — navegação modular, acessível e compatível com as rotas existentes. */
(function(){
 'use strict';
 const groups=[
  {id:'overview',label:'VISÃO GERAL',items:['inicio','configuracoes','administracao']},
  {id:'systems',label:'SISTEMAS',items:['bateponto','justificativas','recrutamento','provas','metas','boletins','bot-reunioes','bot-atendimento','bot-boasvindas']},
  {id:'tracking',label:'ACOMPANHAMENTO',items:['sistemas','ativos','presenca','ranking','relatorios']},
  {id:'platform',label:'PLATAFORMA',items:['servidores','atualizacoes','comunicados']}
 ];
 const meta={
  inicio:['Visão geral','Acompanhe o estado dos sistemas e os principais indicadores do servidor.'],
  configuracoes:['Configurações gerais','Preferências gerais da plataforma e do servidor selecionado.'],
  administracao:['Central do líder','Ferramentas administrativas disponíveis para a liderança.'],
  bateponto:['Bate-ponto','Configure e acompanhe os registros de serviço e as regras de presença.'],
  justificativas:['Justificativas','Consulte solicitações e os canais de análise e registro.'],
  recrutamento:['Recrutamento','Gerencie candidatos, etapas e configurações próprias do processo seletivo.'],
  provas:['Provas da Academia','Gerencie avaliações acadêmicas, questões e resultados sem misturar com recrutamento.'],
  metas:['Metas diárias','Configure cargos, canais, banners e acompanhe os comprovantes enviados.'],
  provas:['Provas','Gerencie avaliações, questões e resultados disponíveis no servidor.'],
  metas:['Metas diárias','Acompanhe registros, avaliações e resultados das metas.'],
  boletins:['Boletins','Acesse os registros e as configurações disponíveis para boletins.'],
  'bot-reunioes':['Reuniões','Acompanhe a organização e os registros de reuniões.'],
  'bot-atendimento':['Atendimento','Gerencie os painéis e os fluxos de atendimento disponíveis.'],
  'bot-boasvindas':['Boas-vindas e saída','Configure as mensagens de entrada e saída do servidor.'],
  sistemas:['Meus sistemas','Consulte os módulos disponíveis para o servidor selecionado.'],
  ativos:['Cartões ativos','Acompanhe os registros de serviço que estão em andamento.'],
  presenca:['Presença','Consulte o acompanhamento de presença por turno.'],
  ranking:['Ranking','Acompanhe a classificação e os resultados registrados.'],
  relatorios:['Relatórios','Consulte os relatórios disponibilizados pelos módulos.'],
  servidores:['Servidores e acessos','Selecione o servidor e confira os acessos disponíveis.'],
  atualizacoes:['Atualizações do Nero','Consulte as atualizações publicadas para a plataforma.'],
  comunicados:['Comunicados','Acesse a área de comunicados da plataforma.']
 };
 const activeTab=()=>document.querySelector('#sidebar .v4-nav button[data-tab].active')?.dataset.tab||'inicio';
 function organize(){
  const nav=document.querySelector('#sidebar .v4-nav');
  if(!nav||nav.dataset.neroOrganized==='true')return;
  const buttons=new Map([...nav.querySelectorAll(':scope > button[data-tab]')].map(b=>[b.dataset.tab,b]));
  const submenus=new Map([...nav.querySelectorAll(':scope > .nav-submenu[data-submenu]')].map(menu=>[menu.dataset.submenu,menu]));
  nav.querySelectorAll(':scope > .nav-group').forEach(n=>n.remove());
  const frag=document.createDocumentFragment();
  const appendEntry=(target,key)=>{
   const button=buttons.get(key);
   if(button){target.append(button);buttons.delete(key);}
   const submenu=submenus.get(key);
   if(submenu){target.append(submenu);submenus.delete(key);}
  };
  for(const group of groups){
   const wrap=document.createElement('section');wrap.className='nero-nav-group';wrap.dataset.group=group.id;
   const toggle=document.createElement('button');toggle.type='button';toggle.className='nero-nav-toggle';toggle.setAttribute('aria-expanded','true');
   const label=document.createElement('span');label.className='nero-nav-toggle-label';label.textContent=group.label;
   const arrow=document.createElement('span');arrow.className='nero-nav-chevron';arrow.setAttribute('aria-hidden','true');arrow.textContent='⌄';toggle.append(label,arrow);
   const items=document.createElement('div');items.className='nero-nav-items';
   group.items.forEach(key=>appendEntry(items,key));
   if(!items.childElementCount)continue;
   toggle.addEventListener('click',()=>{const open=toggle.getAttribute('aria-expanded')==='true';toggle.setAttribute('aria-expanded',String(!open));items.hidden=open;});
   wrap.append(toggle,items);frag.append(wrap);
  }
  if(buttons.size||submenus.size){
   const wrap=document.createElement('section');wrap.className='nero-nav-group';wrap.dataset.group='other';
   const toggle=document.createElement('button');toggle.type='button';toggle.className='nero-nav-toggle';toggle.setAttribute('aria-expanded','true');
   const label=document.createElement('span');label.className='nero-nav-toggle-label';label.textContent='OUTRAS FERRAMENTAS';
   const arrow=document.createElement('span');arrow.className='nero-nav-chevron';arrow.textContent='⌄';arrow.setAttribute('aria-hidden','true');toggle.append(label,arrow);
   const items=document.createElement('div');items.className='nero-nav-items';
   [...buttons.keys()].forEach(key=>appendEntry(items,key));
   submenus.forEach(menu=>{items.append(menu);});
   toggle.onclick=()=>{const open=toggle.getAttribute('aria-expanded')==='true';toggle.setAttribute('aria-expanded',String(!open));items.hidden=open;};
   wrap.append(toggle,items);frag.append(wrap);
  }
  nav.replaceChildren(frag);nav.dataset.neroOrganized='true';
  const guild=document.getElementById('managerGuildWrap'),scroll=nav.parentElement;
  if(guild&&scroll&&!guild.dataset.neroMoved){scroll.insertBefore(guild,nav);guild.dataset.neroMoved='true';}
 }
 function breadcrumb(){
  const content=document.getElementById('content');if(!content)return;
  const key=activeTab(),info=meta[key]||['Nero','Área do painel Nero.'];
  let head=content.querySelector(':scope > .nero-page-context');
  if(!head){head=document.createElement('header');head.className='nero-page-context';content.prepend(head);}
  head.replaceChildren();
  const crumb=document.createElement('div');crumb.className='nero-breadcrumb';
  crumb.textContent='Nero / '+(groups.find(g=>g.items.includes(key))?.label||'Painel')+' / '+info[0];
  const copy=document.createElement('div');copy.className='nero-context-copy';
  const h=document.createElement('h1');h.textContent=info[0];
  const p=document.createElement('p');p.textContent=info[1]+' As alterações disponíveis nesta tela são aplicadas ao servidor selecionado.';
  copy.append(h,p);head.append(crumb,copy);
 }
 function boot(){
  organize();breadcrumb();
  document.addEventListener('click',e=>{if(e.target.closest('button[data-tab]'))requestAnimationFrame(breadcrumb);});
  const content=document.getElementById('content');
  if(content)new MutationObserver(()=>{if(!content.querySelector(':scope > .nero-page-context'))breadcrumb();}).observe(content,{childList:true});
 }
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot,{once:true});else boot();
})();