'use strict';
// O painel de produção lê exclusivamente a API autenticada. Dados fictícios ficam em /demo.html.
const $=id=>document.getElementById(id);
const state={guild:null,data:null,guilds:[],managedGuilds:[],reauthRequired:false,canEdit:false,tab:'inicio',period:'week',month:null,shift:'Noite',presenceDate:null,offShift:'all',search:'',status:'todos',kind:'todos',reportShift:'todos',roles:null,botEditor:null,botEditorGuild:null,botDraft:null,botLoading:false,botLoadingGuild:null,botError:'',botDirty:false,botShift:'manha',navOrigin:null,recruitKind:'policia',recruitKey:null,recruitData:null,recruitLoading:false,recruitSaving:false,recruitError:'',recruitDirty:false};
const shifts=['Manhã','Tarde','Noite','Madrugada'];
const visibleShifts=()=>state.data?.viewScope==='shift'?shifts.filter(k=>(state.data.allowedShifts||[]).includes(shortShift[k])):shifts;
const api=async (path,options={})=>{const r=await fetch('/api/'+path,{credentials:'same-origin',cache:'no-store',...options,headers:{...(options.body?{'Content-Type':'application/json'}:{}),...(options.headers||{})}});let d;try{d=await r.json()}catch{throw Error(r.status===444?'O servidor de hospedagem encerrou o envio da imagem. Tente novamente com um arquivo menor.':'A API não respondeu em JSON. Confira se a rota da API está publicada na aplicação do site na Discloud (possível erro 404).')}if(!r.ok)throw Error(d.error||`Erro HTTP ${r.status}`);return d};
async function preparePanelImage(file){
 if(file.type==='image/gif'){if(file.size>3.5*1024*1024)throw Error('GIF animado: use um arquivo de até 3,5 MB.');return file;}
 if(!['image/png','image/jpeg','image/webp'].includes(file.type))throw Error('Formato não suportado. Use PNG, JPG, WEBP ou GIF.');
 if(file.size>15*1024*1024)throw Error('A imagem original ultrapassa 15 MB.');
 if(typeof createImageBitmap!=='function')return file.size<=3.5*1024*1024?file:(()=>{throw Error('Seu navegador não permite reduzir esta imagem. Envie uma versão menor.');})();
 const bitmap=await createImageBitmap(file);
 try{
  for(const maxSide of [1600,1280,1024]){
   const scale=Math.min(1,maxSide/Math.max(bitmap.width,bitmap.height)),canvas=document.createElement('canvas');
   canvas.width=Math.max(1,Math.round(bitmap.width*scale));canvas.height=Math.max(1,Math.round(bitmap.height*scale));
   canvas.getContext('2d').drawImage(bitmap,0,0,canvas.width,canvas.height);
   for(const quality of [0.84,0.74,0.64,0.54]){
    const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/webp',quality));
    if(blob&&blob.size<=3.5*1024*1024)return new File([blob],(file.name.replace(/\.[^.]+$/,'')||'nero-painel')+'.webp',{type:'image/webp',lastModified:Date.now()});
   }
  }
  throw Error('Não foi possível reduzir a imagem para o limite seguro de envio.');
 }finally{bitmap.close?.();}
}
function imageUploadField(container,label,value,onChange,purpose='panel'){
 const guildId=state.guild;const box=el('div',undefined,'bot-field nero-image-upload'),title=el('span',label),preview=el('img'),status=el('small','PNG, JPG e WEBP são reduzidos automaticamente. GIF animado: até 3,5 MB.','hint'),input=el('input'),actions=el('div',undefined,'field-row'),remove=el('button','Remover imagem','button ghost');
 input.type='file';input.accept='image/png,image/jpeg,image/webp,image/gif';input.disabled=!state.canEdit;
 preview.alt='Prévia da imagem';preview.style.cssText='display:block;max-width:100%;max-height:180px;object-fit:contain;border-radius:10px;margin:8px 0';
 const refresh=()=>{preview.hidden=!value;if(value)preview.src=value;else preview.removeAttribute('src');remove.hidden=!value};
 refresh();remove.type='button';remove.hidden=!value;remove.disabled=!state.canEdit;
 remove.onclick=()=>{value=null;onChange(null);refresh();status.textContent='Imagem removida. Salve as configurações para confirmar.'};
 input.onchange=async()=>{const file=input.files?.[0];if(!file)return;
  status.textContent='Preparando imagem...';input.disabled=true;
  try{const upload=await preparePanelImage(file);const bytes=new Uint8Array(await upload.arrayBuffer());let binary='';for(let i=0;i<bytes.length;i+=0x8000)binary+=String.fromCharCode(...bytes.subarray(i,i+0x8000));
   status.textContent='Enviando imagem otimizada...';const result=await api('image-upload?guildId='+encodeURIComponent(guildId),{method:'POST',body:JSON.stringify({fileName:upload.name,mimeType:upload.type,data:btoa(binary),purpose})});
   value=result.url;onChange(value);refresh();status.textContent='Imagem anexada a este servidor. Salve as configurações para aplicar.';
  }catch(e){status.textContent=e.message}finally{input.disabled=!state.canEdit;input.value=''}
 };
 box.append(title,preview,input,actions,status);actions.append(remove);container.append(box);return box;
}
const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n};
// Caixas escuras acessíveis para avisos e confirmações da plataforma.
function uiModal({title='Confirmação',message='',confirmLabel='Continuar',cancelLabel='Voltar'}={}){
 const dialog=$('siteDialog');
 if(!dialog||typeof dialog.showModal!=='function'){
  return Promise.resolve(cancelLabel?window.confirm(message):(window.alert(message),true));
 }
 return new Promise(resolve=>{
  if(dialog.open)dialog.close();
  $('dialogTitle').textContent=title;
  $('dialogMessage').textContent=message;
  $('dialogAccept').textContent=confirmLabel;
  $('dialogCancel').hidden=!cancelLabel;
  if(cancelLabel)$('dialogCancel').textContent=cancelLabel;
  let result=false;
  const finish=ok=>{result=ok;if(dialog.open)dialog.close()};
  $('dialogAccept').onclick=()=>finish(true);
  $('dialogCancel').onclick=()=>finish(false);
  $('dialogClose').onclick=()=>finish(false);
  dialog.addEventListener('close',()=>resolve(result),{once:true});
  dialog.showModal();
 });
}
const uiNotice=(message,title='Atenção')=>uiModal({title,message,confirmLabel:'Entendi',cancelLabel:null});
const fmt=m=>{const n=Math.max(0,Math.floor(Number(m)||0));return `${Math.floor(n/60)}h ${String(n%60).padStart(2,'0')}min`};
const formatDateBR=iso=>/^(\d{4})-(\d{2})-(\d{2})$/.test(iso||'')?iso.replace(/^(\d{4})-(\d{2})-(\d{2})$/,'$3/$2/$1'):(iso||'—');
const ymd=d=>{const parts=new Intl.DateTimeFormat('en-GB',{timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date(d));const p=Object.fromEntries(parts.map(x=>[x.type,x.value]));return `${p.year}-${p.month}-${p.day}`};
const today=()=>ymd(new Date());
const firstWeek=()=>{const n=new Date(`${today()}T12:00:00-03:00`),diff=(n.getUTCDay()+6)%7;n.setUTCDate(n.getUTCDate()-diff);return ymd(n)};
const inPeriod=c=>{if(state.period==='all')return true;const date=ymd(c.started_at);if(state.period==='month')return date.slice(0,7)===(state.month||today().slice(0,7));return date>=firstWeek()&&date<=today()};
const valid=c=>c.status==='Validado';
const active=c=>c.status==='Ativo';
const totaled=(cards,kind)=>cards.filter(c=>valid(c)&&(!kind||c.kind===kind)).reduce((n,c)=>n+(Number(c.duration_minutes)||0),0);
const members=()=>new Map((state.data?.members||[]).map(m=>[m.user_id,m]));
const cards=()=>state.data?.cards||[];
const person=(m,detail,badge,tone)=>{const r=el('div',undefined,'list-row'),p=el('div',undefined,'person'),a=m?.avatar_url?el('img'):el('div',(m?.display_name||'?').slice(0,1).toUpperCase());a.className='avatar';if(m?.avatar_url){a.src=m.avatar_url;a.alt='';a.onerror=()=>{a.removeAttribute('src');a.alt='?'}}p.append(a);const t=el('div');t.append(el('strong',m?.display_name||m?.user_id||'Membro não identificado'),el('small',detail));p.append(t);r.append(p,el('span',badge,`pill ${tone||''}`));return r};
const note=(target,msg,cls='empty')=>target.append(el('p',msg,cls));
const option=(text,value)=>{const o=el('option',text);o.value=value??text;return o};
function select(label,values,selected,fn){const lab=el('label',label),s=el('select');for(const [name,v] of values)s.append(option(name,v));s.value=selected;s.onchange=()=>fn(s.value);lab.append(s);return lab}
const shortShift={Manhã:'manha',Tarde:'tarde',Noite:'noite',Madrugada:'madrugada'};
const weekdays=['Dom','Seg','Ter','Qua','Qui','Sex','Sáb'];
const dayOf=date=>new Date(date+'T12:00:00Z').getUTCDay();
const offFor=(date,shift)=>{const off=state.data?.settings?.time_off||{},weekly=off.weekly||{all:[0]},day=dayOf(date);
 return (weekly.all||[]).includes(day)||(weekly[shift]||[]).includes(day)||(off.dates||[]).some(x=>x.date===date&&(x.shift==='all'||x.shift===shift));};
const requiredHours=()=>{const n=state.data?.settings?.bot_config?.requiredHours;return Number.isInteger(n)&&n>=1&&n<=24?n:2};
const requiredMinutes=()=>requiredHours()*60;
const official=(shift)=>{const roles=state.data?.settings?.shift_roles?.[shift]||[];
 return (state.data?.members||[]).filter(m=>(m.role_ids||[]).some(id=>roles.includes(id)));};
const attendanceRecord=(date,shift,user)=>{const key=shortShift[shift];return (state.data?.attendance||[]).find(x=>x.day===date&&x.shift===key&&x.user_id===user)};
const gapDate=(date,n)=>{const d=new Date(date+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10)};
function consecutive(user,shift,date){const sorted=(state.data?.attendance||[]).filter(x=>x.user_id===user&&x.shift===shortShift[shift]&&x.day<=date).sort((a,b)=>b.day.localeCompare(a.day));
 let count=0;for(const d of sorted){if(d.status==='folga')break;if(d.status==='falta')count++;else break}return count;
}
function presence(){const filters=$('filters'),rows=$('rows'),date=state.presenceDate||today(),shift=state.shift,list=official(shift),byId=members();
 filters.append(select('Turno',visibleShifts().map(x=>[x,x]),shift,v=>{state.shift=v;render()}));
 const field=el('label','Dia'),input=el('input');input.type='date';input.value=date;input.max=today();input.onchange=()=>{state.presenceDate=input.value;render()};field.append(input);filters.append(field);
 filters.append(el('p','Os membros vêm dos cargos configurados no bot. Dias sem escala histórica confirmada não são tratados como faltas. O turno atual só é considerado encerrado após o horário final.','hint'));
 const summary={cumpriu:0,agora:0,falta:0,pendente:0,folga:0};const lines=[];
 for(const m of list){const saved=attendanceRecord(date,shift,m.user_id),work=(state.data.cards||[]).filter(c=>c.user_id===m.user_id&&c.shift===shift&&c.kind==='Normal'&&ymd(c.started_at)===date),activeWork=work.some(c=>c.status==='Ativo');
 const minutes=work.filter(c=>c.status==='Validado').reduce((n,c)=>n+(Number(c.duration_minutes)||0),0);
 let status=saved?.status|| (offFor(date,shortShift[shift])?'folga':minutes>=requiredMinutes()?'cumpriu':activeWork?'agora':minutes>0?'incompleta':'sem dados');
 if(!saved&&date===today()&&!offFor(date,shortShift[shift])){if(activeWork)status='agora';else if(minutes>=requiredMinutes())status='cumpriu';else status='aguardando';}
 if(!summary[status])summary[status]=0;summary[status]++;
 lines.push({m,status,minutes:saved?.minutes??minutes,streak:consecutive(m.user_id,shift,date)});
 }
 const headline=el('div',undefined,'field-row');headline.append(el('div',`Turno ${shift} • ${date}`,'group-title'),el('div',`Cumpriram: ${summary.cumpriu||0} · Trabalhando: ${summary.agora||0} · Faltas confirmadas: ${summary.falta||0}`,'muted-small'));rows.append(headline);
 if(!list.length){note(rows,'Nenhum membro possui o cargo deste turno.');return}
 const statusText={cumpriu:'Meta cumprida',agora:'Em serviço',falta:'Falta',incompleta:`Abaixo de ${requiredHours()} horas`,pendente:'Justificativa em análise',justificada:'Justificada',folga:'Folga',aguardando:'Turno em andamento','sem dados':'Sem registro confirmado'};
 for(const item of lines.sort((a,b)=>({falta:0,incompleta:1,pendente:2,cumpriu:4}[a.status]??3)-({falta:0,incompleta:1,pendente:2,cumpriu:4}[b.status]??3))){
 const tone=item.status==='falta'?'bad':['cumpriu','justificada','folga'].includes(item.status)?'good':'';
 rows.append(person(item.m,`${statusText[item.status]||item.status} · ${fmt(item.minutes)} normais · ${item.streak} falta(s) consecutiva(s)`,statusText[item.status]||item.status,tone));
 }
 if(state.data?.isBotOwner||state.canEdit){
  const b=el('button','Simular advertências pelo site (sem aplicar)','button ghost');
  const outcome=el('div',undefined,'warning-note');
  b.onclick=async()=>{b.disabled=true;outcome.replaceChildren(el('p','Conferindo faltas, folgas e justificativas...'));
   try{const result=await api('warnings-preview?guildId='+encodeURIComponent(state.guild));
    outcome.replaceChildren(el('strong',`${result.approvals.length} autorização(ões) possível(is) · Simulação segura`));
    const people=members();for(const item of result.approvals.slice(0,30)){
      outcome.append(person(people.get(item.userId)||{user_id:item.userId},`${item.evidenceDays.join(' e ')} · turno ${item.shift}`, 'Avaliação', ''));
    }
    if(!result.approvals.length)outcome.append(el('p','Nenhuma dupla de faltas consecutivas confirmadas está elegível no momento.'));
    outcome.append(el('small','Esta consulta NÃO atribui cargo, não registra advertência e não envia mensagens.'));
   }catch(e){outcome.replaceChildren(el('p',e.message,'error'))}finally{b.disabled=false}
  };rows.append(b,outcome);
 }
}
function monthly(){const rows=$('rows'),filters=$('filters'),month=state.month||today().slice(0,7),all=cards().filter(c=>c.status==='Validado'&&ymd(c.started_at).slice(0,7)===month);const map=members();
 filters.append(el('p',`Mês selecionado: ${month}. Contadores recomeçam em zero a cada mês sem apagar os meses anteriores.`, 'hint'));
 filters.append(select('Turno',shifts.map(x=>[x,x]),state.shift,v=>{state.shift=v;render()}));
 const roster=official(state.shift);rows.append(el('h3',`Horas dos membros • ${state.shift}`,'month-title'));
 for(const m of roster){const mine=all.filter(c=>c.user_id===m.user_id);const normal=totaled(mine,'Normal'),extra=totaled(mine,'Extra');rows.append(person(m,`${fmt(normal)} normais · ${fmt(extra)} extras`,fmt(normal+extra),normal>=requiredMinutes()?'good':''))}
 if(!roster.length)note(rows,'Nenhum membro deste turno possui cargo configurado atualmente.');
 rows.append(el('p','O histórico utiliza os cartões registrados pelo bot. Cartões em andamento não são contabilizados como finalizados.','muted-small'));
}
function justificationHistory(){const rows=$('rows'),all=state.data?.justifications||[],map=members();if(state.canEdit){const configure=el('button','⚙️ Configurar painel de justificativas pelo site','button');configure.type='button';configure.onclick=()=>openTab('bot-justificativas');rows.append(configure)}rows.append(el('h3','Justificativas registradas','section-title'));
 for(const j of all.slice(0,250)){rows.append(person(map.get(j.user_id)||{user_id:j.user_id},`${formatDateBR(j.day)} · ${j.shift} · ${j.reason}`,j.status==='approved'?'Aprovada':j.status==='rejected'?'Recusada':'Em análise',j.status==='approved'?'good':j.status==='rejected'?'bad':''))}
 if(!all.length)note(rows,'Nenhuma justificativa registrada.');else rows.append(el('p','Aprovada: falta abonada e fora das advertências. Pendente: bloqueia advertências durante a análise. Recusada: falta não abonada.','hint'));
}
function warnings(){const rows=$('rows'),all=state.data?.warnings||[],map=members();rows.append(el('h3','Histórico de advertências','section-title'));
 for(const w of all.slice(0,250))rows.append(person(map.get(w.user_id)||{user_id:w.user_id},`${formatDateBR(w.day)} · ${w.shift} · ${w.reason}`,`Nível ${w.level} · ${w.status==='active'?'Ativa':'Revogada'}`,w.status==='active'?'bad':'good'));
 if(!all.length)note(rows,'Nenhuma advertência registrada.');
}
function timeOff(){const filters=$('filters'),rows=$('rows'),off=state.data?.settings?.time_off||{weekly:{all:[0]},dates:[]},shift=state.offShift||'all';
 filters.append(el('p','As folgas evitam contagem de faltas e advertências. Podem ser gerais ou específicas para um turno.','hint'));
 filters.append(select('Aplicar folga em',[['Todos os turnos','all'],['Manhã','manha'],['Tarde','tarde'],['Noite','noite'],['Madrugada','madrugada']],shift,v=>{state.offShift=v;render()}));
 const weekdaysTitle=el('h3','Folgas fixas na semana','section-title');rows.append(weekdaysTitle);
 const checks=el('div',undefined,'weekdays'),days=new Set(off.weekly?.[shift]||[]);
 weekdays.forEach((name,n)=>{const label=el('label',name,'weekday'),checkbox=el('input');checkbox.type='checkbox';checkbox.value=String(n);checkbox.checked=days.has(n);checkbox.disabled=!state.canEdit;label.prepend(checkbox);checks.append(label)});rows.append(checks);
 const save=el('button','Salvar folgas semanais','button');save.disabled=!state.canEdit;save.onclick=async()=>{
  const next=JSON.parse(JSON.stringify(off));next.weekly??={all:[0]};next.weekly[shift]=[...checks.querySelectorAll('input:checked')].map(x=>Number(x.value));save.disabled=true;
  try{await api('time-off?guildId='+encodeURIComponent(state.guild),{method:'POST',body:JSON.stringify(next)});await load()}catch(e){note(rows,e.message,'error')}finally{save.disabled=false}
 };rows.append(save);
 rows.append(el('h3','Folga em uma data específica','section-title'));
 const day=el('input');day.type='date';day.value=today();day.disabled=!state.canEdit;const form=el('div',undefined,'field-row');const label=el('label','Selecionar data');label.append(day);
 const add=el('button','Adicionar dia de folga','button');add.disabled=!state.canEdit;add.onclick=async()=>{if(!day.value)return;const next=JSON.parse(JSON.stringify(off));next.dates??=[];next.dates.push({date:day.value,shift});try{await api('time-off?guildId='+encodeURIComponent(state.guild),{method:'POST',body:JSON.stringify(next)});await load()}catch(e){note(rows,e.message,'error')}};form.append(label,add);rows.append(form);
 const list=el('div');for(const item of off.dates||[]){const r=el('div',undefined,'list-row');r.append(el('span',`${formatDateBR(item.date)} • ${item.shift==='all'?'Todos os turnos':item.shift}`));
  if(state.canEdit){const remove=el('button','Remover','button ghost');remove.onclick=async()=>{try{await api('time-off?guildId='+encodeURIComponent(state.guild),{method:'POST',body:JSON.stringify({...off,dates:off.dates.filter(d=>d.date!==item.date||d.shift!==item.shift)})});await load()}catch(e){note(rows,e.message,'error')}};r.append(remove)}list.append(r)}rows.append(list);
 if(!state.canEdit)rows.append(el('p','Somente o dono ou um Administrador do Discord pode alterar folgas. O dono global do bot não pode editar servidores alheios sem autorização.','warning-note'));
}
const tabInfo={
 inicio:['Nero Bot · Visão geral','Selecione um dos sistemas disponíveis'],
 sistemas:['Central de Sistemas','Escolha qual sistema deseja utilizar'],
 bateponto:['Bate-ponto','Cartões, equipes, justificativas, relatórios, logs e configurações reunidos'],
 metas:['Metas diárias','Configurações, comprovantes, análises e fechamento diário'],
 boletins:['Central de Boletins','Canais de publicação e cargos autorizados para cada formulário'],

 recrutamento:['Recrutamento','Configurações, liberação de provas e candidatos.'],
 'recruitment-review':['Correção de provas','Revise respostas, atribua notas e publique os resultados do recrutamento.'],

 provas:['Central de Provas','Provas gerenciadas no Discord'],
 atualizacoes:['Atualizações do Nero','Canal permanente, novas versões e histórico de comunicados'],
 jornada:['Jornada e cartões','Acompanhe turnos, presença e horas registradas'],
 resultados:['Resultados e relatórios','Ranking, membros e consultas em telas separadas'],
 administracao:['Administração','Justificativas, advertências, folgas e auditoria'],
 configuracoes:['Configurar bot','Painéis, cargos, canais e preferências do servidor'],
 servidores:['Meus servidores','Consulte e alterne seus ambientes autorizados'],
 comunicados:['Publicar comunicado','Escolha o canal e publique uma mensagem pelo Nero Bot'],
 ranking:['Ranking','Horas validadas por membro e período'],
 presenca:['Controle de presença','Membros por turno, jornadas e ausências confirmadas'],
 mensal:['Histórico mensal','Consulte cada mês sem perder os anteriores'],
 turno:['Turnos','Cargos e jornada de cada turno'],
 ativos:['Em serviço','Cartões atualmente em andamento'],
 cancelados:['Cancelamentos','Auditoria dos cartões cancelados'],
 justificativas:['Justificativas','Solicitações enviadas pelo Discord e decisões'],
 advertencias:['Advertências','Histórico de advertências do servidor'],
 folgas:['Folgas','Folgas semanais e datas específicas'],
 relatorios:['Relatórios','Histórico com pesquisa e filtros'],
 membros:['Membros','Somente usuários com cargo de turno'],
 permissoes:['Permissões','Autorize cargos a acessar o painel'],
 laboratorio:['Laboratório do dono','Teste configurações com segurança, sem mudar dados reais'],
 'site-preferencias':['Preferências do site','Navegação, visual e atualização do painel'],
 'bot-geral':['Regras do ponto','Meta global de horas, modo de ponto, fuso e tamanho da equipe'],
 'bot-turnos':['Turnos ativos','Horários, cargos, responsáveis e canal de log individual de cada turno'],
 'bot-canais':['Canais gerais','Auditoria e canal de resumo geral de presença; os logs individuais ficam em cada turno'],
 'bot-painel':['Painel de bate-ponto','Título, descrição e GIF do painel de ponto'],
 'bot-justificativas':['Configuração de justificativas','Canais de análise, histórico e aparência do painel'],
 'bot-reunioes':['Reuniões V2','Presença, faltas e justificativas independentes'],
 'bot-atendimento':['Atendimento','Histórico e situação dos tickets'],
 'boasvindas':['Boas-vindas e saída','Configurações exclusivas de entrada e saída do servidor'],
 'bot-boasvindas':['Configurações de boas-vindas','Canais, mensagens e identidade visual de entrada e saída'],
 'bot-alertas':['Avisos de ponto','Comprovantes enviados por mensagem privada'],
 'bot-atendimento-config':['Configuração do Atendimento','Categoria, cargos, opções, limites e aparência dos tickets'],
 'bot-registro-config':['Configuração do Registro','Formulário, cargo de aprovado, TAG automática, LOG, banner e histórico'],
 'bot-reunioes-config':['Logs e canais de reuniões','Canal de avisos, categoria e relatórios'],
 'bot-reunioes-painel':['Painel e publicação de reuniões','Banner, prévia e publicação da central no Discord'],
 'bot-hierarquia':['Configuração da Hierarquia','Cargos, gestores, publicação e aparência do efetivo'],
 'bot-competicoes':['Configuração de Competições','Canais, cargos autorizados e notificações'],
 'bot-boletins':['Configuração de Boletins','Canais e cargos dos formulários'],
 'bot-relatorios':['Resumo geral de presença / APF','Canal e ativação do resumo consolidado de presença'],
 'bot-logs':['Central de logs do bot','Trilha de auditoria unificada dos sistemas e ações registradas pelo Nero Bot']
};
// Os sistemas são agrupados por função. Cada ferramenta mantém sua tela independente.
const moduleDefs={
 sistemas:{title:'Central de Sistemas',intro:'Selecione uma função para este servidor. Cada sistema tem sua própria área, sem misturar seus dados.',icon:'ico-spark',items:[
  ['bateponto','Bate-ponto · Sistema completo','Equipes, cartões, turnos, justificativas, logs, relatórios e todas as configurações.','ico-clock'],
  ['bot-reunioes','Reuniões V2','Presenças, faltas e justificativas de reuniões.','ico-calendar'],
  ['bot-atendimento','Atendimento','Tickets e situação dos atendimentos.','ico-users'],
  ['bot-registro-config','Registro','Formulário, aprovação, TAG, cargo, LOG, banner e histórico de registros.','ico-file'],
  ['boasvindas','Boas-vindas e saída','Mensagens automáticas, canais e identidade visual.','ico-users'],


  ['recrutamento','Recrutamento','Candidaturas, perguntas abertas, tickets privados e aprovação.','ico-users'],
  ['provas','Provas da Academia','Avaliações acadêmicas, questões e resultados, independentes do recrutamento.','ico-file'],
  ['atualizacoes','Atualizações oficiais','Defina um canal e publique novidades permanentes do Nero no Discord.','ico-file'],
  ['gestao','Gestão de cargos','Novo sistema de promoções e rebaixamentos.','ico-shield']]},
 boasvindas:{title:'Boas-vindas e saída',intro:'Configurações independentes para mensagens de entrada e saída do servidor.',icon:'ico-users',items:[['bot-boasvindas','Configurações de boas-vindas','Canais, mensagens, cores, banner e animações.','ico-users']]},
 bateponto:{title:'Bate-ponto · Sistema completo',intro:'Tudo do Bate-ponto em uma única função: equipe, turnos, horas normais e extras, cartões ativos e cancelados, justificativas, advertências, relatórios, logs, painéis e configurações.',icon:'ico-clock',items:[
  ['jornada','Jornada e equipes','Controle de presença, turnos, cartões e horas normais ou extras.','ico-clock'],
  ['ativos','Cartões ativos','Acompanhe as equipes em serviço.','ico-activity'],
  ['resultados','Ranking e relatórios','Histórico de pontos, membros e total de horas.','ico-bar'],
  ['administracao','Justificativas e auditoria','Justificativas, advertências, folgas e cancelamentos.','ico-shield'],
  ['justificativas','Histórico de justificativas','Solicitações e decisões recebidas do Discord.','ico-list'],
  ['cancelados','Cartões cancelados','Auditoria dos cancelamentos e motivos.','ico-x'],
  ['bot-geral','Configurar Bate-ponto','Todos os ajustes e painéis do sistema em um só lugar.','ico-settings'],
  ['bot-painel','Painel de ponto no Discord','Título, descrição e GIF do bate-ponto.','ico-clock'],
  ['bot-justificativas','Configuração de justificativas','Canais de análise e logs, título, descrição e GIF em uma única tela.','ico-file'],
  ['bot-canais','Canais gerais e auditoria','Canal de resumo geral de presença e auditoria. Cada turno mantém seu próprio log.','ico-shield'],
  ['bot-turnos','Turnos ativos','Horários, cargos, responsáveis e log separado de cada turno.','ico-calendar'],
  ['bot-geral','Regras e convites','Configure a meta global, equipes, convites e regras do ponto.','ico-users']]},

 recrutamento:{title:'Recrutamento',intro:'Processo seletivo independente: candidatos, perguntas, tickets, aprovação e publicação.',icon:'ico-users',items:[['recruitment-review','Análise de candidatos','Revise respostas do processo seletivo e publique os resultados.','ico-file']]},
 jornada:{title:'Central de Horas · Tradicional',intro:'Bate-ponto por equipe e turno, com horas normais, extras e cartões registrados. As regras e os dados atuais foram preservados.',icon:'ico-clock',items:[
  ['presenca','Controle de presença','Acompanhe a meta diária, os turnos e as ausências confirmadas.','ico-check'],
  ['turno','Escalas e turnos','Membros do turno e horas extras realizadas.','ico-clock'],
  ['ativos','Em serviço','Veja os cartões que estão em andamento.','ico-activity'],
  ['mensal','Histórico mensal','Consulte horas normais e extras de cada mês.','ico-calendar']]},
 resultados:{title:'Resultados e relatórios',intro:'Ranking, membros e histórico em sistemas separados.',icon:'ico-bar',items:[
  ['membros','Membros','Lista de integrantes por cargo e horas registradas.','ico-users'],
  ['ranking','Ranking','Classificação por horas normais e extras validadas.','ico-bar'],
  ['relatorios','Relatórios','Pesquisa de cartões, filtros e consulta de jornadas.','ico-file']]},
 administracao:{title:'Administração',intro:'Acompanhe solicitações e auditorias em espaços separados.',icon:'ico-shield',items:[
  ['justificativas','Justificativas','Histórico de solicitações recebidas pelo bot.','ico-list'],
  ['advertencias','Advertências','Consulte as advertências e seus níveis.','ico-alert'],
  ['folgas','Folgas','Configure folgas fixas e dias específicos, conforme suas permissões.','ico-calendar'],
  ['cancelados','Cancelamentos','Auditoria dos cartões de ponto cancelados.','ico-x']]},
 configuracoes:{title:'Central de configurações',intro:'Configurações do bot e do site reunidas e organizadas, com acesso por busca e categorias.',icon:'ico-settings',items:[
  ['bot-geral','Horas obrigatórias e regras do ponto','Configure a meta única, equipes, convites e fuso.','ico-clock'],
  ['bot-turnos','Turnos ativos','Horários, cargos, responsáveis e log individual de cada turno.','ico-calendar'],
  ['bot-canais','Canais e cargos','Configure auditoria, presença e canais operacionais.','ico-shield'],
  ['bot-painel','Painel de bate-ponto','Personalize o painel principal do ponto.','ico-clock'],
  ['bot-justificativas','Justificativas','Configure análise, logs e aparência do painel em uma única tela.','ico-file'],

  ['bot-alertas','Avisos e notificações','Mensagens privadas, comprovantes e regras automáticas.','ico-alert'],
  ['bot-atendimento-config','Atendimento · Configurações','Cargos, categorias, opções e comportamento dos tickets.','ico-users'],
  ['bot-reunioes-config','Reuniões · Configurações','Canais, categoria e relatórios.','ico-calendar'],
  ['bot-hierarquia','Hierarquia · Configurações','Cargos, gestores, ordem e publicação do efetivo.','ico-shield'],
  ['bot-competicoes','Competições · Configurações','Canais, cargos, avisos e identidade visual.','ico-bar'],
  ['bot-registro-config','Registro','Formulário, aprovação, cargos, TAG e histórico.','ico-file'],
  ['bot-boasvindas','Boas-vindas','Entrada, saída, convites, boosts e log geral.','ico-users'],
  ['bot-reunioes-painel','Publicar reunião','Banner e publicação da central de reuniões.','ico-calendar'],
  ['metas','Metas','Entregas, comprovantes, canais e responsáveis.','ico-bar'],
  ['recrutamento','Recrutamento','Perguntas, cargos de aprovação e canais.','ico-users'],
  ['bot-boletins','Boletins · Configurações','Canais e permissões de cada formulário.','ico-file'],
  ['bot-relatorios','Relatórios / APF','Canal de publicação e relatórios automáticos por turno.','ico-file'],
  ['folgas','Folgas por turno','Defina dias de folga por turno ou para todo o servidor.','ico-calendar'],
  ['advertencias','Histórico de advertências','Consulte os níveis registrados pelo bot.','ico-alert'],
  ['cancelados','Auditoria dos cartões','Consulte pontos cancelados e os motivos registrados.','ico-file'],
  ['site-preferencias','Preferências do site','Organize sua página inicial, visual e atualização automática.','ico-settings'],
  ['permissoes','Acesso ao site','Escolha cargos com acesso aos relatórios.','ico-settings'],
  ['servidores','Trocar servidor','Escolha outro ambiente, se houver mais de um.','ico-users'],
  ['laboratorio','Laboratório do dono','Simule regras sem alterar registros reais.','ico-spark']]}
};
const parentTab=tab=>{
 if(tab==='bot-justificativas')return 'justificativas';
 if(tab==='configuracoes')return 'inicio';
 if(['bateponto','bot-reunioes','bot-atendimento','bot-registro-config'].includes(tab))return 'sistemas';
 if(['boasvindas','bot-boasvindas'].includes(tab))return 'boasvindas';
 if(['jornada','resultados','administracao','configuracoes'].includes(tab))return 'bateponto';
 return (state.navOrigin&&moduleDefs[state.navOrigin]?.items.some(item=>item[0]===tab)?state.navOrigin:null)||Object.keys(moduleDefs).find(key=>key!=='sistemas'&&moduleDefs[key].items.some(item=>item[0]===tab))||null;
};
const pointPages=new Set(['bateponto','jornada','resultados','administracao','configuracoes','ativos','cancelados','justificativas','advertencias','folgas','ranking','presenca','turno','mensal','relatorios','membros','permissoes','laboratorio','bot-geral','bot-turnos','bot-canais','bot-painel','bot-alertas','bot-atendimento-config','bot-registro-config','bot-reunioes-config','bot-reunioes-painel','bot-hierarquia','bot-competicoes','bot-boletins','bot-relatorios','site-preferencias']);
const allowedFeature=tab=>tab!=='bot-cursos'&&(!['comunicados','atualizacoes','provas','recruitment-review'].includes(tab)||state.canEdit)&&(!tab.startsWith('bot-')||state.canEdit)&&(tab!=='permissoes'||state.canEdit)&&(tab!=='laboratorio'||!!state.data?.isBotOwner)&&(state.data?.viewScope!=='shift'||(!tab.startsWith('bot-')&&!['folgas','permissoes','laboratorio'].includes(tab)));
function svgIcon(symbol){const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.classList.add('ico');svg.setAttribute('aria-hidden','true');const use=document.createElementNS('http://www.w3.org/2000/svg','use');use.setAttribute('href','#'+symbol);svg.append(use);return svg}
function moduleCard({tab,title,description,icon,meta}){
 const b=el('button',undefined,'feature-card');b.type='button';b.setAttribute('aria-label',`Abrir ${title}`);
 const symbol=el('span',undefined,'feature-symbol');symbol.append(svgIcon(icon));const main=el('span',undefined,'feature-info');main.append(el('strong',title),el('small',description));
 const arrow=el('span',undefined,'feature-arrow');arrow.append(svgIcon('ico-arrow'));b.append(symbol,main,arrow);
 if(meta)b.append(el('span',meta,'feature-meta'));b.onclick=()=>openTab(tab);return b;
}
function moduleMetric(tab){const d=state.data||{};if(moduleDefs[tab]?.comingSoon)return 'Em preparação';switch(tab){case 'presenca':return `${(d.members||[]).length} membros`;case 'ativos':return `${cards().filter(active).length} ativos`;case 'membros':return `${(d.members||[]).length} membros`;case 'justificativas':return `${(d.justifications||[]).filter(x=>x.status==='pending').length} pendentes`;case 'advertencias':return `${(d.warnings||[]).length} registros`;case 'servidores':return `${state.guilds.length} ambiente(s)`;default:return ''}}

// Publicação de painel Discord sem liberar inscrições no site público.
const recruitmentPanelUI={guild:null,channels:null,selected:'',loading:false,error:'',sending:false,lastSentUrl:''};
function renderRecruitmentPublish(rows,guild){
 const cache=recruitmentPanelUI;
 if(cache.guild!==guild){
  cache.guild=guild;cache.channels=null;cache.selected='';cache.loading=false;cache.error='';cache.sending=false;cache.lastSentUrl='';
 }
 const section=el('section',undefined,'recruit-editor');
 section.append(el('h3','Painel de recrutamento no Discord'),
  el('p','Escolha um canal e publique o painel Components V2 com GIF, emojis, duração da prova e botões Participar, Pegar meu ID e Aprovados. Publicar não abre inscrições.'));
 const panelPreview=makeDiscordPreview('recrutamento',()=>({title:'📋 NERO BOT · RECRUTAMENTO',description:'Bem-vindo ao Sistema Oficial de Recrutamento. Clique em Participar para iniciar sua candidatura.'}));
 section.append(panelPreview.root);panelPreview.refresh();
 rows.append(section);
 if(cache.channels===null&&!cache.loading&&!cache.error){
  cache.loading=true;
  api('index?centralRoute=announce-channels&guildId='+encodeURIComponent(guild))
   .then(data=>{if(cache.guild===guild){cache.channels=Array.isArray(data.channels)?data.channels:[];cache.error='';}})
   .catch(err=>{if(cache.guild===guild)cache.error=err.message||'Erro ao listar os canais';})
   .finally(()=>{if(cache.guild===guild){cache.loading=false;if(['recrutamento','recruitment-review'].includes(state.tab))render();}});
 }
 if(cache.loading){section.append(el('p','Carregando os canais do Discord...','hint'));return;}
 if(cache.error){
  section.append(el('p',cache.error,'error'));
  const retry=el('button','Tentar novamente','button ghost');
  retry.type='button';retry.onclick=()=>{cache.error='';render()};section.append(retry);return;
 }
 if(!cache.channels||!cache.channels.length){
  section.append(el('p','Nenhum canal de texto disponível neste servidor.','warning-note'));return;
 }
 const label=el('label',undefined,'bot-field');label.append(el('span','Canal para publicar'));
 const select=el('select');
 const placeholder=el('option','Selecione um canal');placeholder.value='';select.append(placeholder);
 for(const channel of cache.channels){
  const option=el('option','#'+channel.name+(channel.kind==='anúncios'?' · anúncios':''));
  option.value=channel.id;select.append(option);
 }
 if(!cache.channels.some(c=>c.id===cache.selected))cache.selected='';
 select.value=cache.selected;
 label.append(select);section.append(label);
 const publish=el('button',cache.sending?'Publicando...':'Publicar painel no Discord','button');
 publish.type='button';publish.disabled=cache.sending||!cache.selected;
 select.onchange=()=>{cache.selected=select.value;publish.disabled=cache.sending||!cache.selected;};
 publish.onclick=async()=>{
  if(cache.sending||!cache.selected)return;
  cache.sending=true;publish.disabled=true;publish.textContent='Publicando...';
  try{
   const result=await api('index?centralRoute=recruitment-panel&guildId='+encodeURIComponent(guild),{
    method:'POST',body:JSON.stringify({channelId:cache.selected,kind:state.recruitKind})
   });
   cache.lastSentUrl=result.url||'';
   await uiNotice('Painel enviado para o canal escolhido. As inscrições continuam fechadas.','Painel publicado');
  }catch(err){await uiNotice(err.message||'Falha ao publicar o painel','Publicação não realizada')}
  finally{cache.sending=false;if(cache.guild===guild&&state.tab==='recrutamento')render();}
 };
 section.append(publish);
 if(cache.lastSentUrl){
  const link=document.createElement('a');link.href=cache.lastSentUrl;link.target='_blank';
  link.rel='noopener noreferrer';link.className='button';
  link.textContent='Ver painel publicado no Discord ↗';section.append(link);
 }
}
// Controle de abertura/encerramento. Autorização sempre refeita no backend pelo Discord.
const recruitmentReleaseUI={guild:null,data:null,access:null,loading:false,accessLoading:false,accessError:false,error:'',busy:false,kind:'policia',windowMinutes:120};
function renderRecruitmentRelease(rows,guild){
 const cache=recruitmentReleaseUI;
 if(cache.guild!==guild){cache.guild=guild;cache.data=null;cache.access=null;cache.loading=false;cache.accessLoading=false;cache.accessError=false;cache.error='';cache.busy=false;}
 const box=el('section',undefined,'recruit-editor');
 box.append(el('h3','🔓 Central de liberação de provas'));
 rows.append(box);
 if(!cache.data&&!cache.loading&&!cache.error){
  cache.loading=true;
  api('index?centralRoute=recruitment-round&guildId='+encodeURIComponent(guild))
   .then(d=>{if(cache.guild===guild){cache.data=d;cache.error='';}})
   .catch(e=>{if(cache.guild===guild)cache.error=e.message||'Falha ao consultar a liberação';})
   .finally(()=>{if(cache.guild===guild){cache.loading=false;if(['recrutamento','recruitment-review'].includes(state.tab))render();}});
 }
 if(cache.loading){box.append(el('p','Conferindo permissões e estado do recrutamento...'));return}
 if(cache.error){
  if(!state.canEdit)return;
  box.append(el('p',cache.error,'warning-note'));
  const retry=el('button','Atualizar status','button ghost');retry.onclick=()=>{cache.error='';render()};box.append(retry);return;
 }
 const data=cache.data;if(!data)return;
 const live=data.liveRound;
 const summary=live?'🟢 Inscrições abertas · '+(live.kind==='policia'?'Polícia RP':'Organização RP'):
  '🔴 Nenhuma prova aberta neste servidor';
 box.append(el('p',summary,'recruit-count'));
 if(live){
  const closes=new Date(live.closes_at);
  const info=el('p','Fecha automaticamente em '+closes.toLocaleString('pt-BR')+
   ' · tempo por candidato: '+live.duration_minutes+' minutos','hint');
  box.append(info);
 }else box.append(el('p','Para liberar: salve as perguntas, escolha a categoria e o tempo de inscrição, depois clique em Abrir prova.','hint'));
 const fields=el('div',undefined,'recruit-actions');
 const kindLabel=el('label',undefined,'recruit-score');kindLabel.append(el('span','📋 Qual prova liberar?'));
 const kindSel=el('select');
 for(const [v,label] of [['policia','Polícia RP'],['organizacao','Organização RP']]){
  const opt=el('option',label);opt.value=v;kindSel.append(opt);
 }
 kindSel.value=cache.kind;kindSel.disabled=!!live;
 kindSel.onchange=()=>{cache.kind=kindSel.value};kindLabel.append(kindSel);fields.append(kindLabel);
 const timeLabel=el('label',undefined,'recruit-score');timeLabel.append(el('span','⏰ Inscrições abertas por'));
 const timeSel=el('select');
 for(const m of [30,60,120,180,240,360,720,1440]){
  const opt=el('option',m<60?m+' minutos':m/60+' hora(s)');opt.value=String(m);timeSel.append(opt);
 }
 timeSel.value=String(cache.windowMinutes);timeSel.disabled=!!live;
 timeSel.onchange=()=>{cache.windowMinutes=Number(timeSel.value)};timeLabel.append(timeSel);fields.append(timeLabel);
 box.append(fields);
 const actions=el('div',undefined,'recruit-actions');
 const open=el('button','🔓 Abrir prova agora','button');
 open.type='button';open.disabled=cache.busy||!!live||!data.enabled;
 const close=el('button','🔒 Encerrar prova agora','button ghost');
 close.type='button';close.disabled=cache.busy||!live;
 const refresh=el('button','Atualizar status','button ghost');
 refresh.type='button';refresh.disabled=cache.busy;
 const act=async action=>{
  if(cache.busy)return;
  if(action==='open'&&!window.confirm('Liberar o recrutamento para os candidatos deste servidor agora?'))return;
  if(action==='close'&&!window.confirm('Encerrar as inscrições e encaminhar as provas à revisão?'))return;
  cache.busy=true;open.disabled=true;close.disabled=true;refresh.disabled=true;
  try{
   await api('index?centralRoute=recruitment-round&guildId='+encodeURIComponent(guild),{
    method:'POST',body:JSON.stringify({action,kind:cache.kind,windowMinutes:cache.windowMinutes})
   });
   const updated=await api('index?centralRoute=recruitment-round&guildId='+encodeURIComponent(guild));
   cache.data=updated;
   await uiNotice(action==='open'?'A prova foi aberta para este servidor.':'Inscrições encerradas; etapa de revisão iniciada.',action==='open'?'Recrutamento aberto':'Prova encerrada');
  }catch(e){await uiNotice(e.message||'Falha na operação','Não foi possível alterar a prova')}
  finally{cache.busy=false;if(cache.guild===guild)render()}
 };
 open.onclick=()=>act('open');close.onclick=()=>act('close');
 refresh.onclick=()=>{cache.data=null;cache.error='';render()};
 actions.append(open,close,refresh);box.append(actions);
 if(!data.enabled)box.append(el('p','⚠️ O botão Abrir está bloqueado porque ainda falta configurar: '+(Array.isArray(data.missing)&&data.missing.length?data.missing.join(', '):'integração pública do recrutamento')+'. Configure essas variáveis no ambiente do site na Discloud e atualize o status.','warning-note'));
 if(!state.canEdit)return;
 // Apenas o dono/administrador escolhe o cargo de recrutador.
 if(!cache.access&&!cache.accessLoading&&!cache.accessError){
  cache.accessLoading=true;
  api('index?centralRoute=recruitment-access&guildId='+encodeURIComponent(guild))
   .then(d=>{if(cache.guild===guild)cache.access=d})
   .catch(()=>{if(cache.guild===guild)cache.accessError=true})
   .finally(()=>{if(cache.guild===guild){cache.accessLoading=false;if(state.tab==='recrutamento')render()}});
 }
 if(cache.access){
  const roleLabel=el('label',undefined,'recruit-score');roleLabel.append(el('span','👥 Cargo autorizado a abrir/encerrar provas'));
  const roleSel=el('select');
  const none=el('option','Apenas administradores');none.value='';roleSel.append(none);
  for(const role of cache.access.roles||[]){const opt=el('option',role.name);opt.value=role.id;roleSel.append(opt)}
  roleSel.value=cache.access.roleId||'';
  roleLabel.append(roleSel);box.append(roleLabel);
  const save=el('button','Salvar cargo de recrutador','button ghost');
  save.type='button';save.disabled=cache.busy;
  save.onclick=async()=>{
   cache.busy=true;save.disabled=true;
   try{
    const updated=await api('index?centralRoute=recruitment-access&guildId='+encodeURIComponent(guild),{
     method:'POST',body:JSON.stringify({roleId:roleSel.value||null})
    });
    cache.access.roleId=updated.roleId;
    cache.access=null;
   }catch(e){await uiNotice(e.message||'Falha ao salvar','Permissão não alterada')}
   finally{cache.busy=false;render()}
  };
  box.append(save);
 }
}
const neroReviewUI={guild:null,roundId:'',data:null,settings:null,loading:false,settingsLoading:false,error:'',busy:false};
function renderNeroReview(rows,guild){
 const cache=neroReviewUI;
 if(cache.guild!==guild){cache.guild=guild;cache.roundId='';cache.data=null;cache.settings=null;cache.loading=false;cache.settingsLoading=false;cache.error='';cache.busy=false;}
 const block=el('section',undefined,'recruit-editor');
 block.append(el('h3','🏆 Revisão e publicação dos aprovados'),
  el('p','Revise todas as respostas e confirme a nota. As escritas recebem somente uma sugestão automática; a decisão final é humana.'));
 rows.append(block);
 const rounds=recruitmentReleaseUI.data?.rounds||[];
 const completed=rounds.filter(x=>x.state==='review'||x.state==='complete'||x.effectiveState==='review');
 if(!completed.length){block.append(el('p','Nenhuma prova encerrada para revisão.','hint'));return;}
 const select=el('select');select.setAttribute('aria-label','Escolher recrutamento para revisão');
 for(const r of completed){const option=el('option',(r.kind==='policia'?'Polícia RP':'Organização RP')+' · '+new Date(r.opens_at).toLocaleDateString('pt-BR')+' · '+(r.state==='complete'?'Publicado':'Aguardando revisão'));option.value=r.id;select.append(option)}
 if(!completed.some(x=>x.id===cache.roundId)){cache.roundId=completed[0].id;cache.data=null}
 select.value=cache.roundId;select.onchange=()=>{cache.roundId=select.value;cache.data=null;cache.error='';render()};
 block.append(select);
 if(!cache.data&&!cache.loading&&!cache.error){
  cache.loading=true;
  api('index?centralRoute=recruitment-review&guildId='+encodeURIComponent(guild)+'&roundId='+encodeURIComponent(cache.roundId))
   .then(d=>{if(cache.guild===guild&&cache.roundId===d.roundId){cache.data=d;cache.error=''}})
   .catch(e=>{if(cache.guild===guild)cache.error=e.message||'Falha ao carregar provas'})
   .finally(()=>{cache.loading=false;if(state.tab==='recrutamento')render()});
 }
 if(cache.loading){block.append(el('p','Carregando provas para revisão...'));return}
 if(cache.error){block.append(el('p',cache.error,'warning-note'));const retry=el('button','Tentar novamente','button ghost');retry.onclick=()=>{cache.error='';render()};block.append(retry);return}
 const d=cache.data;
 if(!d)return;
 block.append(el('p',d.items.length+' participante(s) · Nota mínima '+d.threshold+'% · '+(d.state==='complete'?'Resultado publicado':'Em revisão'),'recruit-count'));
 if(!d.items.length){block.append(el('p','Nenhuma prova enviada neste recrutamento.'));return}
 for(const item of d.items){
  const card=el('details',undefined,'recruit-question');
  const summary=el('summary','👤 '+item.userId+' · '+(item.state==='approved'?'✅ Aprovado':item.state==='rejected'?'❌ Reprovado':'⏳ Aguardando revisão'));
  card.append(summary);
  const body=el('div',undefined,'recruit-question-body');
  body.append(el('p','Correção sugerida: '+item.assessment.provisionalScore+'% · Questões escritas precisam de revisão humana.','hint'));
  (d.questions||[]).forEach((q,i)=>{
   const row=el('div',undefined,'recruit-question');
   row.append(el('strong',(i+1)+'. '+q.title));
   const answer=Array.isArray(item.answers)?item.answers[i]:null;
   let received='Sem resposta';
   if(q.type==='choice'&&Number.isInteger(answer))received=q.options[answer]||'Alternativa inválida';
   else if(typeof answer==='string'&&answer.trim())received=answer;
   row.append(el('p','Resposta: '+received));
   if(q.type==='written')row.append(el('p','Critério esperado: '+q.rubric,'hint'));
   else row.append(el('p','Gabarito: '+q.options[q.correct],'hint'));
   row.append(el('small','Pontuação sugerida: '+Math.round(100*(item.assessment.questions[i]?.score||0))+'%'));
   body.append(row);
  });
  if(d.state==='review'){
   const scoreLabel=el('label',undefined,'recruit-score');scoreLabel.append(el('span','Nota final (%)'));
   const scoreInput=el('input');scoreInput.type='number';scoreInput.min='0';scoreInput.max='100';scoreInput.step='0.01';
   scoreInput.value=String(item.score??item.assessment.provisionalScore);scoreLabel.append(scoreInput);body.append(scoreLabel);
   const nameLabel=el('label',undefined,'recruit-score');nameLabel.append(el('span','Nome do personagem RP'));
   const nameInput=el('input');nameInput.value=item.rpName||'';nameInput.maxLength=24;nameInput.placeholder='Ex.: Lucas';nameLabel.append(nameInput);body.append(nameLabel);
   const idLabel=el('label',undefined,'recruit-score');idLabel.append(el('span','ID do personagem RP'));
   const idInput=el('input');idInput.value=item.rpId||'';idInput.maxLength=12;idInput.placeholder='Ex.: 105';idLabel.append(idInput);body.append(idLabel);
   const actions=el('div',undefined,'recruit-actions');
   const decide=async decision=>{
    if(cache.busy)return;
    cache.busy=true;approve.disabled=true;reject.disabled=true;
    try{
     await api('index?centralRoute=recruitment-review&guildId='+encodeURIComponent(guild),{
      method:'POST',body:JSON.stringify({roundId:cache.roundId,userId:item.userId,decision,
       score:Number(scoreInput.value),rpName:nameInput.value,rpId:idInput.value})
     });
     cache.data=null;
     await uiNotice(decision==='approved'?'Candidato aprovado na revisão.':'Candidato reprovado na revisão.','Decisão registrada');
    }catch(e){await uiNotice(e.message||'Falha ao registrar a decisão','Revisão não concluída')}
    finally{cache.busy=false;render()}
   };
   const approve=el('button','✅ Confirmar aprovação','button');approve.disabled=cache.busy;approve.onclick=()=>decide('approved');
   const reject=el('button','❌ Confirmar reprovação','button ghost');reject.disabled=cache.busy;reject.onclick=()=>decide('rejected');
   actions.append(approve,reject);body.append(actions);
  }
  card.append(body);block.append(card);
 }
 if(!state.canEdit)return;
 const settingsBox=el('section',undefined,'recruit-editor');
 settingsBox.append(el('h3','⚙️ Publicação no Discord'));
 block.append(settingsBox);
 if(!cache.settings&&!cache.settingsLoading){
  cache.settingsLoading=true;
  api('index?centralRoute=recruitment-settings&guildId='+encodeURIComponent(guild))
   .then(d=>{if(cache.guild===guild)cache.settings=d})
   .catch(e=>{if(cache.guild===guild)cache.error=e.message||'Falha ao carregar canais'})
   .finally(()=>{cache.settingsLoading=false;if(state.tab==='recrutamento')render()});
 }
 if(cache.settingsLoading){settingsBox.append(el('p','Carregando configuração do Discord...'));return}
 const options=cache.settings;
 if(options){
  const form=el('div',undefined,'recruit-question-body');
  const picker=(title,choices,current)=>{
   const label=el('label',undefined,'recruit-score');label.append(el('span',title));
   const sel=el('select');const none=el('option','Selecione');none.value='';sel.append(none);
   for(const c of choices||[]){const option=el('option',c.name);option.value=c.id;sel.append(option)}
   sel.value=current||'';label.append(sel);form.append(label);return sel;
  };
  const role=picker('Cargo de aprovado',options.roles,options.config.approved_role_id);
  const channel=picker('Canal de anúncio',options.channels,options.config.announce_channel_id);
  const label=el('label',undefined,'recruit-score');label.append(el('span','TAG do apelido (ex.: PM)'));
  const tag=el('input');tag.maxLength=8;tag.value=options.config.nickname_tag||'PM';label.append(tag);form.append(label);
  const show=el('label',undefined,'recruit-score');show.append(el('span','Incluir nota no anúncio?'));
  const showScore=el('input');showScore.type='checkbox';showScore.checked=options.config.show_scores===true;show.append(showScore);form.append(show);
  const save=el('button','Salvar canal, cargo e TAG','button ghost');
  save.disabled=cache.busy;
  save.onclick=async()=>{
   cache.busy=true;save.disabled=true;
   try{
    await api('index?centralRoute=recruitment-settings&guildId='+encodeURIComponent(guild),{
     method:'POST',body:JSON.stringify({approvedRoleId:role.value,announceChannelId:channel.value,
      nicknameTag:tag.value,showScores:showScore.checked})
    });
    cache.settings=null;
   }catch(e){await uiNotice(e.message||'Falha ao salvar configuração','Erro')}
   finally{cache.busy=false;render()}
  };
  form.append(save);settingsBox.append(form);
 }
 const publish=el('button',d.state==='complete'?'🏆 Resultados já publicados':'🏆 Publicar aprovados no Discord','button');
 publish.disabled=cache.busy||!d.allReviewed||d.state==='complete'||d.state==='publishing';
 publish.onclick=async()=>{
  if(!window.confirm('Confirma publicação definitiva? Todos os aprovados receberão o cargo e o anúncio será enviado ao canal escolhido.'))return;
  cache.busy=true;publish.disabled=true;
  try{
   await api('index?centralRoute=recruitment-publish&guildId='+encodeURIComponent(guild),{
    method:'POST',body:JSON.stringify({roundId:cache.roundId})
   });
   cache.data=null;await uiNotice('Resultados publicados no Discord e no site.','Publicação concluída');
  }catch(e){await uiNotice(e.message||'Falha na publicação','Publicação incompleta')}
  finally{cache.busy=false;render()}
 };
 settingsBox.append(publish);
 if(!d.allReviewed)settingsBox.append(el('p','Para publicar, revise e confirme a decisão de todos os candidatos.','warning-note'));
}

// Configurador administrativo. A prova permanece fechada na página pública.
function renderRecruitmentModule(rows){
 const guild=String(state.guild||''),validGuild=/^\d{15,25}$/.test(guild);
 const wrap=el('section',undefined,'recruit-v2-shell'),top=el('div',undefined,'recruit-v2-top'),intro=el('div');
 intro.append(el('span','RECRUTAMENTO DO SERVIDOR','recruit-v2-kicker'),el('h2','Recrutamento'),el('p','Acompanhe as configurações e os candidatos do processo seletivo neste servidor.'));
 const reload=el('button','↻ Atualizar','button ghost');reload.type='button';reload.onclick=()=>{state.recruitV2Cache=null;state.recruitV2Error='';render()};top.append(intro,reload);wrap.append(top);
 if(!validGuild){wrap.append(el('p','Selecione um servidor para consultar as configurações recebidas do bot.','warning-note'));rows.append(wrap);return;}
 if(!state.canEdit){wrap.append(el('p','A consulta das configurações do recrutamento exige permissão de administrador neste servidor.','warning-note'));rows.append(wrap);return;}
 const cache=state.recruitV2Cache;
 if(!cache||cache.guild!==guild){
  wrap.append(el('p','Consultando as configurações sincronizadas pelo Nero Bot…','hint'));rows.append(wrap);
  if(!state.recruitV2Error&&state.recruitV2Loading!==guild){state.recruitV2Loading=guild;api('index?centralRoute=recruitment-v2-config&guildId='+encodeURIComponent(guild))
   .then(data=>{if(state.guild!==guild)return;state.recruitV2Cache={guild,...data};state.recruitV2Loading=null;state.recruitV2Error='';})
   .catch(e=>{if(state.guild!==guild)return;state.recruitV2Loading=null;state.recruitV2Error=e.message||'Falha ao consultar o recrutamento';})
   .finally(()=>{if(state.tab==='recrutamento')render()});}
  if(state.recruitV2Error){wrap.append(el('p',state.recruitV2Error,'error'));const retry=el('button','Tentar novamente','button ghost');retry.onclick=()=>{state.recruitV2Error='';state.recruitV2Cache=null;render()};wrap.append(retry);}
  return;
 }
 const cfg=cache.config||null;
 if(!cfg){wrap.append(el('p','O Nero Bot ainda não enviou as configurações deste servidor. Abra o painel de recrutamento no Discord e salve as configurações para sincronizar.','warning-note'));rows.append(wrap);return;}
 const channels=Array.isArray(cache.channels)?cache.channels:[],roles=Array.isArray(cache.roles)?cache.roles:[];
 const channelName=id=>{const c=channels.find(x=>String(x.id)===String(id));return c?(c.type===4?'📁 ':'# ')+c.name:'Não configurado'};
 const roleName=id=>{const r=roles.find(x=>String(x.id)===String(id));return r?r.name:'Cargo não encontrado'};
 const stats=el('div',undefined,'recruit-v2-stats');
 for(const [name,value] of [['Perguntas cadastradas',(cfg.questions||[]).length+'/30'],['Imagem obrigatória',cfg.requireImage?'Sim':'Não'],['Cargos de aprovação',(cfg.approvedRoleIds||[]).length],['Última sincronização',cache.updatedAt?new Date(cache.updatedAt).toLocaleString('pt-BR'):'Recebida do bot']]){
  const tile=el('div',undefined,'recruit-v2-stat');tile.append(el('small',name),el('strong',String(value)));stats.append(tile);
 }wrap.append(stats);
 const draft=cache.editDraft??={...cfg,approvedRoleIds:[...(cfg.approvedRoleIds||[])],removeRoleIds:[...(cfg.removeRoleIds||[])],questions:[...(cfg.questions||[])]};
 const configBox=el('section',undefined,'recruit-v2-readonly-section');configBox.append(el('h3','⚙️ Configurações do recrutamento'),el('p','Edite aqui as perguntas, canais, cargos e imagem. As alterações serão sincronizadas com o Nero Bot.','hint'));
 const grid=el('div',undefined,'recruit-v2-edit-grid');
 const selectField=(parent,label,items,value,onchange)=>{const l=el('label',undefined,'recruit-score');l.append(el('span',label));const sel=el('select');const none=el('option','Não configurado');none.value='';sel.append(none);for(const item of items){const op=el('option',item.label);op.value=item.id;sel.append(op)}sel.value=value||'';sel.onchange=()=>onchange(sel.value||null);l.append(sel);parent.append(l);return sel};
 selectField(grid,'Categoria dos tickets',channels.filter(x=>x.type===4).map(x=>({id:x.id,label:x.name})),draft.categoryId,v=>draft.categoryId=v);
 selectField(grid,'Canal de relatórios',channels.filter(x=>[0,5].includes(x.type)).map(x=>({id:x.id,label:'#'+x.name})),draft.reportChannelId,v=>draft.reportChannelId=v);
 selectField(grid,'Canal de anúncios',channels.filter(x=>[0,5].includes(x.type)).map(x=>({id:x.id,label:'#'+x.name})),draft.announcementChannelId,v=>draft.announcementChannelId=v);
 selectField(grid,'Cargo da equipe de recrutamento',roles.map(x=>({id:x.id,label:'@'+x.name})),draft.recruiterRoleId,v=>draft.recruiterRoleId=v);
 configBox.append(grid);
 const roleChecks=(title,key)=>{const group=el('div',undefined,'recruit-v2-role-editor');group.append(el('strong',title));const list=el('div',undefined,'recruit-v2-role-list');for(const role of roles){const label=el('label');const cb=el('input');cb.type='checkbox';cb.checked=draft[key].includes(role.id);cb.onchange=()=>{draft[key]=cb.checked?[...draft[key],role.id]:draft[key].filter(id=>id!==role.id);};label.append(cb,el('span',role.name));list.append(label)}group.append(list);configBox.append(group)};
 roleChecks('Cargos adicionados ao aprovar','approvedRoleIds');roleChecks('Cargos removidos ao aprovar','removeRoleIds');
 const toggles=el('div',undefined,'recruit-v2-toggle-row');
 for(const [label,key] of [['Inscrições abertas','open'],['Exigir imagem do personagem','requireImage']]){const l=el('label');const cb=el('input');cb.type='checkbox';cb.checked=!!draft[key];cb.onchange=()=>draft[key]=cb.checked;l.append(cb,el('span',label));toggles.append(l)}
 configBox.append(toggles);
 imageUploadField(configBox,'Banner do painel de recrutamento',draft.bannerUrl||'',v=>{draft.bannerUrl=v||null;},'recrutamento');
 const questions=el('section',undefined,'recruit-v2-readonly-section');questions.append(el('h3','❓ Perguntas da prova'),el('p','Até 30 perguntas. Você pode editar, remover, reordenar ou adicionar novas perguntas.','hint'));
 const questionList=el('div',undefined,'recruit-v2-question-editor');
 const redrawQuestions=()=>{questionList.replaceChildren();draft.questions.forEach((q,i)=>{const item=el('div',undefined,'recruit-v2-question-item');const head=el('div',undefined,'recruit-v2-question-head');head.append(el('strong','QUESTÃO '+String(i+1).padStart(2,'0')));const controls=el('div',undefined,'recruit-actions');const up=el('button','↑','button ghost');up.type='button';up.disabled=i===0;up.onclick=()=>{[draft.questions[i-1],draft.questions[i]]=[draft.questions[i],draft.questions[i-1]];redrawQuestions()};const down=el('button','↓','button ghost');down.type='button';down.disabled=i===draft.questions.length-1;down.onclick=()=>{[draft.questions[i+1],draft.questions[i]]=[draft.questions[i],draft.questions[i+1]];redrawQuestions()};const remove=el('button','Remover','button ghost');remove.type='button';remove.disabled=draft.questions.length<=1;remove.onclick=()=>{draft.questions.splice(i,1);redrawQuestions()};controls.append(up,down,remove);head.append(controls);const area=el('textarea');area.rows=2;area.maxLength=900;area.value=q;area.placeholder='Digite a pergunta '+(i+1);area.oninput=()=>draft.questions[i]=area.value;item.append(head,area);questionList.append(item)});};
 redrawQuestions();questions.append(questionList);
 const qActions=el('div',undefined,'recruit-actions');const add=el('button','＋ Adicionar pergunta','button ghost');add.type='button';add.disabled=draft.questions.length>=30;add.onclick=()=>{draft.questions.push('');redrawQuestions()};const importBtn=el('button','Importar perguntas por linha','button ghost');importBtn.type='button';importBtn.onclick=()=>{const raw=window.prompt('Cole uma pergunta por linha. Isso substituirá o banco atual.');if(raw===null)return;const items=raw.split(/\r?\n/).map(x=>x.trim()).filter(Boolean);if(!items.length||items.length>30||items.some(x=>x.length<5||x.length>900)){uiNotice('Informe de 1 a 30 perguntas com 5 a 900 caracteres.');return;}draft.questions=items;redrawQuestions();};qActions.append(add,importBtn);questions.append(qActions);
 configBox.append(questions);
 const save=el('button','💾 Salvar configurações e perguntas','button');save.type='button';save.disabled=!state.canEdit||cache.saving;
 save.onclick=async()=>{if(cache.saving)return;const qs=draft.questions.map(x=>String(x||'').trim());if(qs.length<1||qs.length>30||qs.some(x=>x.length<5||x.length>900)){uiNotice('A prova precisa ter de 1 a 30 perguntas, cada uma com 5 a 900 caracteres.');return;}if(draft.approvedRoleIds.some(id=>draft.removeRoleIds.includes(id))){uiNotice('Um cargo não pode ser adicionado e removido ao mesmo tempo.');return;}cache.saving=true;save.disabled=true;try{const result=await api('index?centralRoute=recruitment-v2-config&guildId='+encodeURIComponent(guild),{method:'POST',body:JSON.stringify({updatedAt:cache.updatedAt||null,config:{...draft,questions:qs}})});cache.config=result.config;cache.updatedAt=result.updatedAt;cache.editDraft=null;state.recruitV2Cache=cache;await uiNotice('Configurações e perguntas salvas. O Nero Bot receberá a atualização na próxima sincronização.','Recrutamento atualizado');}catch(e){await uiNotice(e.message||'Falha ao salvar recrutamento','Não foi possível salvar')}finally{cache.saving=false;render()}};
 configBox.append(save);
 wrap.append(configBox);
 const summary=el('section',undefined,'recruit-v2-readonly-section');summary.append(el('h3','📌 Resumo do recrutamento'));
 for(const [label,value] of [['Categoria',channelName(cfg.categoryId)],['Relatórios',channelName(cfg.reportChannelId)],['Anúncios',channelName(cfg.announcementChannelId)],['Equipe',cfg.recruiterRoleId?roleName(cfg.recruiterRoleId):'Não configurado']]){const row=el('div',undefined,'recruit-v2-readonly-row');row.append(el('span',label),el('strong',value));summary.append(row)}
 wrap.append(summary);
 rows.append(wrap);
}
function moduleHub(key){
 if(key==='configuracoes'&&window.NeroSettings)return window.NeroSettings(moduleDefs[key].items,allowedFeature,openTab);
 if(window.NeroV4?.renderHub?.(key,{state,openTab,requiredHours,allowedFeature}))return;
 const def=moduleDefs[key],rows=$('rows');
 const hero=el('div',undefined,'module-hero'),lead=el('div');
 lead.append(el('span','SISTEMAS DISPONÍVEIS','module-kicker'),el('h2',def.title),el('p',def.intro));
 hero.append(lead);const mark=el('span',undefined,'module-hero-icon');mark.append(svgIcon(def.icon));hero.append(mark);rows.append(hero);
 if(key==='recrutamento'){
  renderRecruitmentModule(rows);
  return;
 }

 if(def.comingSoon){
  const box=el('section',undefined,'planned-system');
  box.append(el('span','EM PREPARAÇÃO','planned-system-tag'),el('h3','Espaço reservado para o próximo sistema'),el('p','Este módulo ainda não registra nem modifica dados. Quando a integração for implementada, ele terá suas próprias configurações e contagens, separadas da Central de Horas tradicional.'));
  const back=el('button','Voltar à Central de Sistemas','button ghost');back.type='button';back.onclick=()=>openTab('sistemas');box.append(back);rows.append(box);return;
 }
 if(key==='bateponto'){
  const guildName=state.guilds.find(g=>g.guild_id===state.guild)?.name||'Servidor selecionado';
  const bar=el('div',undefined,'point-workspace-bar');
  const info=el('div',undefined,'point-workspace-info');
  info.append(el('strong','Bate-ponto · '+guildName),el('span','Sistema completo, integrado aos cartões e às configurações do seu servidor.'));
  const switcher=el('button','Trocar servidor','button ghost');switcher.type='button';switcher.onclick=showServerPicker;
  bar.append(info,switcher);rows.append(bar);
  const summary=el('div',undefined,'point-mini-summary');
  const all=cards(),pending=(state.data?.justifications||[]).filter(x=>x.status==='pending').length;
  for(const [name,value,detail] of [
   ['Em serviço',String(all.filter(active).length),'cartões ativos'],
   ['Horas validadas',fmt(totaled(all.filter(inPeriod))),'no período'],
   ['Justificativas',String(pending),'em análise']]){
   const item=el('div',undefined,'point-mini-stat');item.append(el('span',name),el('strong',value),el('small',detail));summary.append(item);
  }
  rows.append(summary);
  const searchPanel=el('div',undefined,'point-search-panel'),input=el('input');
  input.type='search';input.placeholder='Buscar cartões, justificativas, logs, painéis, turnos...';
  input.setAttribute('aria-label','Buscar ferramentas do Bate-ponto');
  searchPanel.append(svgIcon('ico-list'),input);rows.append(searchPanel);
  const sections=[
    {name:'Operação e cartões',desc:'Cartões ativos, presença e turnos.',tabs:['ativos','presenca','turno','mensal']},
    {name:'Ranking e relatórios',desc:'Horas, histórico e membros.',tabs:['ranking','relatorios','membros']},
    {name:'Justificativas e auditoria',desc:'Solicitações, advertências e cancelamentos.',tabs:['justificativas','advertencias','folgas','cancelados']},
    {name:'Configurações do ponto',desc:'Painéis, turnos, regras e canais.',tabs:['configuracoes','bot-geral','bot-turnos','bot-canais','bot-painel','bot-alertas','permissoes']}
   ];
   const allSections=[];
  for(const item of sections){
   const options=item.tabs.map(tab=>def.items.find(x=>x[0]===tab)||Object.values(moduleDefs).flatMap(x=>x.items).find(x=>x[0]===tab)).filter(x=>x&&allowedFeature(x[0]));
   if(!options.length)continue;
   const section=el('details',undefined,'point-tool-section'),heading=el('summary',undefined,'point-tool-heading');section.open=item.name==='Operação e cartões';
   const headingCopy=el('div');headingCopy.append(el('h3',item.name),el('p',item.desc));
   const count=el('span',options.length+' ferramentas','point-tool-count');
   heading.append(headingCopy,count);
   const grid=el('div',undefined,'point-tool-grid');
   for(const [tab,title,description,icon] of options)grid.append(moduleCard({tab,title,description,icon,meta:moduleMetric(tab)}));
   section.append(heading,grid);rows.append(section);allSections.push(section);
  }
  const noMatch=el('p','Nenhuma ferramenta encontrada no Bate-ponto. Tente outro termo.','point-no-results');
  noMatch.hidden=true;rows.append(noMatch);
  const normalize=s=>String(s||'').toLocaleLowerCase('pt-BR').normalize('NFD').replace(/[\u0300-\u036f]/g,'');
  input.oninput=()=>{
   const query=normalize(input.value.trim());let shown=0;
   for(const section of allSections){
    let count=0;
    for(const card of section.querySelectorAll('.feature-card')){
     const matches=normalize(card.textContent).includes(query);
     card.hidden=!matches;if(matches)count++;
    }
    section.hidden=!count;section.open=!!query||section===allSections[0];shown+=count;
    section.querySelector('.point-tool-count').textContent=count+' '+(count===1?'ferramenta':'ferramentas');
   }
   noMatch.hidden=shown>0;
  };
  return;
 }
 if(key==='sistemas'){
  const line=el('div',undefined,'system-discord-tip');
  const copy=el('div');copy.append(el('strong','Dúvidas ou novidades do Nero Bot?'),el('span','Participe do nosso servidor oficial no Discord para suporte à plataforma.'));
  const link=el('a','Abrir servidor oficial');link.href='https://discord.gg/SWTnKfXJ8R';link.target='_blank';link.rel='noopener noreferrer';
  line.append(copy,link);rows.append(line);
 }
 if(key==='configuracoes'){
  const access=el('div',undefined,'bot-access-panel');
  const title=state.canEdit?'Edição do bot liberada':state.data?.viewScope==='shift'?'Acesso de responsável: somente seus turnos':'Bot em modo consulta · ajustes do site disponíveis';
  const explanation=state.canEdit?'Sua conta foi verificada pela API do Discord. Você pode alterar as configurações deste servidor.':
   state.data?.viewScope==='shift'?'Seus cargos de responsável foram validados pelo Discord. O site mostra apenas os dados, relatórios e cancelamentos dos turnos autorizados.':
   state.data?.accessReason==='bot-owner-readonly'?'Você é dono global do bot, mas este servidor não está autorizado para edição. É necessário ser dono ou Administrador deste servidor.':
   state.data?.accessReason==='discord-bot-not-configured'?'Falta DISCORD_BOT_TOKEN nas variáveis do site na Discloud para verificar seus cargos e permissões.':
   state.data?.accessReason==='discord-unavailable'?'Não foi possível conferir os seus cargos no Discord. Confirme o token do bot e se ele está neste servidor.':
   'Seu cargo precisa ter a permissão oficial Administrador no Discord. Somente o nome do cargo não libera a edição.';
  const accessCopy=el('div',undefined,'bot-access-copy');
  accessCopy.append(el('span','SITUAÇÃO DO ACESSO','config-kicker'),el('strong',title),el('p',explanation));
  const details=state.data?.permissionDetails;
  if(details){
   const roles=Array.isArray(details.assignedRoleNames)?details.assignedRoleNames:[];
   const admins=Array.isArray(details.adminRoleNames)?details.adminRoleNames:[];
   const check=el('div',undefined,'access-role-check');
   check.append(el('strong',state.canEdit?'Administrador validado no Discord':'Discord não confirmou permissão Administrador','access-check-title'));
   check.append(el('p',roles.length?'Cargos detectados nesta conta: '+roles.join(', '):'Nenhum cargo adicional foi detectado nesta conta neste servidor.','access-check-roles'));
   check.append(el('p',admins.length?'Cargos com Administrador: '+admins.join(', '):'Nenhum dos cargos detectados tem a permissão Administrador ativa. Confira o cargo atribuído à sua conta e o servidor selecionado.','access-check-roles'));
   accessCopy.append(check);
  }else if(!state.canEdit){
   accessCopy.append(el('p','Não foi possível confirmar seus cargos. Confira a conexão com o bot, a conta usada no login e o servidor selecionado.','access-check-roles'));
  }
  const verify=el('button','Verificar acesso','button ghost');verify.type='button';verify.onclick=load;
  access.append(accessCopy,verify);rows.append(access);
  const configSearch=el('div',undefined,'config-search');
  const configSearchInput=el('input');configSearchInput.type='search';
  configSearchInput.placeholder='Buscar ponto, turnos, folgas, site, painéis...';
  configSearchInput.setAttribute('aria-label','Pesquisar configurações do bot e do site');
  configSearch.append(svgIcon('ico-settings'),configSearchInput);rows.append(configSearch);
  const groups=[
   {title:'Bot · Ponto e turnos',description:'Regras da equipe, turnos, cargos, logs e notificações.',tabs:['bot-geral','bot-turnos','bot-canais','bot-alertas']},
   {title:'Bot · Painel do Discord',description:'Edite título, descrição e GIF do painel de bate-ponto.',tabs:['bot-painel']},
   {title:'Bot · Justificativas',description:'Todos os ajustes de justificativas ficam juntos nesta tela.',tabs:['bot-justificativas']},
   {title:'Gestão, folgas e auditoria',description:'Folgas editáveis e consultas de justificativas, advertências e cancelamentos.',tabs:['folgas','justificativas','advertencias','cancelados']},
   {title:'Site, permissões e acesso',description:'Preferências deste navegador, permissões do servidor, ambientes e diagnóstico.',tabs:['site-preferencias','permissoes','servidores','laboratorio']}
  ];
  for(const group of groups){
   const items=group.tabs.map(tab=>def.items.find(item=>item[0]===tab)).filter(item=>item&&allowedFeature(item[0]));
   if(!items.length){
    if(!state.canEdit&&group.tabs.some(tab=>tab.startsWith('bot-'))){
     const locked=el('section',undefined,'config-category');
     const heading=el('div',undefined,'config-category-head'),copy=el('div');
     copy.append(el('h3',group.title),el('p','Configuração do bot disponível somente ao dono ou a quem o Discord confirmar a permissão Administrador neste servidor.'));
     heading.append(copy,el('span','Acesso restrito','config-category-count'));
     const info=el('p','Para editar os painéis do Discord, confirme sua conta e seus cargos acima e toque em Verificar acesso.','warning-note');
     locked.append(heading,info);rows.append(locked);
    }
    continue;
   }
   const section=el('section',undefined,'config-category'),head=el('div',undefined,'config-category-head'),copy=el('div');
   copy.append(el('h3',group.title),el('p',group.description));
   head.append(copy,el('span',items.length+' '+(items.length===1?'opção':'opções'),'config-category-count'));
   const cards=el('div',undefined,'feature-grid');
   for(const [tab,title,description,icon] of items)cards.append(moduleCard({tab,title,description,icon,meta:moduleMetric(tab)}));
   section.append(head,cards);rows.append(section);
  }
  const configNoResults=el('p','Nenhuma configuração encontrada. Tente outra palavra.','config-search-empty');
  configNoResults.hidden=true;rows.append(configNoResults);
  const normalizeConfig=s=>s.toLocaleLowerCase('pt-BR').normalize('NFD').replace(/[\u0300-\u036f]/g,'');
  configSearchInput.addEventListener('input',()=>{
   const query=normalizeConfig(configSearchInput.value.trim());let found=0;
   for(const section of rows.querySelectorAll('.config-category')){
    let count=0;
    for(const card of section.querySelectorAll('.feature-card')){
     const matched=normalizeConfig(card.textContent).includes(query);
     card.hidden=!matched;if(matched)count++;
    }
    section.hidden=count===0;found+=count;
    const label=section.querySelector('.config-category-count');
    if(label)label.textContent=count+' '+(count===1?'opção':'opções');
   }
   configNoResults.hidden=found>0;
  });
  return;
 }
 const tools=el('div',undefined,'feature-grid');
 for(const [tab,title,description,icon] of def.items){
  if(!allowedFeature(tab))continue;tools.append(moduleCard({tab,title,description,icon,meta:moduleMetric(tab)}));
 }
 rows.append(tools);
}
function serverCard(g,linked){
 const initial=(g.name||'S').slice(0,1).toUpperCase();
 const card=el('div',undefined,'server-select-card'),identity=el('div',undefined,'server-select-identity'),avatar=el('span',initial,'server-select-avatar'),copy=el('div');
 const icon=String(g.icon||'');
 if(/^(a_[a-f0-9]{32}|[a-f0-9]{32})$/i.test(icon)){
  const image=el('img');image.alt='';image.loading='lazy';image.decoding='async';
  image.style.cssText='display:block;width:100%;height:100%;object-fit:cover;border-radius:inherit';
  image.src='https://cdn.discordapp.com/icons/'+encodeURIComponent(g.guild_id)+'/'+icon+(icon.startsWith('a_')?'.gif':'.png')+'?size=128';
  image.onerror=()=>{image.remove();avatar.textContent=initial};avatar.textContent='';avatar.append(image);
 }
 copy.append(el('strong',g.name||'Servidor sem nome'),el('small',g.owner?'Você é dono deste servidor':linked?'Acesso autorizado pelo Discord':'Cargo Administrador detectado'));
 identity.append(avatar,copy);card.append(identity);
 if(linked){
  const button=el('button','Abrir sistemas','button server-select-button');button.type='button';button.onclick=()=>chooseServer(g.guild_id);card.append(button);
 }else if(!g.installed){
  const install=el('a','Adicionar Nero Bot','button server-select-button');
  install.href='/api/invite?guildId='+encodeURIComponent(g.guild_id);
  card.append(install);
 }else{
  card.append(el('span','Bot ainda não vinculado','server-select-pending'));
 }
 return card;
}
function renderServerPicker(){
 const rows=$('serverPickerRows');rows.replaceChildren();
 $('serverPickerReauth').hidden=!state.reauthRequired;
 const known=new Map(state.guilds.map(g=>[String(g.guild_id),g]));
 const managed=state.managedGuilds||[];
 const group=(title,desc,entries,linkedOnly=false)=>{
  if(!entries.length)return;
  const section=el('section',undefined,'server-picker-group');
  section.append(el('h2',title),el('p',desc,'server-picker-group-desc'));
  const cards=el('div',undefined,'server-select-grid');
  for(const g of entries)cards.append(serverCard(g,linkedOnly||known.has(String(g.guild_id))||g.installed===true));
  section.append(cards);rows.append(section);
 };
 group('Servidores que você administra','Dono ou cargo com a permissão Administrador.',managed);
 const managementIds=new Set(managed.map(g=>String(g.guild_id)));
 const other=state.guilds.filter(g=>!managementIds.has(String(g.guild_id)));
 group('Outros servidores com acesso','Acesso de leitura ou de responsável de turno, conforme suas permissões.',other,true);
 if(!managed.length&&!other.length)rows.append(el('p',state.reauthRequired?'Autorize a lista de servidores no Discord para visualizar onde você pode instalar o Nero Bot.':'Nenhum servidor disponível. Você precisa ser dono ou Administrador, ou receber acesso do servidor.','server-picker-empty'));
}
function leaveEditor(){
 if(state.botSaving)return false;
 if(!state.botDirty)return true;
 if(!confirm('Descartar as alterações ainda não salvas nesta tela?'))return false;
 state.botDraft=structuredClone(state.botEditor.config);
 state.botDirty=false;state.botError='';state.botRegistrationDirtyFields=new Set();
 return true;
}
window.addEventListener('beforeunload',event=>{
 if(state.botDirty||state.botSaving){event.preventDefault();event.returnValue=''}
});
function showServerPicker(){
 if(!leaveEditor())return;
 setSidebarOpen(false);
 $('content').hidden=true;$('serverPicker').hidden=false;
 $('sidebar').hidden=true;$('mobileBottom').hidden=true;$('openSidebar').hidden=true;
 $('syncStatus').textContent='Escolha um servidor';$('syncStatus').className='status';window.NeroManager?.guild(null);
 renderServerPicker();
 window.scrollTo({top:0,behavior:'auto'});
}
async function chooseServer(id){
 const available=state.guilds.some(g=>String(g.guild_id)===String(id))||(state.managedGuilds||[]).some(g=>String(g.guild_id)===String(id)&&g.installed===true);
 if(!available)return;
 if(!leaveEditor()){$('guild').value=state.guild;return}
 ++botEditorLoadSequence;state.botLoading=false;state.botLoadingGuild=null;
 state.recruitV2Error='';state.recruitV2Loading=null;state.recruitV2Cache=null;state.guild=String(id);state.moduleReports=null;state.data=null;state.canEdit=false;state.roles=null;state.botEditor=null;state.botEditorGuild=null;state.botDraft=null;
 state.botDirty=false;state.botError='';state.navOrigin=null;state.tab='inicio';state.search='';
 $('guild').value=state.guild;$('serverPicker').hidden=true;$('content').hidden=false;$('sidebar').hidden=false;$('mobileBottom').hidden=false;$('openSidebar').hidden=false;
 $('rows').replaceChildren(el('p','Carregando dados do servidor selecionado…','hint'));$('filters').replaceChildren();$('stats').hidden=true;await load();
}
async function refreshServers({silent=true}={}){
 try{
  const result=await api('guilds');
  state.guilds=result.guilds||[];state.managedGuilds=result.managedGuilds||[];
  state.reauthRequired=!!result.reauthRequired;
  const select=$('guild');select.replaceChildren();
  for(const g of state.guilds)select.append(option(g.name||g.guild_id,g.guild_id));
  if(!$('serverPicker').hidden)renderServerPicker();
 }catch(e){
  if(!silent)$('serverPickerRows').replaceChildren(el('p',e.message,'error'));
 }
}

const NERO_LANCAMENTO=[
'🌙 **Boa noite, pessoal!**','',
'🚀 **LANÇAMENTO OFICIAL DO NERO BOT**','',
'Apresentamos o NERO BOT, uma plataforma criada para ajudar na organização de servidores do Discord!','',
'⏰ **NOSSO PRIMEIRO SISTEMA: BATE-PONTO | CENTRAL DE HORAS**',
'✅ Registro por equipes e turnos','✅ Iniciar, pausar e encerrar pontos',
'✅ Horas normais e extras','✅ Cartões ativos e cancelados',
'✅ Justificativas e advertências','✅ Rankings, relatórios e logs','',
'🌐 **Site:** '+window.location.origin,
'🤖 **Adicionar o bot:** '+window.location.origin+'/api/invite',
'💬 **Discord oficial:** https://discord.gg/SWTnKfXJ8R','',
'💡 **SUGIRA NOVOS SISTEMAS!** Tem uma ideia para o bot? Compartilhe no Discord oficial!','',
'❤️ Obrigado pelo apoio!','**NERO BOT — Uma plataforma. Vários sistemas.**','*Desenvolvido por Cetus.*'
].join('\n');
function neroUpdatesPage(){
 const guild=state.guild,rows=$('rows');
 if(!state.canEdit){note(rows,'Somente a administração deste servidor pode configurar e publicar atualizações.','warning-note');return}
 const draft=state.neroUpdatesDraft||{title:'Atualização do Nero Bot',message:''};
 state.neroUpdatesDraft=draft;
 const header=el('div',undefined,'nero-announcement-head');
 header.append(el('span','NERO BOT · CANAL OFICIAL','module-kicker'),el('h2','Atualizações permanentes'),
  el('p','Escolha um canal de Discord para receber lançamentos e novidades. As mensagens permanecem no canal e no histórico do site.'));
 rows.append(header);
 const panel=el('section',undefined,'nero-updates-panel'),heading=el('h3','Canal de atualizações');
 const channel=el('select');channel.setAttribute('aria-label','Canal permanente de atualizações');
 const channelRow=el('div',undefined,'nero-updates-actions'),save=el('button','Salvar canal padrão','button ghost');
 const create=el('button','Criar #atualizacoes-nero','button ghost');
 channelRow.append(save,create);
 panel.append(heading,el('p','Você pode escolher um canal existente ou criar automaticamente o #atualizacoes-nero.','hint'),channel,channelRow);
 const compose=el('section',undefined,'nero-updates-panel');
 const title=el('input');title.type='text';title.maxLength=180;title.placeholder='Ex.: Nero V3.1 chegou';title.value=draft.title;
 const message=el('textarea');message.rows=8;message.maxLength=3500;message.placeholder='Escreva as novidades e o que mudou nesta versão...';message.value=draft.message;
 const label=(text,control)=>{const l=el('label',undefined,'nero-updates-field');l.append(el('span',text),control);return l};
 const send=el('button','Publicar atualização permanente','button');
 compose.append(el('h3','Nova atualização'),label('Título',title),label('Mensagem',message),send);
 const status=el('p','Consultando canal de atualizações...','nero-updates-status');status.setAttribute('role','status');
 const history=el('section',undefined,'nero-updates-panel');history.append(el('h3','Publicações anteriores'));
 const historyRows=el('div',undefined,'nero-updates-history');history.append(historyRows);
 rows.append(panel,compose,status,history);
 let busy=false,currentChannel='';
 const apiUrl='index?centralRoute=nero-updates&guildId='+encodeURIComponent(guild);
 const inputs=[channel,title,message,save,create,send];
 const toggle=()=>{for(const x of inputs)x.disabled=busy;send.disabled=busy||!currentChannel||!title.value.trim()||!message.value.trim()};
 title.oninput=()=>{draft.title=title.value;toggle()};
 message.oninput=()=>{draft.message=message.value;toggle()};
 channel.onchange=()=>{currentChannel='';status.textContent='Toque em Salvar canal padrão para confirmar este canal.';toggle()};
 async function load(){
  const d=await api(apiUrl);
  if(state.guild!==guild||state.tab!=='atualizacoes')return;
  channel.replaceChildren(option('Selecione um canal...', ''));
  for(const c of d.channels||[])channel.append(option('#'+c.name,c.id));
  channel.value=d.channelId||'';currentChannel=d.channelId||'';
  const posts=Array.isArray(d.posts)?d.posts:[];
  historyRows.replaceChildren();
  if(!posts.length)historyRows.append(el('p','Nenhuma atualização publicada ainda.','hint'));
  for(const p of posts){
   const item=el('article',undefined,'nero-update-item');
   item.append(el('strong',p.title),el('p',p.body));
   const a=el('a','Abrir publicação no Discord');a.href=p.url;a.target='_blank';a.rel='noopener noreferrer';
   const date=new Date(p.publishedAt);item.append(el('small',Number.isFinite(date.getTime())?date.toLocaleString('pt-BR'):'Publicado'),a);
   historyRows.append(item);
  }
  status.textContent=currentChannel?'Canal permanente configurado. Agora você pode publicar novidades.':'Escolha ou crie um canal para começar.';
  toggle();
 }
 async function act(action,body={}){
  busy=true;toggle();status.textContent='Salvando no Nero...';
  try{
   const r=await api(apiUrl,{method:'POST',body:JSON.stringify({action,...body})});
   if(r.warning)status.textContent=r.warning;
   else if(r.url){status.textContent='Atualização publicada com sucesso: '+r.url;draft.message='';message.value=''}
   await load();return r;
  }catch(e){status.textContent=e.message||'Falha ao atualizar o Discord';throw e}
  finally{busy=false;toggle()}
 }
 save.onclick=()=>act('save-channel',{channelId:channel.value}).catch(()=>{});
 create.onclick=async()=>{
  if(!(await uiModal({title:'Criar canal de atualizações?',message:'O Nero criará o canal público #atualizacoes-nero neste servidor ou usará o canal com esse nome, se já existir.',confirmLabel:'Criar canal'})))return;
  await act('create-channel').catch(()=>{});
 };
 send.onclick=async()=>{
  if(!currentChannel||!title.value.trim()||!message.value.trim())return;
  if(!(await uiModal({title:'Publicar no Discord?',message:'Esta atualização será enviada ao canal configurado e ficará no histórico permanente. Publicar agora?',confirmLabel:'Publicar atualização'})))return;
  await act('publish',{title:title.value,message:message.value}).catch(()=>{});
 };
 toggle();load().catch(e=>{status.textContent=e.message||'Não foi possível carregar atualizações'});
}
function announcementPage(){
 const rows=$('rows'),guild=String(state.guild||''),guildName=state.guilds.find(g=>g.guild_id===guild)?.name||'Servidor selecionado';
 const intro=el('div',undefined,'nero-announcement-head');
 intro.append(el('span','FERRAMENTA DO NERO BOT','module-kicker'),el('h2','Publicação e Components V2'),el('p','Crie, visualize, salve como rascunho e atualize mensagens já publicadas pelo Nero Bot.'));
 rows.append(intro);
 if(!state.canEdit){note(rows,'Só o dono ou Administrador do servidor pode editar e publicar mensagens.','error');return}
 const key='nero-announcement-draft:'+guild;
 let saved={};try{saved=JSON.parse(localStorage.getItem(key)||'{}')||{}}catch{}
 const defaults={format:'v2',channelId:'',messageId:'',title:'',message:'',buttonLabel:'',buttonUrl:''};
 const draft={...defaults,...saved};
 // Remove o antigo modelo automático de lançamento, inclusive de rascunhos salvos antes desta atualização.
 if(draft.title==='🔴 NERO BOT | LANÇAMENTO OFICIAL')draft.title='';
 if(typeof NERO_LANCAMENTO==='string'&&draft.message===NERO_LANCAMENTO)draft.message='';
 const cols=el('div',undefined,'nero-announcement-cols'),form=el('section',undefined,'nero-announcement-panel nero-announcement-editor'),preview=el('section',undefined,'nero-announcement-panel nero-announcement-preview');
 cols.append(form,preview);rows.append(cols);
 form.append(el('small','SERVIDOR SELECIONADO','nero-announcement-hint'),el('h3',guildName));
 const field=(name,control)=>{const label=el('label',name);label.append(control);form.append(label);return control};
 const channel=el('select');channel.append(option('Carregando canais...',''));field('Canal do Discord',channel);
 const format=el('select');format.append(option('Components V2 (recomendado)','v2'),option('Embed clássico','classic'));format.value=draft.format;field('Formato da mensagem',format);
 const messageId=el('input');messageId.type='text';messageId.placeholder='ID da mensagem publicada (opcional)';messageId.value=draft.messageId;field('Editar mensagem existente',messageId);
 const title=el('input');title.type='text';title.maxLength=180;title.value=draft.title;field('Título / cabeçalho',title);
 const message=el('textarea');message.rows=12;message.maxLength=3500;message.value=draft.message;message.placeholder='Escreva o conteúdo da publicação...';field('Conteúdo da mensagem',message);
 const buttonLabel=el('input');buttonLabel.type='text';buttonLabel.maxLength=80;buttonLabel.value=draft.buttonLabel;field('Texto do botão (opcional)',buttonLabel);
 const buttonUrl=el('input');buttonUrl.type='url';buttonUrl.placeholder='https://...';buttonUrl.value=draft.buttonUrl;field('Link do botão (opcional)',buttonUrl);
 const row=el('div',undefined,'nero-announcement-buttons'),refresh=el('button','Atualizar canais','button ghost'),loadMessage=el('button','Carregar mensagem','button ghost'),save=el('button','Salvar rascunho','button ghost'),send=el('button','Revisar e publicar','button');
 refresh.type=loadMessage.type=save.type=send.type='button';row.append(refresh,loadMessage,save,send);form.append(row);
 const status=el('p','Edite o conteúdo e confira a prévia. Nada será enviado enquanto você não confirmar.','nero-announcement-status');status.setAttribute('role','status');form.append(status);
 preview.append(el('h3','Prévia ao vivo no Discord'),el('small','A prévia muda conforme você edita.','nero-announcement-hint'));
 const box=el('div',undefined,'nero-announcement-discord'),user=el('div',undefined,'nero-announcement-user');
 user.append(el('span','N','nero-announcement-avatar'),el('strong','Nero Bot'),el('small','APP'));
 const classic=el('div',undefined,'nero-announcement-embed'),classicTitle=el('strong'),classicMessage=el('p'),footer=el('small','NERO BOT · Plataforma de Sistemas');
 classic.append(classicTitle,classicMessage,footer);
 const v2=el('div',undefined,'nero-v2-container'),v2Title=el('strong',undefined,'nero-v2-title'),v2Message=el('p',undefined,'nero-v2-message'),v2Button=el('a','', 'nero-v2-button');
 v2.append(v2Title,v2Message,v2Button);
 box.append(user,classic,v2);preview.append(box);
 preview.append(el('p','A prévia é demonstrativa. Os botões só ficam ativos na mensagem real depois da publicação.','nero-announcement-hint'));
 let sending=false,channelsLoaded=false;
 const validUrl=()=>{if(!buttonLabel.value.trim()&&!buttonUrl.value.trim())return true;try{return !!buttonLabel.value.trim()&&new URL(buttonUrl.value).protocol==='https:'}catch{return false}};
 const persist=()=>{draft.format=format.value;draft.channelId=channel.value;draft.messageId=messageId.value.trim();draft.title=title.value;draft.message=message.value;draft.buttonLabel=buttonLabel.value;draft.buttonUrl=buttonUrl.value;try{localStorage.setItem(key,JSON.stringify(draft))}catch{}};
 const update=()=>{
  const isV2=format.value==='v2';classic.hidden=isV2;v2.hidden=!isV2;
  classicTitle.textContent=title.value||'Título da publicação';classicMessage.textContent=message.value||'Escreva sua mensagem para visualizar aqui.';
  v2Title.textContent=title.value?'## '+title.value:'## Título da publicação';v2Message.textContent=message.value||'Escreva sua mensagem para visualizar aqui.';
  v2Button.hidden=!buttonLabel.value.trim()||!validUrl();v2Button.textContent=buttonLabel.value.trim();v2Button.href=validUrl()?buttonUrl.value:'#';
  send.textContent=messageId.value.trim()?'Revisar e atualizar mensagem':'Revisar e publicar';
  send.disabled=sending||!channel.value||!title.value.trim()||!message.value.trim()||!validUrl();
  save.disabled=sending;
 };
 for(const input of [format,title,message,messageId,buttonLabel,buttonUrl])input.addEventListener('input',update);
 format.onchange=update;channel.onchange=update;
 save.onclick=()=>{persist();status.textContent='Rascunho salvo neste navegador para este servidor.';status.className='nero-announcement-status success'};
 async function loadChannels(){
  if(sending)return;refresh.disabled=true;send.disabled=true;status.textContent='Consultando canais do Discord...';
  try{const result=await api('announce-channels?guildId='+encodeURIComponent(guild));channel.replaceChildren(option('Selecione um canal...',''));
   for(const c of result.channels||[])channel.append(option('#'+c.name+(c.kind==='anúncios'?' · anúncios':''),c.id));
   if((result.channels||[]).some(c=>c.id===draft.channelId))channel.value=draft.channelId;
   channelsLoaded=true;status.textContent=result.channels?.length?'Canais carregados. Edite, salve ou publique sua mensagem.':'Nenhum canal encontrado. Confira as permissões do Nero Bot.';
  }catch(e){channel.replaceChildren(option('Não foi possível listar canais',''));status.textContent=e.message;status.className='nero-announcement-status error'}
  finally{refresh.disabled=false;update()}
 }
 refresh.onclick=loadChannels;
 loadMessage.onclick=async()=>{
  if(sending||!channel.value||!/^\d{15,25}$/.test(messageId.value.trim())){status.textContent='Selecione o canal e informe o ID da mensagem que deseja carregar.';status.className='nero-announcement-status error';return}
  loadMessage.disabled=true;status.textContent='Carregando a mensagem publicada...';status.className='nero-announcement-status';
  try{
   const result=await api('announce-message?guildId='+encodeURIComponent(guild)+'&channelId='+encodeURIComponent(channel.value)+'&messageId='+encodeURIComponent(messageId.value.trim()));
   format.value=result.format||'classic';title.value=result.title||'';message.value=result.message||'';buttonLabel.value=result.buttonLabel||'';buttonUrl.value=result.buttonUrl||'';persist();update();
   status.textContent='Mensagem carregada. Agora você pode editar e atualizar a publicação.';status.className='nero-announcement-status success';
  }catch(e){status.textContent=e.message||'Não foi possível carregar a mensagem.';status.className='nero-announcement-status error'}
  finally{loadMessage.disabled=false}
 };
 send.onclick=async()=>{
  if(sending||!channel.value||!title.value.trim()||!message.value.trim()||!validUrl())return;
  const editing=!!messageId.value.trim(),channelLabel=channel.selectedOptions[0]?.textContent||'canal escolhido';
  const accepted=await uiModal({title:editing?'Atualizar mensagem publicada?':'Publicar mensagem?',message:'O Nero Bot vai '+(editing?'editar a mensagem informada':'enviar uma nova mensagem')+' em '+channelLabel+' no servidor '+guildName+'. Confirma?',confirmLabel:editing?'Sim, atualizar':'Sim, publicar',cancelLabel:'Voltar'});
  if(!accepted)return;
  sending=true;persist();refresh.disabled=true;update();status.className='nero-announcement-status';status.textContent=editing?'Atualizando mensagem no Discord...':'Publicando no Discord...';
  try{
   const result=await api('announce?guildId='+encodeURIComponent(guild),{method:'POST',body:JSON.stringify({channelId:channel.value,format:format.value,title:title.value.trim(),message:message.value.trim(),buttonLabel:buttonLabel.value.trim(),buttonUrl:buttonUrl.value.trim(),messageId:messageId.value.trim()})});
   // Só limpa o editor ao criar um comunicado novo. Ao editar, mantém o conteúdo e o ID para não perder o texto nem interromper ajustes seguintes.
   if(!editing){messageId.value='';title.value='';message.value='';buttonLabel.value='';buttonUrl.value='';}
   persist();update();
   status.replaceChildren(el('span',editing?'Mensagem atualizada! ':'Mensagem publicada! '));
   const link=el('a','Abrir no Discord');link.href=result.url;link.target='_blank';link.rel='noopener noreferrer';status.append(link);status.className='nero-announcement-status success';
  }catch(e){status.textContent=e.message;status.className='nero-announcement-status error'}
  finally{sending=false;refresh.disabled=false;update()}
 };
 update();loadChannels();
}

function setSidebarOpen(open){
 const side=$('sidebar'),overlay=$('sidebarOverlay');if(!side||side.hidden)return;
 side.classList.toggle('open',!!open);overlay.hidden=!open;overlay.classList.toggle('open',!!open);
 $('openSidebar').setAttribute('aria-expanded',String(!!open));
}
window.NeroQuickNavigation={
 catalog(){if(!state.data||!state.guild)return [];return Object.entries(tabInfo).filter(([tab])=>allowedFeature(tab)&&!moduleDefs[tab]?.comingSoon).map(([tab,[title,description]])=>[tab,title,description]);},
 context(){return {guild:state.guild||null,tab:state.tab};}
};
function openTab(tab){
 if(tab==='servidores'){showServerPicker();return}
 if(!allowedFeature(tab))return;
 if(!(tab in tabInfo)||state.botSaving||(tab!==state.tab&&!leaveEditor()))return;
 if(moduleDefs[tab])state.navOrigin=tab;else if(tab==='inicio')state.navOrigin=null;else if(state.tab==='configuracoes')state.navOrigin='configuracoes';
 state.tab=tab;state.search='';setSidebarOpen(false);render();
 window.dispatchEvent(new CustomEvent('nero:page-opened',{detail:{tab,guild:state.guild}}));
 const body=$('rows');body.classList.remove('view-enter');void body.offsetWidth;body.classList.add('view-enter');
 if(window.innerWidth<=950)window.scrollTo({top:0,behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});
}
function renderWorkspaceShortcuts(){
 // Cada módulo tem sua própria navegação; os demais sistemas ficam no menu lateral.
 const nav=$('workspaceShortcuts');if(nav)nav.remove();
}
function renderNav(){
 const [title,description]=tabInfo[state.tab]||tabInfo.inicio, adminPages=new Set(['administracao','advertencias','folgas','cancelados','justificativas']), configPages=new Set(['configuracoes','bot-geral','bot-turnos','bot-canais','bot-painel','bot-alertas','bot-atendimento-config','bot-reunioes-config','bot-reunioes-painel','bot-hierarquia','bot-competicoes','bot-boletins','bot-relatorios','bot-registro-config','permissoes','site-preferencias','laboratorio']), admin=adminPages.has(state.tab)&&(!['cancelados'].includes(state.tab)||state.navOrigin==='administracao'), config=configPages.has(state.tab), parent=state.tab==='administracao'||state.tab==='configuracoes'?'inicio':admin?'administracao':config?'configuracoes':parentTab(state.tab);
 $('pageTitle').textContent=state.tab==='inicio'?'🏠 Painel de Controle':title;$('pageDescription').textContent=state.tab==='inicio'?'Visão geral dos sistemas do Nero Manager':description;
 document.body.classList.toggle('manager-overview',state.tab==='inicio');
 $('pageEyebrow').textContent=admin?'NERO BOT / ADMINISTRAÇÃO':config?'NERO BOT / CONFIGURAÇÕES':pointPages.has(state.tab)?'NERO BOT / BATE-PONTO':'NERO BOT / SISTEMAS';
 $('headerContext').textContent='Servidor · '+title;
 $('ownerBadge').hidden=true;window.NeroManager?.owner(!!state.data?.isBotOwner);
 const guildName=state.guilds.find(g=>g.guild_id===state.guild)?.name||'Servidor atual';
 $('sidebarGuildName').textContent=guildName;window.NeroManager?.guild(guildName,state.guilds,state.guild,chooseServer,showServerPicker,state.managedGuilds||[]);
 const crumbs=$('breadcrumbs');if(crumbs){crumbs.replaceChildren();crumbs.hidden=true;}
 $('moduleBack').hidden=state.tab==='inicio';
 if(state.tab!=='inicio'){const destination=parent||(pointPages.has(state.tab)?'bateponto':'sistemas');$('backToModule').onclick=()=>openTab(destination);$('backToModule').textContent='← Voltar para '+(destination==='inicio'?'Início':tabInfo[destination][0]);}
 const navParent={ 'bot-reunioes-config':'bot-reunioes','bot-reunioes-painel':'bot-reunioes','bot-registro-config':'bot-registro-config','bot-atendimento-config':'bot-atendimento','bot-boletins':'boletins','bot-boasvindas':'bot-boasvindas','bot-hierarquia':'bot-hierarquia','bot-competicoes':'bot-competicoes','bot-relatorios':'bot-relatorios','bot-alertas':'bot-alertas','bot-geral':'bateponto','bot-turnos':'bateponto','bot-canais':'bateponto','bot-painel':'bateponto','bot-justificativas':'justificativas' };
 const group=state.tab==='inicio'?'inicio':state.tab==='comunicados'?'comunicados':state.tab==='atualizacoes'?'atualizacoes':['recrutamento','recruitment-review'].includes(state.tab)?'recrutamento':(state.tab==='provas'?'provas':(state.tab==='bot-justificativas'?'justificativas':(navParent[state.tab]||(['metas','boletins'].includes(state.tab)?state.tab:(configPages.has(state.tab)?'configuracoes':(pointPages.has(state.tab)?'bateponto':'sistemas'))))));
 document.querySelectorAll('[data-tab]').forEach(b=>b.classList.toggle('active',b.dataset.tab===group));
 document.querySelectorAll('[data-tab="comunicados"],[data-tab="atualizacoes"]').forEach(b=>b.hidden=!state.canEdit);
 window.NeroV4?.onRenderNav?.(state);
 window.NeroNavigation?.(state.tab,tabInfo,allowedFeature,openTab);
 document.querySelectorAll('.v4-nav [data-tab]').forEach(b=>{b.hidden=!allowedFeature(b.dataset.tab);});
 $('mobileMore').classList.toggle('active',false);
}
function overview(){
 refreshManagerReports();
 if(window.NeroV4?.renderOverview?.({state,openTab,fmt,totaled,cards,inPeriod,requiredHours,allowedFeature}))return;
 const rows=$('rows'),data=state.data,all=cards();
 const pending=(data.justifications||[]).filter(x=>x.status==='pending').length;
 const currentName=state.guilds.find(g=>g.guild_id===state.guild)?.name||'Seu servidor';
 const section=el('section',undefined,'home-hero');
 const intro=el('div');intro.append(el('span','SEU ESPAÇO DE TRABALHO','module-kicker'),el('h2','Seus sistemas, em um só lugar.'),el('p',`Você está conectado ao ambiente ${currentName}. Selecione um módulo para acessar suas ferramentas.`));
 const meta=el('div',undefined,'home-hero-badge');meta.append(svgIcon('ico-shield'),el('span','Ambiente conectado'));section.append(intro,meta);rows.append(section);
 const snapshot=el('div',undefined,'home-snapshot');
 for(const [label,value,subtitle] of [
  ['Horas validadas',fmt(totaled(all.filter(inPeriod))), 'no período atual'],
  ['Em serviço',String(all.filter(active).length),'cartões ativos'],
  ['Pendências',String(pending),'justificativas em análise']]){
  const tile=el('div',undefined,'snapshot-card');tile.append(el('span',label),el('strong',value),el('small',subtitle));snapshot.append(tile)}rows.append(snapshot);
 rows.append(el('div','ESCOLHA A FUNÇÃO PARA ESTE SERVIDOR','module-section-label'));
 const cardsGrid=el('div',undefined,'home-module-grid');
 for(const [key,title,descr,ico,foot] of [
  ['bateponto','Bate-ponto · Completo','Equipes, cartões, turnos, horas, justificativas, logs, relatórios, painéis e configurações.','ico-clock','Sistema disponível'],

  ['recrutamento','Recrutamento · Completo','Provas, inscrições, correção e anúncios.','ico-users','Sistema disponível'],
   ['atualizacoes','Atualizações oficiais','Canal permanente de lançamentos e novidades.','ico-file','Publicar no Discord'],
]){
  const b=el('button',undefined,'home-module');b.type='button';const avatar=el('span',undefined,'home-module-icon');avatar.append(svgIcon(ico));const copy=el('span',undefined,'home-module-copy');copy.append(el('strong',title),el('small',descr),el('em',foot));const arrow=el('span',undefined,'home-module-arrow');arrow.append(svgIcon('ico-arrow'));b.append(avatar,copy,arrow);b.onclick=()=>openTab(key);cardsGrid.append(b)}rows.append(cardsGrid);
 const fullCatalog=el('button','Abrir catálogo completo de sistemas','button hub-explore');fullCatalog.type='button';fullCatalog.onclick=()=>openTab('sistemas');rows.append(fullCatalog);
 if(state.canEdit){const b=el('button','Publicar comunicado no Discord','button hub-explore');b.type='button';b.onclick=()=>openTab('comunicados');rows.append(b)}
 rows.append(el('p','O Bate-ponto mantém TODOS os seus recursos atuais em um só sistema. As outras funções são independentes e serão implementadas gradualmente, sem misturar registros.','module-tip'));
}
function ownerLab(){
 const rows=$('rows'),filters=$('filters'),data=state.data;
 if(!data?.isBotOwner){note(rows,'Acesso restrito ao dono do sistema.');return}
 filters.append(el('p','Seu acesso é verificado pelo servidor usando BOT_OWNER_DISCORD_ID. As simulações abaixo NÃO alteram banco de dados, folgas, horas, cargos ou advertências.','hint'));
 const alert=el('p','MODO DE TESTE • Nenhuma ação desta seção será aplicada ao Discord ou aos membros.','owner-warning');rows.append(alert);
 const grid=el('div',undefined,'owner-tools');rows.append(grid);
 const box=el('div',undefined,'owner-tool');box.append(el('span','SIMULADOR LOCAL','owner-label'),el('h3','Prévia das configurações'),el('p','Escolha valores fictícios e veja como ficaria a configuração antes de pedir alguma mudança real.'));
 const mode=select('Modo de ponto para simulação',[['Em equipe','team'],['Individual','individual']],data.settings?.point_mode||'team',()=>update());
 const sh=select('Turno para simulação',shifts.map(x=>[x,x]),state.shift,()=>update());
 const day=select('Folga semanal para simulação',[['Domingo','0'],['Segunda-feira','1'],['Terça-feira','2'],['Quarta-feira','3'],['Quinta-feira','4'],['Sexta-feira','5'],['Sábado','6']],String((data.settings?.time_off?.weekly?.all||[0])[0]??0),()=>update());
 const out=el('div',undefined,'owner-preview');function update(){const id=sh.querySelector('select').value;const actual=(data.settings?.shift_roles?.[id]||[]).length;out.textContent=`Prévia local: ${mode.querySelector('select').value==='team'?'Equipe':'Individual'} · Turno ${id} · ${actual} cargo(s) configurado(s) no bot · folga semanal de teste: ${day.querySelector('select').selectedOptions[0].text}. Nenhuma mudança foi salva.`;}
 box.append(mode,sh,day,out);update();grid.append(box);
 const audit=el('div',undefined,'owner-tool');audit.append(el('span','CONSULTA PROTEGIDA','owner-label'),el('h3','Simular advertências'),el('p','Consulta o cálculo real de faltas e folgas do servidor, mas não envia notificações nem atribui cargos.'));
 const b=el('button','⚑ Verificar advertências elegíveis','button'),result=el('div',undefined,'owner-preview');b.type='button';b.onclick=async()=>{b.disabled=true;result.replaceChildren(el('p','Consultando a API...'));
 try{const r=await api('warnings-preview?guildId='+encodeURIComponent(state.guild));result.replaceChildren(el('strong',`${r.approvals.length} avaliação(ões) elegível(is)`));const map=members();for(const i of r.approvals.slice(0,10))result.append(person(map.get(i.userId)||{user_id:i.userId},`${i.shift} · ${i.evidenceDays.join(', ')}`,'Simulação'));if(!r.approvals.length)result.append(el('p','Nenhuma dupla de faltas elegível.'));result.append(el('small','Somente leitura: nenhum cargo ou registro foi alterado.'))}
 catch(e){result.replaceChildren(el('p',e.message,'error'))}finally{b.disabled=false}};
 audit.append(b,result);grid.append(audit);
 const perms=el('div',undefined,'owner-tool');perms.append(el('span','SITUAÇÃO ATUAL','owner-label'),el('h3','Permissões e integração'),el('p','Consulta das configurações vinculadas ao bot.'));
 const n=(k,v)=>perms.append(el('div',`${k}: ${v}`,'owner-preview'));
 n('Cargos administrativos autorizados',String(data.settings?.roles?.allowed?.length||0));n('Turnos configurados',String(shifts.filter(s=>(data.settings?.shift_roles?.[s]||[]).length>0).length));n('Folgas específicas',String(data.settings?.time_off?.dates?.length||0));n('Tabelas ausentes',data.missingSchema?.length?data.missingSchema.join(', '):'Nenhuma identificada');grid.append(perms);
 const guidance=el('div',undefined,'owner-tool');guidance.append(el('span','ACESSO REAL','owner-label'),el('h3','Quem pode alterar o quê?'),el('p','O dono do sistema consulta todos os servidores e faz simulações seguras. O dono de cada servidor controla suas próprias folgas e cargos autorizados. Administradores do Discord com a permissão oficial Administrador podem editar; cargos somente de consulta não podem salvar.'));
 const btn=el('button','▣ Abrir controle de presença','button ghost');btn.onclick=()=>openTab('presenca');guidance.append(btn);grid.append(guidance);
}
// Edição real das configurações do bot. Os controles só são apresentados ao
// dono do servidor; a API também valida permissões, cargos, canais e revisão.
const botUrl=(guildId=state.guild)=>`bot-config?scope=editor&guildId=${encodeURIComponent(guildId)}`;
// Prévia local de um painel: não publica mensagens no Discord.
function makeDiscordPreview(kind,getVisual){
 const root=el('aside',undefined,'discord-preview-panel');
 root.append(el('span','PRÉVIA AO VIVO','discord-preview-kicker'),el('h3','Visual no Discord'));
 const view=el('div',undefined,'discord-preview-window');
 view.append(el('div',kind==='ponto'?'# bate-ponto':kind==='recrutamento'?'# recrutamento':kind==='boasvindas'?'# boas-vindas':kind==='registro'?'# registro':'# justificativas','discord-preview-channel'));
 const message=el('div',undefined,'discord-preview-message');
 const avatar=el('span','C','discord-preview-avatar'),messageBody=el('div',undefined,'discord-preview-body');
 const author=el('div',undefined,'discord-preview-author');
 author.append(el('strong','NERO'),el('span','BOT','discord-preview-bot'),el('small','prévia'));
 const embed=el('div',undefined,'discord-preview-embed'),title=el('strong',undefined,'discord-preview-title');
 const desc=el('p',undefined,'discord-preview-description'),gif=el('img');
 gif.className='discord-preview-gif';gif.alt='Animação configurada para este painel';gif.loading='lazy';gif.hidden=true;
 const imageError=el('p',undefined,'discord-preview-image-hint');imageError.hidden=true;
 if(kind==='registro'){embed.classList.add('discord-preview-registration');embed.append(gif,imageError,title,desc)}else embed.append(title,desc,gif,imageError);
 const actions=el('div',undefined,'discord-preview-actions');
 const labels=kind==='ponto'?['Iniciar / Encerrar','Pausar / Retornar','Gerenciar equipe','Meus pontos','Configurações']:kind==='recrutamento'?['Participar','Pegar meu ID','Aprovados']:kind==='reunioes'?['Criar reunião','Gerenciar reuniões','Histórico e relatórios','Configurações']:kind==='registro'?['📝 Registre-se','⚙️ Configurações']:['Enviar justificativa','Minhas solicitações'];
 for(const label of labels)actions.append(el('span',label,'discord-preview-action'));
 messageBody.append(author,embed,actions);message.append(avatar,messageBody);view.append(message);
 root.append(view,el('p','Prévia aproximada: os botões são ilustrativos. Nada é enviado ao Discord ao visualizar.','discord-preview-note'));
 const refresh=()=>{
  const v=getVisual()||{};title.textContent=v.title||'Título do painel';desc.textContent=v.description||'Descrição do painel';
  const url=String(v.customGif||'').trim();
  if(gif.dataset.url===url)return;
  gif.dataset.url=url;gif.hidden=true;gif.removeAttribute('src');imageError.hidden=true;
  if(!url)return;
  try{
   const parsed=new URL(url);if(parsed.protocol!=='https:'||!['.png','.jpg','.jpeg','.webp','.gif'].some(ext=>parsed.pathname.toLowerCase().endsWith(ext)))throw Error('Anexe PNG, JPG, WEBP ou GIF por HTTPS');
   gif.onerror=()=>{gif.hidden=true;imageError.textContent='O GIF não pôde ser carregado nesta prévia.';imageError.hidden=false};
   gif.src=parsed.href;gif.hidden=false;
  }catch{imageError.textContent='Informe um link HTTPS válido para o GIF.';imageError.hidden=false}
 };
 return {root,refresh};
}
let botEditorLoadSequence=0;
async function fetchBotEditor(){
  const forGuild=state.guild;if(!forGuild)return;
  if(state.botLoading&&state.botLoadingGuild===forGuild)return;
  const sequence=++botEditorLoadSequence;state.botLoading=true;state.botLoadingGuild=forGuild;
  try{const response=await api(botUrl(forGuild));if(sequence!==botEditorLoadSequence||forGuild!==state.guild)return;
   if(String(response.guildId||'')!==forGuild)throw Error('O Supabase retornou configurações de outro servidor. Recarregue e tente novamente.');
   state.botEditor=response;state.botEditorGuild=forGuild;state.botDraft=response.config?JSON.parse(JSON.stringify(response.config)):null;state.botDirty=false;state.botRegistrationDirtyFields=new Set();state.botError='';
  }catch(e){if(sequence===botEditorLoadSequence&&forGuild===state.guild)state.botError=e.message}
  finally{if(sequence===botEditorLoadSequence){state.botLoading=false;state.botLoadingGuild=null;render()}}
 }
function refreshManagerReports(){
 if(!state.canEdit||!state.guild||state.moduleFetchGuild===state.guild)return;
 const guild=state.guild,cache=state.moduleReports;
 if(cache?.guild===guild&&(!cache.fetchedAt||Date.now()-cache.fetchedAt<60000))return;
 state.moduleFetchGuild=guild;
 api(botUrl()+'&modules=1').then(result=>{if(state.guild===guild&&state.canEdit)state.moduleReports={guild,...result,fetchedAt:Date.now()};}).catch(e=>{if(state.guild===guild&&state.canEdit)state.moduleReports={guild,error:e.message,fetchedAt:Date.now()};}).finally(()=>{if(state.moduleFetchGuild===guild)state.moduleFetchGuild=null;if(state.guild===guild&&['inicio','bot-reunioes','bot-atendimento'].includes(state.tab))render()});
}
function moduleReportPage(){
 const root=$('rows'),guild=state.guild,tab=state.tab,cache=state.moduleReports;
 const toolbar=el('div',undefined,'bot-actions'),reload=el('button','Atualizar relatório','button');
 reload.onclick=()=>{state.moduleReports=null;render()};toolbar.append(reload);if(tab==='bot-atendimento'){const settings=el('button','⚙️ Configurar Atendimento','button');settings.type='button';settings.onclick=()=>openTab('bot-atendimento-config');toolbar.append(settings)}root.append(toolbar);
 if(!cache||cache.guild!==guild){
  if(state.moduleFetchGuild===guild){note(root,'Carregando relatório do bot…');return;}
  state.moduleFetchGuild=guild;note(root,'Carregando relatório do bot…');
  api(botUrl()+'&modules=1').then(result=>{if(state.guild===guild)state.moduleReports={guild,...result};}).catch(e=>{if(state.guild===guild)state.moduleReports={guild,error:e.message};}).finally(()=>{if(state.moduleFetchGuild===guild)state.moduleFetchGuild=null;if(state.guild===guild&&['bot-reunioes','bot-atendimento','bot-logs'].includes(state.tab))render()});
  return;
 }
 if(cache.error){note(root,cache.error,'error');return}
 if(!cache.snapshot){note(root,'Ainda não há dados deste módulo.','warning-note');return;}
 const date=v=>v?new Date(v).toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo'}):'Não informada';
 const names=new Map((state.data?.members||[]).map(x=>[String(x.user_id),x.display_name||x.username||x.user_id]));
 const label=id=>names.get(String(id))||String(id);
 const snapshot=cache.snapshot,wrap=el('div',undefined,'bot-config-form');
 root.append(el('p','Dados recentes do módulo. Gerencie pelo Discord.','hint'),wrap);
 const list=tab==='bot-reunioes'?snapshot.meetings:tab==='bot-cursos'?snapshot.courses:tab==='bot-logs'?snapshot.audit:snapshot.tickets;
 if(tab==='bot-logs'){
  const entries=Array.isArray(snapshot.audit)?snapshot.audit:[];
  const controls=el('div',undefined,'bot-two-cols'),search=el('input'),category=el('select');
  search.placeholder='Buscar ação, responsável, módulo ou referência';search.setAttribute('aria-label','Buscar nos logs');
  category.append(option('Todos os sistemas','all'));for(const name of [...new Set(entries.map(x=>x.module||'Sistema'))].sort())category.append(option(name,name));
  controls.append(search,category);wrap.append(controls);const listRoot=el('div');wrap.append(listRoot);
  const draw=()=>{listRoot.replaceChildren();const term=search.value.trim().toLocaleLowerCase('pt-BR'),filtered=entries.filter(x=>(category.value==='all'||x.module===category.value)&&(!term||[x.module,x.event,x.actor,x.details,x.ref].join(' ').toLocaleLowerCase('pt-BR').includes(term)));
   listRoot.append(el('p',filtered.length+' eventos encontrados · Dados registrados pelos módulos do Nero Bot.','hint'));
   for(const x of filtered.slice(0,500)){const item=el('article',undefined,'bot-section'),head=el('div',undefined,'field-row');head.append(el('strong',x.module+' · '+x.event),el('small',date(x.at)));item.append(head);if(x.actor)item.append(el('p','Responsável: '+label(x.actor),'hint'));if(x.details)item.append(el('p',x.details));if(x.ref)item.append(el('small','Referência: '+x.ref,'muted-small'));listRoot.append(item);}
   if(!filtered.length)note(listRoot,'Nenhum evento corresponde aos filtros.');
  };
  search.oninput=draw;category.onchange=draw;draw();
  note(wrap,'A trilha mostra apenas ações que os módulos já registram. O conteúdo das conversas, respostas de formulários e anexos não é copiado para o site.','hint');return;
 }
 if(tab==='bot-atendimento'){
  const tickets=Array.isArray(snapshot.tickets)?snapshot.tickets:[],open=tickets.filter(t=>!t.closed),closed=tickets.filter(t=>t.closed),assigned=open.filter(t=>t.assigned),waiting=open.filter(t=>!t.assigned);
  const metrics=el('div',undefined,'ticket-report-metrics');
  for(const [name,value,detail] of [['Total de tickets',tickets.length,'registros recebidos do bot'],['Abertos',open.length,'ainda não encerrados'],['Em atendimento',assigned.length,'com responsável atribuído'],['Aguardando',waiting.length,'sem responsável atribuído'],['Encerrados',closed.length,'atendimentos finalizados']]){
   const card=el('article',undefined,'ticket-report-metric');card.append(el('small',name),el('strong',String(value)),el('span',detail));metrics.append(card);
  }wrap.append(metrics);
  const filters=el('div',undefined,'ticket-report-filters'),search=el('input'),status=el('select');
  search.type='search';search.placeholder='Pesquisar pelo ID do ticket';search.setAttribute('aria-label','Pesquisar tickets');
  status.append(option('Todos os status','all'),option('Aguardando','waiting'),option('Em atendimento','assigned'),option('Encerrados','closed'));
  filters.append(search,status);wrap.append(filters);
  const results=el('div',undefined,'ticket-report-list');wrap.append(results);
  const draw=()=>{results.replaceChildren();const term=search.value.trim().toLocaleLowerCase('pt-BR');
   const filtered=tickets.filter(t=>{const s=t.closed?'closed':t.assigned?'assigned':'waiting';return(status.value==='all'||status.value===s)&&(!term||String(t.id||'').toLowerCase().includes(term));})
    .sort((a,b)=>(Number(b.createdAt)||Date.parse(b.createdAt)||0)-(Number(a.createdAt)||Date.parse(a.createdAt)||0));
   results.append(el('p',filtered.length+' de '+tickets.length+' tickets encontrados.','hint'));
   for(const t of filtered){const stateLabel=t.closed?'Encerrado':t.assigned?'Em atendimento':'Aguardando atendente',card=el('article',undefined,'ticket-report-card'),head=el('div',undefined,'ticket-report-head');
    head.append(el('strong','Ticket #'+String(t.id||'').slice(-8)),el('span',stateLabel,'ticket-report-state '+(t.closed?'is-closed':t.assigned?'is-assigned':'is-waiting')));
    card.append(head,el('p','Aberto: '+date(t.createdAt),'hint'));if(t.closedAt)card.append(el('p','Encerrado: '+date(t.closedAt),'hint'));
    if(t.assigned)card.append(el('p','Responsável atribuído','ticket-report-assignee'));
    const history=Array.isArray(t.history)?t.history:[],details=el('details',undefined,'ticket-report-history');details.append(el('summary','Histórico de ações ('+history.length+')'));
    if(history.length){const entries=el('ol');history.slice().sort((a,b)=>(Number(a.at)||Date.parse(a.at)||0)-(Number(b.at)||Date.parse(b.at)||0)).forEach(event=>{const line=el('li');line.append(el('strong',event.label||'Ação registrada'));const meta=[event.actor?'Responsável: '+label(event.actor):'',event.at?date(event.at):''].filter(Boolean).join(' · ');if(meta)line.append(el('small',meta,'muted-small'));entries.append(line)});details.append(entries);}
    else details.append(el('p','Nenhuma ação adicional registrada.','hint'));card.append(details);results.append(card);
   }
   if(!filtered.length)note(results,'Nenhum ticket corresponde aos filtros.');
  };
  search.oninput=draw;status.onchange=draw;draw();return;
 }
 const statuses={scheduled:'Agendada',started:'Em andamento',closed:'Encerrada',inscrito:'Inscrito',aprovado:'Aprovado',reprovado:'Reprovado'};
 if(!list?.length){note(wrap,'Nenhum registro neste módulo.');return}
 const group=(box,title,values)=>{const h=el('details');h.append(el('summary',title+' ('+values.length+')'));const ul=el('ul');for(const v of values)ul.append(el('li',v));if(!values.length)ul.append(el('li','Nenhum'));h.append(ul);box.append(h)};
 for(const x of list){const box=el('section',undefined,'bot-section');wrap.append(box);
  if(tab==='bot-reunioes'){box.append(el('h3',x.title),el('p',date(x.when)+' · '+(statuses[x.status]||x.status)+' · Convocados: '+(x.convoked??'a definir'),'hint'));group(box,'🟢 Presentes',(x.present||[]).map(label));group(box,'🔴 Faltaram',(x.absent||[]).map(label));group(box,'🟡 Justificadas',(x.justified||[]).map(label));group(box,'⏳ Em análise',(x.pending||[]).map(label));}
  else if(tab==='bot-cursos'){const students=x.students||[];box.append(el('h3',x.title),el('p',date(x.when)+' · '+(x.closed?'Encerrado':'Aberto')+' · Vagas '+students.length+'/'+x.capacity+' · Nota mínima '+x.minScore,'hint'));group(box,'Alunos e resultados',students.map(v=>label(v.id)+' · '+(statuses[v.status]||v.status)+(v.score!=null?' · '+v.score+'/100':'')));}
 }
}
function botConfigPage(){
 const rows=$('rows'),filters=$('filters');filters.hidden=false;
 if(!state.canEdit){
  const reason=state.data?.accessReason;
  const message=reason==='discord-bot-not-configured'?'A verificação de permissões não funciona: falta DISCORD_BOT_TOKEN nas variáveis do site na Discloud. O selo de dono do bot não dá acesso automático à edição.':
   reason==='discord-unavailable'?'A API não conseguiu confirmar seus cargos no Discord. Verifique DISCORD_BOT_TOKEN nas variáveis do site na Discloud e se o bot está neste servidor.':
   reason==='bot-owner-readonly'?'Você é dono do bot, mas isso não significa ser dono deste servidor. Para salvar, precisa ser dono deste servidor ou ter Administrador no Discord.':
   'Sua conta está em modo consulta. Para salvar, precisa ser dono deste servidor ou ter um cargo com a permissão oficial Administrador no Discord.';
  note(rows,message,'warning-note');
 }
 if(state.botEditorGuild!==state.guild&&!state.botLoading&&!state.botError){state.botEditor=null;state.botDraft=null;fetchBotEditor();note(rows,'Carregando as configurações deste servidor…');return}
 if(!state.botEditor&&!state.botLoading){if(state.botError){note(rows,state.botError,'error');const retry=el('button','Tentar novamente','button');retry.onclick=()=>{state.botError='';fetchBotEditor()};rows.append(retry);return}note(rows,'Carregando configurações…');fetchBotEditor();return}
 if(state.botLoading&&state.botLoadingGuild===state.guild){note(rows,'Carregando configurações…');return}
 const config=state.botDraft,editor=state.botEditor;
 if(!config){note(rows,'As configurações deste servidor ainda não estão disponíveis. Confira se o Nero Bot está ativo e tente novamente.','warning-note');const r=el('button','Verificar novamente','button');r.onclick=()=>{state.botEditor=null;fetchBotEditor()};rows.append(r);return}
 const intro=el('div',undefined,'bot-config-banner');intro.append(el('strong',state.canEdit?'Configurações do servidor':'Visualização sem permissão de edição'));if(editor.configInitialized===false)intro.append(el('p','Primeira configuração deste servidor: salve cada seção antes de trocar de tela.','hint'));
 if(editor.revision>0){
  const synced=Number(editor.appliedRevision)>=editor.revision;
  intro.append(el('small',synced?'Bot sincronizado · revisão '+editor.revision:'Revisão '+editor.revision+' salva · aguardando o bot. Use Recarregar para conferir.','hint'));
 }
 rows.append(intro);
 const grid=el('div',undefined,'bot-config-form');rows.append(grid);
 let livePreview=null;
 const section=(heading,description)=>{const body=el('section',undefined,'bot-section');body.append(el('h3',heading),el('p',description,'bot-section-description'));grid.append(body);return body};
 const update=()=>{state.botDirty=true;grid.querySelector('.bot-actions')?.classList.add('pending');state.botError='';const msg=rows.querySelector('.bot-status');if(msg)msg.textContent='Alterações não salvas. Toque em Salvar para enviar ao bot.';livePreview?.()};
 const markRegistrationField=(...keys)=>{state.botRegistrationDirtyFields??=new Set();for(const key of keys)state.botRegistrationDirtyFields.add(key)};
 const field=(wrap,label,value,change,{type='text',max=150,min,maxNum,step}={})=>{const box=el('label',undefined,'bot-field'+(type==='checkbox'?' bot-toggle':'')),text=el('span',label),i=el('input');i.type=type;if(type==='checkbox'){i.checked=!!value;i.setAttribute('role','switch');i.setAttribute('aria-checked',String(!!value));}else i.value=value??'';if(max)i.maxLength=max;if(min!==undefined)i.min=min;if(maxNum!==undefined)i.max=maxNum;if(step)i.step=step;
  i.onchange=()=>{if(type==='checkbox')i.setAttribute('aria-checked',String(i.checked));change(type==='checkbox'?i.checked:type==='number'?Number(i.value):i.value);update()};box.append(text,i);wrap.append(box);return i};
 const searchKey=window.NeroManager?.normalize||(v=>v.normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase());
 const resourceSearch=(label,filter)=>{
  const input=el('input');input.type='search';input.placeholder=label;input.setAttribute('aria-label',label);
  input.oninput=()=>filter(searchKey(input.value.trim()));return input;
 };
 const drop=(wrap,label,options,value,change,{navigationOnly=false}={})=>{const box=el('label',undefined,'bot-field'),title=el('span',label),sel=el('select');for(const [name,id] of options)sel.append(option(name,id));sel.value=value??'';sel.onchange=()=>{change(sel.value);if(!navigationOnly)update()};box.append(title);
 if(value&&sel.selectedIndex<0){const missing=option('Indisponível · '+value,value);sel.append(missing);sel.value=value;box.append(el('small','Confira este item no Discord.','warning-note'))}
 box.append(sel);wrap.append(box);return sel};
 const roleOptions=[['Nenhum cargo',''],...editor.roles.map(r=>[r.name,r.id])];
 const channelOptions=[['Nenhum canal',''],...editor.channels.filter(c=>[0,5].includes(c.type)).map(c=>['#'+c.name,c.id])];
  const categoryOptions=[['Nenhuma categoria',''],...editor.channels.filter(c=>c.type===4).map(c=>[c.name,c.id])];
 const rolesMulti=(wrap,label,selected,change,max=5)=>{const area=el('fieldset',undefined,'bot-check-group');area.append(el('legend',label));const holder=el('div',undefined,'bot-check-list'),picked=new Set(selected||[]),checks=new Map(),chosen=el('div',undefined,'bot-selected-roles');
  const sync=()=>{chosen.replaceChildren();if(!picked.size){chosen.append(el('small','Nenhum cargo selecionado.','muted-small'));return}for(const id of picked){const role=editor.roles.find(r=>r.id===id),item=el('div',undefined,'bot-selected-role'),name=el('span',role?.name||('Cargo '+id)),remove=el('button','Remover','button ghost');remove.type='button';remove.setAttribute('aria-label','Remover '+(role?.name||'cargo')+' desta lista');remove.onclick=()=>{picked.delete(id);const check=checks.get(id);if(check)check.checked=false;change([...picked]);sync();update()};item.append(name,remove);chosen.append(item)}};
  for(const role of editor.roles){const lab=el('label',undefined,'bot-check'),check=el('input');checks.set(role.id,check);check.type='checkbox';check.checked=picked.has(role.id);check.onchange=()=>{if(check.checked&&picked.size>=max){check.checked=false;uiNotice('Escolha no máximo '+max+' cargos para este campo.','Limite de cargos');return}if(check.checked)picked.add(role.id);else picked.delete(role.id);change([...picked]);sync();update()};lab.append(check,el('span',role.name));holder.append(lab)}
  if(checks.size>6)area.append(resourceSearch('Filtrar cargos',q=>{for(const check of checks.values())check.parentElement.hidden=!searchKey(check.parentElement.textContent).includes(q)}));area.append(holder,el('p','Cargos selecionados','hint'),chosen);sync();wrap.append(area)};
 const heading=(text)=>grid.append(el('h4',text,'bot-subheading'));
 if(state.tab==='bot-geral'){
  const c=section('Funcionamento do ponto','Defina as horas obrigatórias para o servidor inteiro, a modalidade e o fuso.');
  const basics=el('div',undefined,'bot-two-cols');c.append(basics);
  const enabled=field(basics,'Ativar equipes no Discord',config.pointMode==='team',v=>config.pointMode=v?'team':'individual',{type:'checkbox'});
  enabled.setAttribute('aria-description','Ativado exige montar a equipe; desligado libera ponto individual. Salve para aplicar a mudança.');
  basics.append(el('p','Ativado: iniciar em equipe, enviar convites e aguardar aceites. Desativado: ponto individual, sem convites. O bot atualiza o painel depois que receber a configuração.','hint'));
  field(basics,'Fuso horário',config.timezone,v=>config.timezone=v,{max:60});
  const hours=section('⏱️ Horas obrigatórias para todos os turnos','Uma única meta diária vale para manhã, tarde, noite e madrugada. O padrão é 2 horas.');
  field(hours,'Horas obrigatórias por dia (1 a 24)',config.requiredHours??2,v=>config.requiredHours=v,{type:'number',min:1,maxNum:24});
  hours.append(el('p','O cartão encerra automaticamente ao atingir a meta de tempo trabalhado, sem contar pausas. Em equipe, o cartão fecha quando todos os integrantes válidos cumprem a meta. A nova meta vale para os cartões abertos depois de salvar.','hint'));
  const team=section('Convites e equipe','Controle o tempo dos convites e a quantidade de integrantes.');
  const teamFields=el('div',undefined,'bot-two-cols');team.append(teamFields);
  field(teamFields,'Duração do convite (minutos)',config.inviteMinutes,v=>config.inviteMinutes=v,{type:'number',min:5,maxNum:60});
  field(teamFields,'Mínimo de integrantes',config.minMembers,v=>config.minMembers=v,{type:'number',min:2,maxNum:4});
  field(teamFields,'Máximo de integrantes',config.maxMembers,v=>config.maxMembers=v,{type:'number',min:2,maxNum:4});
 }
 if(state.tab==='bot-turnos'){
  const c=section('Turnos ativos e logs individuais','Configure cada turno separadamente. Cada turno tem seu próprio canal de log no Discord; os registros não são misturados. Você pode alternar entre turnos sem perder alterações ainda não salvas.');
  drop(c,'Turno',[['Manhã','manha'],['Tarde','tarde'],['Noite','noite'],['Madrugada','madrugada']],state.botShift,v=>{state.botShift=v;render()},{navigationOnly:true});
  const t=config.shifts[state.botShift];
  const fields=el('div',undefined,'bot-two-cols');c.append(fields);
  field(fields,'Início (HH:MM)',t.start,v=>t.start=v,{type:'time'});
  field(fields,'Fim (HH:MM)',t.end,v=>t.end=v,{type:'time'});
  rolesMulti(c,'Cargos pertencentes ao turno',t.roleIds,v=>t.roleIds=v);
  rolesMulti(c,'Responsáveis pelo turno',t.supervisorRoles,v=>t.supervisorRoles=v);
  c.append(el('p','No site, estes cargos podem consultar exclusivamente o turno selecionado: cartões, cancelamentos, presença, advertências e relatórios. Administração do servidor continua com acesso geral.','hint'));
  drop(c,'Canal exclusivo de logs deste turno',channelOptions,t.logChannelId,v=>t.logChannelId=v||null);
  c.append(el('p','O log selecionado recebe os registros operacionais deste turno. Configure manhã, tarde, noite e madrugada individualmente.','hint'));
 }
 if(state.tab==='bot-canais'){
  const core=section('Serviço e auditoria','Selecione o cargo temporário de quem está em serviço e o canal de auditoria.');
  const coreFields=el('div',undefined,'bot-two-cols');core.append(coreFields);
  const serviceRoles=[['Nenhum cargo',''],...editor.roles.filter(r=>r.serviceRoleAllowed!==false).map(r=>[r.name,r.id])];
  if(config.serviceRoleId&&!serviceRoles.some(([,id])=>id===config.serviceRoleId)){
   serviceRoles.push(['Cargo indisponível • escolha outro',config.serviceRoleId]);
  }
  core.append(el('p','O cargo temporário não pode ter Administrador, Gerenciar Servidor ou Gerenciar Cargos.','hint'));
  drop(coreFields,'Cargo temporário: Em serviço',serviceRoles,config.serviceRoleId,v=>config.serviceRoleId=v||null);
  drop(coreFields,'Canal de auditoria',channelOptions,config.auditChannelId,v=>config.auditChannelId=v||null);
  const presence=section('📋 Resumo geral de presença','Este canal recebe o relatório consolidado de presença do servidor. Ele não substitui os logs individuais configurados dentro de cada turno.');
  drop(presence,'Canal dos relatórios de presença',channelOptions,config.presenceChannelId,v=>config.presenceChannelId=v||null);
  presence.append(el('p','Os registros detalhados de cada turno continuam sendo enviados ao canal exclusivo configurado em Turnos Ativos. Este destino é apenas o resumo geral consolidado.','hint'));
   }
 if(state.tab==='bot-painel'){
  const c=section('Painel de bate-ponto no Discord','Edite título, descrição e GIF do painel de ponto.');
  const titleInput=field(c,'Título do painel',config.panel.title,v=>config.panel.title=v,{max:100});
  titleInput.addEventListener('input',()=>{config.panel.title=titleInput.value;update()});
  const lab=el('label',undefined,'bot-field');lab.append(el('span','Descrição do painel'));const ta=el('textarea');ta.rows=6;ta.maxLength=1600;ta.value=config.panel.description;ta.oninput=()=>{config.panel.description=ta.value;update()};lab.append(ta);c.append(lab);
  imageUploadField(c,'Imagem/GIF do painel de ponto',config.panel.customGif||'',v=>{config.panel.customGif=v;update()},'bate-ponto');
  const preview=makeDiscordPreview('ponto',()=>config.panel),layout=el('div',undefined,'discord-editor-layout');
  grid.append(layout);layout.append(c,preview.root);livePreview=preview.refresh;livePreview();
 }
 if(state.tab==='bot-justificativas'){
  const channels=section('📥 Canais de justificativas','Escolha onde os pedidos serão analisados e onde as decisões ficarão registradas.');
  const channelFields=el('div',undefined,'bot-two-cols');channels.append(channelFields);
  drop(channelFields,'Canal de análise',channelOptions,config.justifications.reviewChannelId,v=>config.justifications.reviewChannelId=v||null);
  drop(channelFields,'Canal de logs de aprovação e reprovação',channelOptions,config.justifications.logChannelId,v=>config.justifications.logChannelId=v||null);
  config.justifications.panelVisual??={title:'Justificativa de ausência',description:'Solicite a análise de uma ausência pela Central de Horas.',customGif:null};
  const jp=config.justifications.panelVisual;
  const visual=section('🎨 Aparência do painel','Personalize o título, a descrição e o GIF exibidos no painel do Discord.');
  const titleInput=field(visual,'Título do painel',jp.title,v=>jp.title=v,{max:100});
  titleInput.addEventListener('input',()=>{jp.title=titleInput.value;update()});
  const lab=el('label',undefined,'bot-field');lab.append(el('span','Descrição do painel'));const ta=el('textarea');ta.rows=5;ta.maxLength=1600;ta.value=jp.description;ta.oninput=()=>{jp.description=ta.value;update()};lab.append(ta);visual.append(lab);
  imageUploadField(visual,'Imagem/GIF do painel',jp.customGif||'',v=>{jp.customGif=v;update()},'justificativas');
  const preview=makeDiscordPreview('justificativa',()=>jp),layout=el('div',undefined,'discord-editor-layout');
  grid.append(layout);layout.append(visual,preview.root);livePreview=preview.refresh;livePreview();
  visual.append(el('p','As solicitações, os canais de análise e o visual do painel são salvos juntos para este servidor.','hint'));
 }
if(state.tab==='bot-registro-config'){
 config.modules??={};
 const x=config.modules.registration??={enabled:true,logChannelId:null,approvedRoleIds:[],removeRoleIds:[],reviewerRoleIds:[],nicknameTag:'',nicknameTemplate:'『{tag}』 {name} {id}',bannerUrl:null,panelTitle:'Central de Registro',panelDescription:'Realize seu registro oficial. Preencha os dados e envie a foto de comprovação.'};
 const visual=section('Identidade do painel','Personalize o painel de registro no Discord. O GIF NERO REGISTRO pode ser usado como banner padrão ou substituído aqui.');
 field(visual,'Título do painel',x.panelTitle,v=>{x.panelTitle=v;markRegistrationField('panelTitle')},{max:100});field(visual,'Descrição',x.panelDescription,v=>{x.panelDescription=v;markRegistrationField('panelDescription')},{max:1000});imageUploadField(visual,'Banner / GIF do painel',x.bannerUrl||'',v=>{x.bannerUrl=v||null;markRegistrationField('bannerUrl');update()},'registro');
 const access=section('Aprovação e LOG','Defina quem recebe o cargo e onde a equipe acompanha os registros.');
 field(access,'Sistema de registro ativo',x.enabled,v=>{x.enabled=v;markRegistrationField('enabled')},{type:'checkbox'});drop(access,'Canal de LOG',channelOptions,x.logChannelId,v=>{x.logChannelId=v||null;markRegistrationField('logChannelId')});rolesMulti(access,'Cargos adicionados após aprovação (até 25)',x.approvedRoleIds||(x.approvedRoleId?[x.approvedRoleId]:[]),v=>{x.approvedRoleIds=v;delete x.approvedRoleId;markRegistrationField('approvedRoleIds')},25);rolesMulti(access,'Cargos para remover após aprovação',x.removeRoleIds||[],v=>{x.removeRoleIds=v;markRegistrationField('removeRoleIds')},25);rolesMulti(access,'Cargos responsáveis por analisar',x.reviewerRoleIds,v=>{x.reviewerRoleIds=v;markRegistrationField('reviewerRoleIds')},25);
 const identity=section('Identidade e TAG','Defina a TAG que será aplicada ao apelido quando o registro for aprovado.');
 field(identity,'TAG padrão (sem os símbolos)',x.nicknameTag,v=>{x.nicknameTag=v;x.nicknameTemplate='『{tag}』 {name} {id}';markRegistrationField('nicknameTag','nicknameTemplate')},{max:24});
 identity.append(el('p','Formato automático: 『'+(x.nicknameTag||'TAG')+'』 Nome 125. O NERO usa TAG, nome e ID, sem barra ou ponto entre nome e ID.','hint'));
 const history=section('Histórico de registros','Os registros aprovados e reprovados serão preservados no histórico do servidor, com data, responsável, ID e resultado. A foto enviada ficará vinculada ao registro.');
 const records=Array.isArray(state.data?.registrationRecords)?state.data.registrationRecords:[];
 history.append(el('p',records.length+' registro(s) sincronizado(s) no histórico permanente.','hint'));
 const list=el('div',undefined,'nero-registration-history');
 if(!records.length)list.append(el('p','Nenhum registro recebido ainda. Os próximos envios e decisões aparecerão aqui.','hint'));
 for(const item of records){
  const card=el('article',undefined,'nero-history-card');
  const heading=el('div',undefined,'nero-history-heading');
  heading.append(el('strong',String(item.id||'').slice(0,8).toUpperCase()),el('span',item.status==='approved'?'APROVADO':item.status==='rejected'?'REPROVADO':'PENDENTE','nero-history-status '+(item.status||'pending')));
  const detail=el('p',(item.city_name||'—')+' · ID '+(item.player_id||'—')+' · WhatsApp '+(item.whatsapp||'—'),'');
  const date=el('small',item.submitted_at?new Date(item.submitted_at).toLocaleString('pt-BR'):'Data não informada','hint');
  card.append(heading,detail,date);
  if(item.evidence_url){const link=el('a','Abrir foto do registro','button ghost');link.href=item.evidence_url;link.target='_blank';link.rel='noopener noreferrer';card.append(link)}
  if(item.reviewed_by)card.append(el('small','Analisado por '+item.reviewed_by+(item.reviewed_at?' em '+new Date(item.reviewed_at).toLocaleString('pt-BR'):''),'hint'));
  if(item.rejection_reason)card.append(el('p','Motivo: '+item.rejection_reason,'hint'));
  list.append(card);
 }
 history.append(list);
 const preview=makeDiscordPreview('registro',()=>({title:x.panelTitle,customGif:x.bannerUrl,description:x.panelDescription+'\n\nFormulário: nome na cidade, ID, WhatsApp e foto do registro.\nApelido após aprovação: 『'+(x.nicknameTag||'TAG')+'』 Nome'}));const layout=el('div',undefined,'discord-editor-layout');grid.append(layout);layout.append(visual,preview.root);livePreview=preview.refresh;livePreview();
}
if(state.tab==='bot-atendimento-config'){
 config.modules??={};const x=config.modules.support??={title:'Central de Atendimento',description:'Olá! Seja bem-vindo(a) à nossa central de atendimento.',rules:'',footer:'Nero Bot • Sistema de Atendimento',color:'#DC2626',bannerUrl:null,iconUrl:null,categoryId:null,logChannelId:null,roleIds:[],responsibleRoleIds:[],limit:1,deleteDelay:5,mentionStaff:false,allowClaim:true,allowOwnerClose:false,allowTransfer:true,requestRating:false,opening:'Seu atendimento foi aberto. Aguarde nossa equipe.',inactivity:0};
 const visual=section('Identidade e painel','Personalize o painel público de atendimento.');
 field(visual,'Título',x.title,v=>x.title=v,{max:100});field(visual,'Descrição',x.description,v=>x.description=v,{max:1000});field(visual,'Regras',x.rules,v=>x.rules=v,{max:1000});field(visual,'Rodapé',x.footer,v=>x.footer=v,{max:100});field(visual,'Cor hexadecimal',x.color,v=>x.color=v,{max:7});imageUploadField(visual,'Banner do atendimento',x.bannerUrl||'',v=>{x.bannerUrl=v||null;update()},'atendimento-banner');imageUploadField(visual,'Ícone do atendimento',x.iconUrl||'',v=>{x.iconUrl=v||null;update()},'atendimento-icone');
 const channels=section('Canais e equipe de atendimento','Configure onde os tickets serão criados e quais cargos recebem acesso à equipe.');drop(channels,'Categoria onde os tickets serão criados',categoryOptions,x.categoryId,v=>x.categoryId=v||null);drop(channels,'Canal privado para os logs',channelOptions,x.logChannelId,v=>x.logChannelId=v||null);rolesMulti(channels,'Cargos de atendimento (equipe geral)',x.roleIds,v=>x.roleIds=v,10);channels.append(el('p','Esses cargos formam a equipe padrão que recebe acesso aos atendimentos.','hint'));
  const responsible=section('Cargo responsável pelo atendimento','Adicione os cargos que poderão assumir os tickets e ficar responsáveis pelo atendimento. Você pode selecionar vários cargos, sem depender da equipe geral.');
  rolesMulti(responsible,'Adicionar cargos responsáveis pelo atendimento (até 10)',x.responsibleRoleIds||[],v=>x.responsibleRoleIds=v,10);
  responsible.append(el('p','Você pode selecionar vários cargos. Use a lista abaixo para marcar cada cargo; os selecionados aparecem separados e podem ser removidos individualmente. Essa permissão é independente dos cargos de atendimento geral.','hint'));
 const behavior=section('Comportamento dos tickets','Limites e ações disponíveis.');const pair=el('div',undefined,'bot-two-cols');behavior.append(pair);field(pair,'Tickets por membro',x.limit,v=>x.limit=v,{type:'number',min:1,maxNum:10});drop(pair,'Excluir ticket após fechar', [['Imediatamente','0'],['5 segundos','5'],['10 segundos','10'],['30 segundos','30']],String(x.deleteDelay),v=>x.deleteDelay=Number(v));field(pair,'Inatividade para encerrar (horas)',x.inactivity,v=>x.inactivity=v,{type:'number',min:0,maxNum:720});field(behavior,'Mensagem inicial',x.opening,v=>x.opening=v,{max:1000});
 for(const [label,key] of [['Mencionar equipe','mentionStaff'],['Permitir assumir ticket','allowClaim'],['Solicitante pode fechar','allowOwnerClose'],['Permitir transferência','allowTransfer'],['Solicitar avaliação por DM','requestRating']])field(behavior,label,x[key],v=>x[key]=v,{type:'checkbox'});
 const opts=section('Opções do painel','Uma opção por linha: nome | identificador | descrição. Até 25 opções.');const area=el('label',undefined,'bot-field');area.append(el('span','Opções de atendimento'));const ta=el('textarea');ta.rows=8;ta.maxLength=6000;ta.value=(x.options||[]).map(o=>[o.label,o.value,o.description||''].join(' | ')).join('\n');ta.oninput=()=>{const previousOptions=x.options||[];x.options=ta.value.split(/\r?\n/).filter(Boolean).map(line=>{const [label,value,...desc]=line.split('|').map(v=>v.trim());const previous=previousOptions.find(item=>item.value===value||item.label===label)||{};return {label,value,description:desc.join(' | '),emoji:previous.emoji||'',roleIds:Array.isArray(previous.roleIds)?previous.roleIds:[],categoryId:previous.categoryId||null}});update()};area.append(ta);opts.append(area);
 for(const option of x.options||[]){const item=section('Configurar opção: '+option.label,'Emoji, cargos e categoria específicos desta opção. Se deixar vazio, usa as configurações gerais.');field(item,'Emoji da opção',option.emoji||'',v=>{option.emoji=v;update()},{max:64});rolesMulti(item,'Cargos responsáveis por esta opção',option.roleIds||[],v=>{option.roleIds=v;update()},10);drop(item,'Categoria específica',categoryOptions,option.categoryId||null,v=>{option.categoryId=v||null;update()});}
}
if(state.tab==='bot-reunioes-config'){
 config.modules??={};const x=config.modules.meetings??={noticeChannelId:null,categoryId:null,reportChannelId:null,publishRequestId:null};const c=section('Logs e canais de reuniões','Defina onde os avisos e relatórios das reuniões serão enviados.');
 drop(c,'Canal de avisos e painel público',channelOptions,x.noticeChannelId,v=>x.noticeChannelId=v||null);drop(c,'Categoria de reuniões',categoryOptions,x.categoryId,v=>x.categoryId=v||null);drop(c,'Canal de relatórios e análise',channelOptions,x.reportChannelId,v=>x.reportChannelId=v||null);
 c.append(el('p','Os destinos são independentes da aparência do painel. Para trocar o banner ou publicar a central, use a aba Painel e publicação.','hint'));
}
if(state.tab==='bot-reunioes-painel'){
 config.modules??={};const x=config.modules.meetings??={noticeChannelId:null,categoryId:null,reportChannelId:null,publishRequestId:null,bannerUrl:null};const c=section('Painel e publicação de reuniões','Personalize o visual e publique ou atualize a central interativa no Discord.');
 imageUploadField(c,'Banner da central de reuniões',x.bannerUrl||'',v=>{x.bannerUrl=v||null;update()},'reunioes');
 const publish=el('button','Publicar / atualizar painel de reuniões','button');publish.type='button';publish.onclick=()=>{if(!x.noticeChannelId){uiNotice('Configure e salve primeiro o canal de avisos na aba Logs e canais.');return;}if(!state.canEdit)return;try{x.publishRequestId=crypto.randomUUID()}catch{x.publishRequestId='nero-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,12)}update();publish.textContent='Solicitação pronta · salvando…';save.click()};c.append(publish,el('p','Depois de publicar, abra o canal escolhido no Discord e use o botão Criar reunião da central. A equipe poderá iniciar, acompanhar presença e encerrar cada reunião pelo próprio painel.','hint'));
 const open=el('a','Abrir canal no Discord','button ghost');open.target='_blank';open.rel='noopener noreferrer';open.href=x.noticeChannelId?'https://discord.com/channels/'+state.guild+'/'+x.noticeChannelId:'#';open.setAttribute('aria-disabled',x.noticeChannelId?'false':'true');if(!x.noticeChannelId)open.onclick=e=>{e.preventDefault();uiNotice('Selecione primeiro o canal de avisos na aba Logs e canais.');};c.append(open);
 const preview=makeDiscordPreview('reunioes',()=>({title:'NERO | REUNIÕES',description:'Agendadas: 0 • Em andamento: 0 • Encerradas: 0\\nCanal de avisos: '+(x.noticeChannelId?(channelOptions.find(v=>v[1]===x.noticeChannelId)?.[0]||'Canal selecionado'):'Não configurado')+'\\nUse Criar reunião para agendar um encontro.'}));const layout=el('div',undefined,'discord-editor-layout');grid.append(layout);layout.append(c,preview.root);livePreview=preview.refresh;livePreview();
}
if(state.tab==='bot-hierarquia'){
 config.modules??={};const x=config.modules.hierarchy??={managerRoles:[],rankRoles:[],showEmpty:false,count:true,titleStyle:'upper',order:'discord',banner:true,channelId:null};const c=section('Cargos e permissões','Defina cargos que aparecem no efetivo e quem administra o sistema.');
 rolesMulti(c,'Cargos gestores',x.managerRoles,v=>x.managerRoles=v,25);rolesMulti(c,'Cargos hierárquicos (ordem desejada)',x.rankRoles,v=>x.rankRoles=v,25);drop(c,'Canal de publicação do efetivo',channelOptions,x.channelId,v=>x.channelId=v||null);
 const v=section('Aparência e organização','Ajuste a publicação do efetivo.');field(v,'Exibir cargos vazios',x.showEmpty,z=>x.showEmpty=z,{type:'checkbox'});field(v,'Exibir contagem de membros',x.count,z=>x.count=z,{type:'checkbox'});field(v,'Exibir banner',x.banner,z=>x.banner=z,{type:'checkbox'});drop(v,'Estilo do título',[['Maiúsculas','upper'],['Normal','normal']],x.titleStyle,z=>x.titleStyle=z);drop(v,'Ordem dos cargos',[['Ordem do Discord','discord'],['Ordem personalizada','manual']],x.order,z=>x.order=z);
 imageUploadField(v,'Banner da Central de Hierarquia',x.bannerUrl||'',z=>{x.bannerUrl=z||null;update()},'hierarquia');
 const warning=x.warnings??={enabled:false,managerRoles:[],roleIds:[null,null,null],publicationChannelId:null};
 const discipline=section('Advertências disciplinares','Configuração separada do efetivo. O limite de três advertências escritas/graves é fixo; a verbal não gera cartão.');
 field(discipline,'Ativar sistema de advertências',warning.enabled,z=>warning.enabled=z,{type:'checkbox'});
 rolesMulti(discipline,'Cargos autorizados a aplicar advertências',warning.managerRoles,z=>warning.managerRoles=z,25);
 for(let n=0;n<3;n++)drop(discipline,(n+1)+'ª advertência · cargo exclusivo',roleOptions,warning.roleIds[n],z=>warning.roleIds[n]=z||null);
 drop(discipline,'Canal de publicação dos cartões',channelOptions,warning.publicationChannelId,z=>warning.publicationChannelId=z||null);
 discipline.append(el('p','Os três cargos precisam ser diferentes, sem permissões, exclusivos e abaixo do cargo do Nero. Ao ativar, os três cargos e o canal são obrigatórios.','hint'));

}
if(state.tab==='bot-competicoes'){
 config.modules??={};const x=config.modules.competitions??={announce:null,logs:null,winners:null,roleIds:[],dm:true,warn:true,bannerUrl:null};const c=section('Canais da competição','Separe anúncios, registros internos e vencedores.');drop(c,'Canal de anúncios',channelOptions,x.announce,v=>x.announce=v||null);drop(c,'Canal de registros privados',channelOptions,x.logs,v=>x.logs=v||null);drop(c,'Canal de vencedores',channelOptions,x.winners,v=>x.winners=v||null);
 const p=section('Permissões e notificações','Defina quem pode pontuar e quais avisos serão enviados.');rolesMulti(p,'Cargos autorizados a aplicar pontos',x.roleIds,v=>x.roleIds=v,10);field(p,'Enviar resultado por mensagem privada',x.dm,v=>x.dm=v,{type:'checkbox'});field(p,'Enviar avisos de prazo',x.warn,v=>x.warn=v,{type:'checkbox'});imageUploadField(p,'Banner das competições',x.bannerUrl||'',v=>{x.bannerUrl=v||null;update()},'competicoes');
}
if(state.tab==='bot-boletins'){
 config.modules??={};const x=config.modules.boletins??={prisonChannelId:null,vehicleChannelId:null,prisonRoleId:null,vehicleRoleId:null};const c=section('Boletim de prisão','Canal de publicação e cargo autorizado.');drop(c,'Canal do boletim de prisão',channelOptions,x.prisonChannelId,v=>x.prisonChannelId=v||null);drop(c,'Cargo autorizado',roleOptions,x.prisonRoleId,v=>x.prisonRoleId=v||null);
 const v=section('Apreensão de veículo','Canal e cargo específicos deste formulário.');drop(v,'Canal de apreensão',channelOptions,x.vehicleChannelId,z=>x.vehicleChannelId=z||null);drop(v,'Cargo autorizado',roleOptions,x.vehicleRoleId,z=>x.vehicleRoleId=z||null);
 imageUploadField(v,'Banner da Central de Boletins',x.bannerUrl||'',z=>{x.bannerUrl=z||null;update()},'boletins');
}
if(state.tab==='bot-relatorios'){
 const c=section('Relatórios de Presença / APF','Publica automaticamente o resumo por turno usando os registros de ponto, justificativas e folgas sincronizadas.');
 drop(c,'Canal de relatórios automáticos',channelOptions,config.presenceLogChannelId,v=>config.presenceLogChannelId=v||null);
 field(c,'Ativar relatórios automáticos',config.presenceReportsEnabled,v=>config.presenceReportsEnabled=v,{type:'checkbox'});
 c.append(el('p','O bot precisa de Ver canal e Enviar mensagens no canal escolhido. A configuração vale por servidor.','hint'));
}
// O cargo de entrada e a imagem são configurados por servidor, sem afetar outras guilds. O painel também sincroniza o cargo automático no contrato do bot. O editor mantém a seleção isolada por guildId.
if(state.tab==='bot-boasvindas'){
  const defaults={join:{enabled:false,channelId:null,message:'Bem-vindo(a), {membro}, ao {servidor}! Somos {total} membros.'},leave:{enabled:false,channelId:null,message:'{nome} saiu do {servidor}. Até logo!'}};
  config.welcome??={join:{...defaults.join},leave:{...defaults.leave}};
  for(const key of ['join','leave']){
   config.welcome[key]??={...defaults[key]};
   const value=config.welcome[key];
   value.title??=key==='join'?'👋 Bem-vindo(a)!':'👋 Até logo!';
   value.color??=key==='join'?'#16a34a':'#dc2626';
   value.avatar??=true;value.banner??=true;
  }
  config.welcome.invites??={enabled:false,logChannelId:null,message:'{membro} entrou usando o convite de {convidador} ({codigo}).'};
  config.welcome.boost??={enabled:false,channelId:null,logChannelId:null,message:'Obrigado {membro} pelo boost! Agora temos {boosts} impulsionamentos.'};
  const choices=[['join','Entrada','👋'],['leave','Saída','🚪'],['invites','Convites','🔎'],['boost','Boosts','💎'],['audit','Log Geral','🛡️']];
  const kind=choices.some(([k])=>k===state.welcomeEditorKind)?state.welcomeEditorKind:'join';
  const tabs=el('div',undefined,'welcome-tabs');
  for(const [key,label,icon] of choices){
   const b=el('button',undefined,'welcome-tab'+(key===kind?' active':''));
   b.type='button';b.setAttribute('aria-pressed',String(key===kind));
   const active=key==='audit'?config.guildAudit?.channelId:config.welcome[key].enabled;
   b.append(el('span',icon+' '+label),el('small',active?'ATIVO':'DESATIVADO','welcome-tab-status'));
   if(key==='audit')b.style.gridColumn='1 / -1';
   b.onclick=()=>{state.welcomeEditorKind=key;render()};
   tabs.append(b);
  }
  grid.append(tabs);
  if(kind==='join'||kind==='leave'){
  const item=config.welcome[kind],isJoin=kind==='join';if(isJoin)item.roleId??=null;
  const intro=el('div',undefined,'welcome-editor-intro');
  intro.append(el('span',isJoin?'MENSAGEM DE ENTRADA':'MENSAGEM DE SAÍDA','welcome-editor-kicker'));
  intro.append(el('h3',isJoin?'Receba novos membros com a identidade do servidor':'Personalize a mensagem de despedida'));
  intro.append(el('p',isJoin?'Defina onde o Nero publica, ajuste o texto e confira como a mensagem ficará antes de salvar.':'Configure o canal e a mensagem exibida quando alguém sair do servidor.'));
  grid.append(intro);
  const layout=el('div',undefined,'welcome-editor-layout');
  const editor=el('section',undefined,'welcome-editor-card'),preview=el('aside',undefined,'welcome-preview-card');
  layout.append(editor,preview);grid.append(layout);
  const top=el('div',undefined,'welcome-card-heading');
  top.append(el('div',isJoin?'⚙️ Configuração de entrada':'⚙️ Configuração de saída'));
  top.append(el('span',item.enabled?'Sistema ativo':'Sistema desativado','welcome-status '+(item.enabled?'is-on':'is-off')));
  editor.append(top);
  field(editor,'Ativar mensagem automática',item.enabled,v=>item.enabled=v,{type:'checkbox'});
  drop(editor,'Canal onde será publicada',channelOptions,item.channelId,v=>item.channelId=v||null);
  if(isJoin)drop(editor,'Cargo automático para novos membros',roleOptions,item.roleId||null,v=>{item.roleId=v||null;update()});
  const pair=el('div',undefined,'welcome-fields-grid');
  const titleInput=field(pair,'Título da mensagem',item.title,v=>{item.title=v;refreshPreview()},{max:100});
  const colorInput=field(pair,'Cor do destaque',item.color,v=>{item.color=v;refreshPreview()},{type:'color'});
  editor.append(pair);
  const textLabel=el('label',undefined,'bot-field welcome-message-field');
  textLabel.append(el('span','Texto da mensagem'));
  const ta=el('textarea');ta.rows=5;ta.maxLength=1000;ta.value=item.message||'';
  ta.placeholder=isJoin?'Bem-vindo(a), {membro}, ao {servidor}!':'Até logo, {nome}!';
  textLabel.append(ta);editor.append(textLabel);
  const templates=isJoin?[
   ['Padrão','Bem-vindo(a), {membro}, ao {servidor}! Somos {total} membros. Convidado por: {convidador}. Leia as regras e aproveite!'],
   ['Curta','Olá, {membro}! Que bom ter você no {servidor}.'],
   ['Comunidade','Seja bem-vindo(a), {membro}! Você é o membro nº {total} do {servidor}. Convite de: {convidador}.']
  ]:[
   ['Agradecimento','Até logo, {nome}! Obrigado por fazer parte do {servidor}.'],
   ['Curta','{nome} saiu do {servidor}. Até mais!'],
   ['Com membros','Sentiremos sua falta, {nome}! Agora somos {total} membros.']
  ];
  const presets=el('div',undefined,'welcome-presets');
  presets.append(el('span','Modelos rápidos','welcome-presets-label'));
  const presetButtons=el('div',undefined,'welcome-preset-buttons');
  for(const [label,value] of templates){
   const b=el('button',label,'button ghost');b.type='button';
   b.onclick=()=>{item.message=value;ta.value=value;update();refreshPreview()};
   presetButtons.append(b);
  }
  presets.append(presetButtons);editor.append(presets);
  const toggles=el('div',undefined,'welcome-visual-options');
  field(toggles,'Exibir avatar no cartão',item.avatar,v=>{item.avatar=v;refreshPreview()},{type:'checkbox'});
  field(toggles,'Exibir cartão visual',item.banner,v=>{item.banner=v;refreshPreview()},{type:'checkbox'});
  editor.append(toggles);
  imageUploadField(editor,'Imagem/GIF personalizado da mensagem',item.gif||'',v=>{item.gif=v||null;update();refreshPreview()},'boas-vindas-'+kind);
  const vars=el('div',undefined,'welcome-variables');
  vars.append(el('strong','Variáveis disponíveis'));
  vars.append(el('p','{membro} menção • {nome} nome • {servidor} servidor • {total} membros • {convidador} quem convidou • {codigo} código do convite • {usos} usos'));
  editor.append(vars);
  const previewHead=el('div',undefined,'welcome-preview-heading');
  previewHead.append(el('span','PRÉVIA AO VIVO','welcome-editor-kicker'),el('strong','Como aparece no Discord'));
  preview.append(previewHead);
  const discord=el('div',undefined,'welcome-discord-window');
  discord.append(el('div','# '+(isJoin?'boas-vindas':'despedidas'),'welcome-discord-channel'));
  const message=el('div',undefined,'welcome-discord-message');
  const botAvatar=el('span','N','welcome-discord-avatar');
  const body=el('div',undefined,'welcome-discord-body');
  const author=el('div',undefined,'welcome-discord-author');
  author.append(el('strong','Nero Bot'),el('span','BOT','welcome-discord-bot'),el('small','agora'));
  const embed=el('div',undefined,'welcome-discord-embed');
  const previewTitle=el('strong',undefined,'welcome-discord-title');
  const previewText=el('p',undefined,'welcome-discord-text');
  const previewMember=el('small',undefined,'welcome-discord-member');
  const generated=el('div',undefined,'welcome-generated-card');
  generated.append(el('span',isJoin?'NOVO MEMBRO':'ATÉ LOGO','welcome-generated-kicker'),el('strong','Nome do membro','welcome-generated-name'),el('small','Seu servidor • Membro nº 150','welcome-generated-detail'));
  const gif=el('img',undefined,'welcome-custom-gif');gif.alt='GIF personalizado da mensagem';gif.hidden=true;
  const gifError=el('small','Não foi possível carregar o GIF informado.','welcome-gif-error');gif.hidden=true;
  embed.append(previewTitle,previewText,previewMember,generated,gif,gifError);
  body.append(author,embed);message.append(botAvatar,body);discord.append(message);preview.append(discord);
  preview.append(el('p','Prévia ilustrativa. O cartão final é montado pelo Nero Bot com os dados reais do membro e do servidor.','welcome-preview-note'));
  const sampleVars={membro:'@Membro',nome:'Nome do membro',servidor:'Seu servidor',total:'150'};
  function refreshPreview(){
   previewTitle.textContent=item.title|| (isJoin?'👋 Bem-vindo(a)!':'🚪 Até logo!');
   previewText.textContent=String(item.message||'').replace(/\{(membro|nome|servidor|total)\}/g,(_,key)=>sampleVars[key]);
   previewMember.textContent='👤 Membro: Nome do membro  •  👥 Total: 150';
   embed.style.borderLeftColor=/^#[0-9a-f]{6}$/i.test(item.color||'')?item.color:(isJoin?'#16a34a':'#dc2626');
   generated.hidden=!item.banner;
   generated.classList.toggle('has-avatar',!!item.avatar);
   generated.querySelector('.welcome-generated-kicker').textContent=isJoin?'CARTÃO DE BOAS-VINDAS':'CARTÃO DE DESPEDIDA';
   generated.querySelector('.welcome-generated-name').textContent='Nome do membro';
   generated.querySelector('.welcome-generated-detail').textContent=sampleVars.servidor+' • Membro nº 150';
   const url=String(item.gif||'').trim();
   gif.hidden=true;gifError.hidden=true;gif.removeAttribute('src');
   if(url&&item.banner){
    try{const parsed=new URL(url);if(parsed.protocol!=='https:')throw Error('HTTPS obrigatório');gif.onerror=()=>{gif.hidden=true;gifError.hidden=false};gif.onload=()=>{gif.hidden=false};gif.src=parsed.href}
    catch{gifError.hidden=false}
   }
   const status=editor.querySelector('.welcome-status');
   if(status){status.textContent=item.enabled?'Sistema ativo':'Sistema desativado';status.classList.toggle('is-on',!!item.enabled);status.classList.toggle('is-off',!item.enabled)}
  }
  titleInput.oninput=()=>{item.title=titleInput.value;update()};
  colorInput.oninput=()=>{item.color=colorInput.value;update()};
  ta.oninput=()=>{item.message=ta.value;update()};
  livePreview=refreshPreview;
  refreshPreview();
  }else if(kind==='invites'){
  const inviteCfg=config.welcome.invites;
  const inviteSection=section('🔎 Rastreamento de convites','Registra quem convidou cada novo membro. O Discord precisa permitir que o Nero consulte os convites do servidor.');
  field(inviteSection,'Ativar registro de convites',!!inviteCfg.enabled,v=>inviteCfg.enabled=v,{type:'checkbox'});
  drop(inviteSection,'Canal de logs de convites',channelOptions,inviteCfg.logChannelId,v=>inviteCfg.logChannelId=v||null);
  const inviteMessage=el('label',undefined,'bot-field welcome-message-field');inviteMessage.append(el('span','Mensagem de registro'));
  const inviteText=el('textarea');inviteText.rows=3;inviteText.maxLength=1000;inviteText.value=inviteCfg.message||'';inviteText.oninput=()=>{inviteCfg.message=inviteText.value;update()};inviteMessage.append(inviteText);inviteSection.append(inviteMessage);
  inviteSection.append(el('p','Variáveis: {membro}, {convidador}, {codigo}, {usos}. O Nero precisa da permissão Gerenciar Servidor para consultar convites. Convites desconhecidos serão identificados como não rastreados.','hint'));
  const inviteBanner=el('img',undefined,'welcome-static-banner');inviteBanner.src='/assets/nero-welcome-banner.svg';inviteBanner.alt='Banner verde de boas-vindas do Nero Bot';inviteSection.append(inviteBanner);
  }else if(kind==='boost'){
  const boostCfg=config.welcome.boost;
  const boostSection=section('💎 Agradecimento por Boost','Agradece automaticamente quando alguém impulsionar o servidor e registra alterações no canal de logs.');
  field(boostSection,'Ativar agradecimento por Boost',!!boostCfg.enabled,v=>boostCfg.enabled=v,{type:'checkbox'});
  drop(boostSection,'Canal da mensagem de agradecimento',channelOptions,boostCfg.channelId,v=>boostCfg.channelId=v||null);
  drop(boostSection,'Canal de logs de Boost',channelOptions,boostCfg.logChannelId,v=>boostCfg.logChannelId=v||null);
  const boostMessage=el('label',undefined,'bot-field welcome-message-field');boostMessage.append(el('span','Mensagem de agradecimento'));
  const boostText=el('textarea');boostText.rows=3;boostText.maxLength=1000;boostText.value=boostCfg.message||'';boostText.oninput=()=>{boostCfg.message=boostText.value;update()};boostMessage.append(boostText);boostSection.append(boostMessage);
  boostSection.append(el('p','Variáveis: {membro}, {servidor}, {boosts}. O banner roxo do Nero será aplicado automaticamente.','hint'));
  const boostBanner=el('img',undefined,'welcome-static-banner');boostBanner.src='/assets/nero-boost-banner.svg';boostBanner.alt='Banner roxo de agradecimento por Boost do Nero Bot';boostSection.append(boostBanner);
  }else{
  const groups=[
   ['Membros',[
    ['cargos','Atribuição de cargos','Quem recebeu ou perdeu um cargo'],
    ['apelidos','Apelidos','Nome anterior e novo'],
    ['moderacao','Moderação','Banimentos, expulsões e castigos']]],
   ['Estrutura',[
    ['funcoes','Gestão de cargos','Criação, edição e exclusão'],
    ['canais','Canais e categorias','Criação, edição e exclusão'],
    ['permissoes','Permissões','Acesso de membros e cargos']]],
   ['Atividade',[
    ['mensagens','Mensagens','Edições e exclusões, sem o conteúdo'],
    ['voz','Voz','Conexões, saídas e trocas de canal'],
    ['servidor','Servidor','Mudanças nas configurações gerais']]]
  ];
  const keys=groups.flatMap(([,items])=>items.map(([key])=>key));
  const audit=config.guildAudit??={channelId:null,events:keys.slice()};
  const logBox=section('Log Geral','Escolha um canal privado e os eventos que a equipe vai acompanhar.');
  const header=el('div',undefined,'audit-settings-header');
  const status=el('strong','','audit-status'),total=el('span','','audit-total');
  status.setAttribute('aria-live','polite');total.setAttribute('aria-live','polite');
  header.append(status,total);logBox.append(header);
  const destinations=editor.channels.filter(c=>c.type===0&&c.auditPrivate);
  const options=[['Desativado',''],...destinations.map(c=>['#'+c.name,c.id])];
  if(audit.channelId&&!options.some(o=>o[1]===audit.channelId))options.push(['Canal indisponível ou público',audit.channelId]);
  drop(logBox,'Canal de destino',options,audit.channelId,v=>{audit.channelId=v||null;refreshAudit()});
  const help=el('p','','hint');
  const cards=el('div',undefined,'audit-settings-grid');
  const counters=[],checks=[];
  const notice=el('p','','hint');notice.setAttribute('role','status');
  function refreshAudit(){
   const valid=destinations.some(c=>c.id===audit.channelId);
   const state=!audit.channelId?'Desativado':valid?'Canal selecionado':'Verifique o canal';
   status.textContent=state;
   tabs.lastElementChild.lastElementChild.textContent=state.toUpperCase();
   total.textContent=audit.events.length+' de '+keys.length+' categorias';
   help.textContent=!destinations.length?'Nenhum canal privado encontrado. Negue a permissão Ver canal a @everyone no Discord.':
    audit.channelId&&!valid?'O destino foi removido ou está público. Escolha outro canal.':
    'O NERO precisa ver o canal e enviar mensagens. Permita anexos para exibir os ícones 3D.';
   for(const [items,count] of counters)count.textContent=items.filter(([k])=>audit.events.includes(k)).length+' / '+items.length;
   for(const [key,cb] of checks)cb.checked=audit.events.includes(key);
  }
  for(const [title,items] of groups){
   const group=el('div',undefined,'audit-settings-group'),head=el('div',undefined,'audit-group-title'),count=el('small');
   counters.push([items,count]);head.append(el('strong',title),count);group.append(head);
   for(const [key,label,description] of items){
    const line=el('label',undefined,'bot-field bot-toggle audit-option'),cb=el('input');
    const icon=el('img');icon.alt='';icon.src='/assets/log-geral/'+key+'.png';
    const copy=el('span');copy.append(el('strong',label),el('small',description));
    cb.type='checkbox';cb.setAttribute('aria-label',label);checks.push([key,cb]);
    cb.onchange=()=>{
     if(!cb.checked&&audit.events.length===1){
      cb.checked=true;notice.textContent='Mantenha uma categoria ou escolha Desativado no canal de destino.';return;
     }
     notice.textContent='';
     audit.events=keys.filter(k=>k===key?cb.checked:audit.events.includes(k));
     refreshAudit();update();
    };
    line.append(icon,copy,cb);group.append(line);
   }
   cards.append(group);
  }
  refreshAudit();
  logBox.append(help,cards,notice,el('p','Para ações administrativas, conceda ao NERO a permissão Ver registro de auditoria. Entradas e saídas do servidor continuam em abas próprias.','hint'));
  }
  livePreview??=()=>{};
 } if(state.tab==='bot-alertas'){
   const c=section('Avisos e notificações','Defina como o bot envia as notificações do bate-ponto. As advertências manuais são gerenciadas na Hierarquia.');
   field(c,'Enviar mensagens privadas de ponto',config.notifications.pointDm,v=>config.notifications.pointDm=v,{type:'checkbox'});
   c.append(el('p','O Nero envia o comprovante de ponto em PNG no PV. Se não conseguir gerar a imagem, envia os dados em texto.','hint'));
  }
  const action=el('div',undefined,'bot-actions'),save=el('button','Salvar alterações','button'),reload=el('button','Recarregar','button ghost'),status=el('p',state.botError||(state.botDirty?'Alterações não salvas. Toque em Salvar para enviar ao bot.':''),'bot-status');
 save.type='button';save.onclick=async()=>{if(state.botSaving)return;state.botSaving=true;grid.inert=true;const forGuild=state.guild,revision=state.botEditor?.revision,draft=JSON.parse(JSON.stringify(state.botDraft));save.disabled=true;status.textContent='Salvando no servidor selecionado…';try{
   if(!forGuild||state.botEditorGuild!==forGuild)throw Error('Servidor alterado. Recarregue as configurações antes de salvar.');
   const result=await api(botUrl(forGuild),{method:'POST',body:JSON.stringify({revision,section:state.tab==='bot-reunioes-painel'?'bot-reunioes-config':state.tab,config:draft,...(state.tab==='bot-boasvindas'?{
    saveAudit:JSON.stringify(draft.guildAudit)!==JSON.stringify(state.botEditor.config.guildAudit),
    saveWelcome:JSON.stringify(draft.welcome)!==JSON.stringify(state.botEditor.config.welcome)
   }:{}),...(state.tab==='bot-registro-config'?{changedFields:[...(state.botRegistrationDirtyFields||[])]}:{})})});if(forGuild!==state.guild)return;
   state.botEditor.revision=result.revision;state.botEditor.config=JSON.parse(JSON.stringify(draft));state.botDraft=JSON.parse(JSON.stringify(draft));state.botDirty=false;state.botRegistrationDirtyFields=new Set();state.botError='';
   render();const saved=$('rows').querySelector('.bot-status');if(saved)saved.textContent=result.message||'Salvo. Aguardando sincronização do bot.';
  }catch(e){if(forGuild===state.guild){status.textContent=e.message;state.botError=e.message}}finally{state.botSaving=false;grid.inert=false;save.disabled=false}}
  reload.type='button';reload.onclick=async()=>{if(state.botDirty&&!(await uiModal({title:'Descartar alterações?',message:'As alterações ainda não salvas serão perdidas. As configurações já salvas no bot não serão apagadas.',confirmLabel:'Descartar alterações'})))return;state.botEditor=null;state.botDraft=null;state.botDirty=false;state.botError='';fetchBotEditor()};
 status.setAttribute('role','status');action.append(status,reload,save);grid.append(action);
 if(state.botDirty)action.classList.add('pending');
 const sections=[...grid.querySelectorAll('.bot-section')];
 if(sections.length>1){
  const jump=el('select');jump.setAttribute('aria-label','Ir para seção');
  jump.append(option('Ir para seção…',''));
  sections.forEach((section,i)=>jump.append(option(section.querySelector('h3').textContent,String(i))));
  jump.onchange=()=>{sections[jump.value]?.scrollIntoView({block:'start'});jump.value=''};
  intro.append(jump);
 }
 if(!state.canEdit){
  save.disabled=true;status.textContent='Modo consulta: nenhuma alteração será salva.';
  for(const control of grid.querySelectorAll('input, select, textarea, button'))if(control!==reload)control.disabled=true;
 }

}
function render(){if(!state.data)return;const data=state.data;if(data.viewScope==='shift'&&!visibleShifts().includes(state.shift))state.shift=visibleShifts()[0]||'Noite';const all=cards(),period=all.filter(inPeriod),map=members();$('period').value=state.period;$('month').value=state.month||today().slice(0,7);renderNav();renderWorkspaceShortcuts();
const summaries=[['Normais validadas',fmt(totaled(period,'Normal'))],['Extras validadas',fmt(totaled(period,'Extra'))],['Total validado',fmt(totaled(period))],['Em andamento',String(period.filter(active).length)+(period.filter(active).length===1?' registro':' registros')]];$('stats').replaceChildren();for(const [label,val] of summaries){const box=el('div',undefined,'stat');box.append(el('span',label),el('strong',val));$('stats').append(box)}
const isHub=!!moduleDefs[state.tab]||state.tab==='inicio'||state.tab==='comunicados', hasPeriod=['ranking','mensal','relatorios','membros','ativos','cancelados'].includes(state.tab), hasStats=['ranking','relatorios'].includes(state.tab);
 $('periodToolbar').hidden=!hasPeriod;$('stats').hidden=!hasStats;
 $('moduleContent').classList.toggle('hub-content',isHub);const footerNote=$('footerNote');if(footerNote)footerNote.hidden=isHub;
 const filters=$('filters'),rows=$('rows');filters.replaceChildren();rows.replaceChildren();rows.classList.remove('exams-root');filters.hidden=isHub;

if(data.missingSchema?.length)filters.append(el('p','Banco Supabase ainda não atualizado: execute ATUALIZAR-SUPABASE.sql para ativar presença, justificativas, advertências e folgas. As horas antigas continuam disponíveis.','error'));
if(state.tab==='inicio')overview();
else if(moduleDefs[state.tab])moduleHub(state.tab);
else if(state.tab==='servidores')serversPage();
else if(state.tab==='metas'){if(window.NeroMetasAdmin)window.NeroMetasAdmin.render(rows,state.guild,api,state.canEdit,uiNotice);else note(rows,'O painel de Metas não foi carregado. Atualize a página.','error');}
else if(state.tab==='provas')note(rows,'As provas são criadas, editadas e administradas diretamente pelo painel do Nero Bot no Discord. O site fica somente como área de consulta e não altera questões, gabaritos ou configurações.','hint');
else if(state.tab==='recruitment-review'){if(state.canEdit){renderRecruitmentRelease(rows,String(state.guild||''));renderNeroReview(rows,String(state.guild||''));}else note(rows,'Acesso restrito à administração.','error');}
else if(state.tab==='comunicados')announcementPage();
else if(state.tab==='atualizacoes')neroUpdatesPage();
else if(state.tab==='laboratorio')ownerLab();
else if(state.tab==='site-preferencias'){if(window.centralSitePrefs)window.centralSitePrefs.render(rows,load);else note(rows,'Não foi possível carregar as preferências do site. Atualize a página.','error')}
else if(['bot-reunioes','bot-atendimento','bot-logs'].includes(state.tab))moduleReportPage();
else if(state.tab.startsWith('bot-'))botConfigPage();
else if(state.tab==='ranking'){
 filters.append(el('p','Top 10 do período, considerando somente horas validadas. Horas extras não entram na meta diária.','hint'));
 const totals=new Map();for(const c of period.filter(valid)){const x=totals.get(c.user_id)||{normal:0,extra:0};x[c.kind==='Extra'?'extra':'normal']+=Number(c.duration_minutes)||0;totals.set(c.user_id,x)}
 const ranking=[...totals].sort((a,b)=>(b[1].normal+b[1].extra)-(a[1].normal+a[1].extra)).slice(0,10);for(let i=0;i<ranking.length;i++){const [id,v]=ranking[i];rows.append(person(map.get(id)||{user_id:id},`${fmt(v.normal)} normais · ${fmt(v.extra)} extras`,`${i+1}º · ${fmt(v.normal+v.extra)}`))}if(!ranking.length)note(rows,'Ainda não há horas validadas nesse período.');
}else if(state.tab==='presenca')presence();
else if(state.tab==='mensal')monthly();
else if(state.tab==='justificativas')justificationHistory();
else if(state.tab==='advertencias')warnings();
else if(state.tab==='folgas')timeOff();
else if(state.tab==='turno'){
 filters.append(select('Turno',visibleShifts().map(s=>[s,s]),state.shift,v=>{state.shift=v;render()}));const roleIds=data.settings?.shift_roles?.[state.shift]||[];
 const official=(data.members||[]).filter(m=>(m.role_ids||[]).some(r=>roleIds.includes(r)));const todayCards=all.filter(c=>ymd(c.started_at)===today()&&c.shift===state.shift);
 const hours=data.settings?.shift_hours?.[state.shift]||[];filters.append(el('p',`Horário: ${hours.length===2?hours.join(' até '):'não configurado'} · Meta: ${requiredHours()}h normais validadas por dia.`, 'hint'));
 rows.append(el('h3','Membros do turno','section-title'));for(const m of official){const n=totaled(todayCards.filter(c=>c.user_id===m.user_id),'Normal');rows.append(person(m,`${fmt(n)} normais validadas hoje`,n>=requiredMinutes()?'Meta cumprida':n>0?'Incompleta':'Sem horas',n>=requiredMinutes()?'good':''))}if(!official.length)note(rows,'Nenhum membro possui o cargo desse turno.');
 rows.append(el('h3','Horas extras neste turno','section-title'));const extras=todayCards.filter(c=>c.kind==='Extra'&&c.status!=='Cancelado');for(const c of extras)rows.append(person(map.get(c.user_id)||{user_id:c.user_id},`Turno de origem: ${c.origin_shift||'não informado'} · ${c.status}`,fmt(c.duration_minutes)+' extras',c.status==='Validado'?'good':''));if(!extras.length)note(rows,'Nenhuma hora extra registrada hoje.');
}else if(state.tab==='ativos'||state.tab==='cancelados'){
 const status=state.tab==='ativos'?'Ativo':'Cancelado';const subset=period.filter(c=>c.status===status);for(const c of subset)rows.append(person(map.get(c.user_id)||{user_id:c.user_id},`${c.shift} · ${c.kind}${c.cancellation_reason?' · Motivo: '+c.cancellation_reason:''} · ${ymd(c.started_at)}`,status==='Ativo'?fmt(c.duration_minutes):'Cancelado',status==='Ativo'?'good':'bad'));if(!subset.length)note(rows,status==='Ativo'?'Nenhum cartão em andamento nesse período.':'Nenhum cancelamento nesse período.');
}else if(state.tab==='relatorios'){
 const search=el('input');search.placeholder='Pesquisar membro ou cartão';search.value=state.search;search.oninput=()=>{state.search=search.value;const caret=search.selectionStart;render();const next=$('filters').querySelector('input');if(next){next.focus();next.setSelectionRange(caret,caret)}};const lab=el('label','Pesquisa');lab.append(search);filters.append(lab);
 filters.append(select('Situação',[['Todas','todos'],['Validado','Validado'],['Ativo','Ativo'],['Cancelado','Cancelado']],state.status,v=>{state.status=v;render()}));filters.append(select('Tipo',[['Todos','todos'],['Normal','Normal'],['Extra','Extra']],state.kind,v=>{state.kind=v;render()}));filters.append(select('Turno',[['Todos','todos'],...shifts.map(x=>[x,x])],state.reportShift,v=>{state.reportShift=v;render()}));
 const find=state.search.toLocaleLowerCase('pt-BR').trim();const filtered=period.filter(c=>(state.status==='todos'||c.status===state.status)&&(state.kind==='todos'||c.kind===state.kind)&&(state.reportShift==='todos'||c.shift===state.reportShift)&&(!find||`${c.card_id} ${map.get(c.user_id)?.display_name||''}`.toLocaleLowerCase('pt-BR').includes(find)));filters.append(el('p',`${filtered.length} registros encontrados · Exibindo até 300.`, 'hint'));
 for(const c of filtered.slice(0,300))rows.append(person(map.get(c.user_id)||{user_id:c.user_id},`${c.card_id} · ${ymd(c.started_at)} · ${c.shift} · ${c.kind}${c.cancellation_reason?' · '+c.cancellation_reason:''}`,`${c.status} · ${fmt(c.duration_minutes)}`,c.status==='Cancelado'?'bad':c.status==='Validado'?'good':''));if(!filtered.length)note(rows,'Nenhum relatório encontrado.');
}else if(state.tab==='membros'){
 const search=el('input');search.placeholder='Nome ou ID';search.value=state.search;search.oninput=()=>{state.search=search.value;const caret=search.selectionStart;render();const next=$('filters').querySelector('input');if(next){next.focus();next.setSelectionRange(caret,caret)}};const lab=el('label','Buscar membro');lab.append(search);filters.append(lab);
 const assigned=new Set(shifts.flatMap(shift=>official(shift).map(m=>m.user_id)));const filtered=(data.members||[]).filter(m=>assigned.has(m.user_id)&&(m.display_name+' '+m.user_id).toLowerCase().includes(state.search.toLowerCase())).sort((a,b)=>a.display_name.localeCompare(b.display_name,'pt-BR'));filters.append(el('p',`${filtered.length} membros cadastrados`, 'hint'));
 for(const m of filtered.slice(0,300)){const own=period.filter(c=>c.user_id===m.user_id);rows.append(person(m,`${fmt(totaled(own,'Normal'))} normais · ${fmt(totaled(own,'Extra'))} extras`,fmt(totaled(own))))}if(!filtered.length)note(rows,'Nenhum membro encontrado.');
}else if(state.tab==='permissoes')renderPermissions(filters,rows,data);
}
async function renderPermissions(filters,rows,data){filters.append(el('p','O dono do servidor e os Administradores do Discord podem liberar cargos para visualizar os relatórios. Turnos e horários podem ser configurados na área Configurar bot.','hint'));
 if(!state.canEdit){note(rows,'Você não tem permissão para editar.');return}
 const box=el('div',undefined,'permissions');rows.append(box);if(!state.roles){note(box,'Carregando cargos do servidor...');try{state.roles=(await api('roles?guildId='+encodeURIComponent(state.guild))).roles;render()}catch(e){box.replaceChildren(el('p',e.message,'error'))}return}
 const field=el('fieldset'),legend=el('legend','Cargos com permissão de leitura');field.append(legend);const selected=new Set(data.settings?.roles?.allowed||[]);for(const role of state.roles){const label=el('label',undefined,'role-option'),check=el('input');check.type='checkbox';check.checked=selected.has(role.id);check.value=role.id;label.append(check,el('strong',role.name));field.append(label)}
 const save=el('button','Salvar permissões','button');save.type='button';save.onclick=async()=>{save.disabled=true;try{const allowedRoles=[...field.querySelectorAll('input:checked')].map(e=>e.value);await api('settings?guildId='+encodeURIComponent(state.guild),{method:'POST',body:JSON.stringify({allowedRoles})});await load();$('syncStatus').textContent='Permissões salvas';$('syncStatus').className='status ok'}catch(e){$('syncStatus').textContent=e.message;$('syncStatus').className='status err'}finally{save.disabled=false}};
 box.append(field,save)
}
let managerLoadSequence=0;
async function load(){if(!state.guild)return;const request=++managerLoadSequence,guild=state.guild;const status=$('syncStatus');status.textContent='Sincronizando dados...';status.className='status';try{const result=await api('data?guildId='+encodeURIComponent(guild));if(request!==managerLoadSequence||state.guild!==guild)return;state.data=result;state.canEdit=!!state.data.canEdit;if(state.data.viewScope==='shift'){state.botEditor=null;state.botDraft=null;state.botDirty=false;if(!allowedFeature(state.tab))state.tab='inicio'}render();status.textContent=state.data?.missingSchema?.length?'Banco desatualizado · veja o aviso no painel':'Sincronizado · '+new Date().toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'});status.className=state.data?.missingSchema?.length?'status err':'status ok'}catch(e){if(request!==managerLoadSequence||state.guild!==guild)return;$('rows').replaceChildren(el('p',e.message,'error'));status.textContent='Falha ao carregar';status.className='status err'}}
async function start(){
 const inviteHelp=$('inviteHelp');
 if(inviteHelp)inviteHelp.onclick=()=>uiNotice('Clique em “Adicionar bot ao meu servidor”, escolha no Discord um servidor que você administra e autorize as permissões solicitadas. Mantenha o Nero Bot online na Discloud para usar a Central.','Como adicionar o bot');
 const oauthError=new URLSearchParams(window.location.search).get('oauth_error');
 const oauthMessages={
  invalid_client:'O Discord recusou as credenciais da aplicação. O administrador precisa conferir DISCORD_CLIENT_ID e DISCORD_CLIENT_SECRET nas variáveis do site na Discloud e no Discord Developer Portal.',
  invalid_grant:'O Discord recusou o código de autorização. Ele pode ter expirado, ter sido usado ou o endereço de retorno pode estar diferente. Tente novamente pelo endereço oficial do Nero.',
  invalid_request:'O Discord recusou a solicitação de autenticação. Confira a configuração OAuth2 do aplicativo.',
  unauthorized_client:'O Discord não autorizou o aplicativo. Confira a configuração OAuth2 no Discord Developer Portal.',
  unsupported_grant_type:'O Discord não aceitou a configuração do tipo de login. É preciso revisar o OAuth2 da aplicação.',
  invalid_scope:'O Discord recusou as permissões solicitadas. Confira as permissões OAuth2 do aplicativo.',
  temporarily_unavailable:'O Discord está temporariamente indisponível. Aguarde um pouco e tente novamente.',
  server_error:'O Discord apresentou uma falha temporária. Tente novamente em alguns minutos.',
  rate_limited:'O Discord limitou temporariamente as tentativas de login. Aguarde e tente novamente.',
  missing_token:'O Discord respondeu sem um token de acesso. Tente novamente; se persistir, revise o OAuth2 do Nero.'
 };
 const oauthMessage=oauthError?(oauthMessages[oauthError]||'O Discord não concluiu a autenticação. Tente novamente ou peça à administração para conferir as credenciais OAuth2.'):null;
 const discordLoginLink=()=>{const a=el('a','Entrar com Discord','button login-main-btn');a.href='/api/login';a.append(svgIcon('ico-arrow'));return a};
 try{const me=await api('me');if(!me.user){$('auth').replaceChildren(el('p',oauthMessage||'Faça login pelo Discord para verificar seus servidores autorizados.',oauthMessage?'error':''),discordLoginLink());$('syncStatus').textContent=oauthMessage?'Falha na autorização do Discord':'Login necessário';return}
 $('auth').replaceChildren(el('p',`Conectado como ${me.user.name}`,'muted'));$('logout').hidden=false;$('sidebarLogout').hidden=false;$('sidebarLogout').onclick=()=>$('logout').click();$('logout').onclick=async()=>{try{await api('logout',{method:'POST'});location.reload()}catch(e){$('syncStatus').textContent=e.message}};
 $('userBadge').hidden=false;$('userBadge').textContent='◉ '+me.user.name;window.NeroManager?.profile(me);
 const result=await api('guilds');
 state.guilds=result.guilds||[];state.managedGuilds=result.managedGuilds||[];state.reauthRequired=!!result.reauthRequired;
 $('auth').hidden=true;document.body.classList.add('logged-in');
 const guild=$('guild');guild.replaceChildren();
 for(const g of state.guilds)guild.append(option(g.name||g.guild_id,g.guild_id));
 guild.onchange=()=>chooseServer(guild.value);
 const savedPrefs=window.centralSitePrefs?.read?.();if(savedPrefs)state.period=savedPrefs.defaultPeriod;
 $('period').onchange=e=>{state.period=e.target.value;render()};
 $('month').value=today().slice(0,7);state.month=$('month').value;
 $('month').onchange=e=>{state.month=e.target.value;state.period='month';render()};
 $('reload').onclick=load;
 document.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>openTab(b.dataset.tab));
 $('openSidebar').onclick=()=>setSidebarOpen(true);$('mobileMore').onclick=()=>setSidebarOpen(true);
 $('closeSidebar').onclick=()=>setSidebarOpen(false);$('sidebarOverlay').onclick=()=>setSidebarOpen(false);
 document.addEventListener('keydown',e=>{if(e.key==='Escape')setSidebarOpen(false)});
 showServerPicker();
 setInterval(()=>{if(!document.hidden&&state.guild&&!state.botDirty&&!state.botSaving&&(!state.tab.startsWith('bot-')||['bot-reunioes','bot-atendimento','bot-logs'].includes(state.tab))&& !['metas','recrutamento','recruitment-review','comunicados','permissoes','atualizacoes','configuracoes'].includes(state.tab)&&window.centralSitePrefs?.read?.().autoRefresh!==false)load().catch(()=>{})},30000);
 setInterval(()=>{if(!document.hidden&&!$('serverPicker').hidden)refreshServers({silent:true})},60000);
 }catch(e){$('auth').replaceChildren(el('p',e.message,'error'),discordLoginLink());$('syncStatus').textContent='Falha na configuração';$('syncStatus').className='status err'}}
start();
