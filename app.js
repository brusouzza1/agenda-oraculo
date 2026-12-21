'use strict';
const URL_SUPABASE='https://pqzjvgqcskldtegqswxz.supabase.co';
const CHAVE_PUBLICA='sb_publishable_blMEsGK0VsPcsIX_7Fl8AA_Q9FVBsPc';
const OWNER_ID='1372ba2d-aee9-43da-abcd-adb9a34e068d';
const $=id=>document.getElementById(id);
const money=n=>Number(n||0).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
const safe=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const showDate=s=>s?new Date(s).toLocaleString('pt-BR'):'Sem data';
const localDate=s=>{if(!s)return '';const d=new Date(s);return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')+'T'+String(d.getHours()).padStart(2,'0')+':'+String(d.getMinutes()).padStart(2,'0')};
let db,records=[],tab='consultas',editing=null;
function notice(msg){$('notice').textContent=msg||''}
function render(){
 $('total').textContent=records.length;
 $('received').textContent=money(records.filter(x=>x.payment==='Pago').reduce((s,x)=>s+Number(x.price),0));
 $('pending').textContent=money(records.filter(x=>x.payment!=='Pago'&&x.status!=='Cancelada').reduce((s,x)=>s+Number(x.price),0));
 document.querySelectorAll('[data-tab]').forEach(b=>b.classList.toggle('active',b.dataset.tab===tab));
 if(tab==='clientes'){const m=new Map();records.forEach(x=>m.set(x.name,(m.get(x.name)||0)+1));$('content').innerHTML=[...m].map(([name,count])=>'<article class="item"><div><h3>'+safe(name)+'</h3><p>'+count+' consulta(s)</p></div></article>').join('')||'Nenhum cliente cadastrado';return}
 const rows=records.filter(x=>tab==='historico'?['Concluída','Cancelada'].includes(x.status):!['Concluída','Cancelada'].includes(x.status)).sort((a,b)=>String(a.date).localeCompare(String(b.date)));
 $('content').innerHTML=rows.map(x=>'<article class="item"><div><h3>'+safe(x.name)+'</h3><p>'+safe(showDate(x.date))+' · '+money(x.price)+'</p><p>'+safe(x.status)+' · '+safe(x.payment)+'</p><p>'+safe(x.phone)+'</p><p>'+safe(x.questions)+'</p><p>'+safe(x.notes)+'</p></div><div><button data-edit="'+safe(x.id)+'">Editar</button> <button data-delete="'+safe(x.id)+'">Excluir</button></div></article>').join('')||'Nenhuma consulta nesta seção';
}
async function load(){
 const [clients,consultas,payments]=await Promise.all([db.from('clientes').select('*'),db.from('consultas').select('*'),db.from('pagamentos').select('*')]);
 for(const r of [clients,consultas,payments])if(r.error)throw r.error;
 const cm=new Map(clients.data.map(c=>[c.id,c]));const pm=new Map(payments.data.map(p=>[p.consulta_id,p]));
 records=consultas.data.map(c=>{const client=cm.get(c.cliente_id)||{},pay=pm.get(c.id)||{};return{id:c.id,clientId:c.cliente_id,paymentId:pay.id||null,name:client.nome||'',phone:client.telefone||'',date:localDate(c.agendada_para),price:String(pay.valor??5),questions:c.perguntas||'',notes:c.anotacoes||'',status:({pendente:'Pendente',confirmada:'Confirmada',concluida:'Concluída',cancelada:'Cancelada'})[c.status]||'Pendente',payment:pay.status==='pago'?'Pago':'Pendente'}});render();
}
function open(item){editing=item?.id||null;const f=$('form');f.reset();if(item)for(const k of ['name','phone','date','price','questions','status','payment','notes'])f.elements[k].value=item[k]||'';$('modal').showModal()}
async function saveForm(e){
 e.preventDefault();const btn=$('saveBtn');btn.disabled=true;notice('');
 try{
 const v=Object.fromEntries(new FormData(e.target).entries());const old=records.find(x=>x.id===editing);
 let clientId=old?.clientId;
 if(clientId){const r=await db.from('clientes').update({nome:v.name,telefone:v.phone}).eq('id',clientId);if(r.error)throw r.error}
 else{const r=await db.from('clientes').insert({nome:v.name,telefone:v.phone}).select('id').single();if(r.error)throw r.error;clientId=r.data.id}
 const consulta={cliente_id:clientId,agendada_para:new Date(v.date).toISOString(),tipo:Number(v.price)===5?'1 pergunta':Number(v.price)===10?'2 perguntas':'3 perguntas',perguntas:v.questions,anotacoes:v.notes,status:({Pendente:'pendente',Confirmada:'confirmada','Concluída':'concluida',Cancelada:'cancelada'})[v.status]};
 let consultaId=editing;
 if(editing){const r=await db.from('consultas').update(consulta).eq('id',editing);if(r.error)throw r.error}
 else{const r=await db.from('consultas').insert(consulta).select('id').single();if(r.error)throw r.error;consultaId=r.data.id}
 const pagamento={consulta_id:consultaId,valor:Number(v.price),status:v.payment==='Pago'?'pago':'pendente',pago_em:v.payment==='Pago'?new Date().toISOString():null};
 const r=old?.paymentId?await db.from('pagamentos').update(pagamento).eq('id',old.paymentId):await db.from('pagamentos').insert(pagamento);if(r.error)throw r.error;
 $('modal').close();await load();notice('Consulta salva com sucesso.');
 }catch(err){notice('Erro ao salvar: '+err.message)}finally{btn.disabled=false}
}
async function remove(id){
 if(!confirm('Excluir esta consulta e seu pagamento?'))return;
 try{let r=await db.from('pagamentos').delete().eq('consulta_id',id);if(r.error)throw r.error;r=await db.from('consultas').delete().eq('id',id);if(r.error)throw r.error;await load();notice('Consulta excluída.')}catch(err){notice('Erro ao excluir: '+err.message)}
}
async function signedIn(){
 const {data:{user},error}=await db.auth.getUser();if(error||!user||user.id!==OWNER_ID){await db.auth.signOut();$('loginScreen').hidden=false;$('dashboard').hidden=true;$('loginMessage').textContent=user?'Este usuário não tem permissão para acessar a agenda.':'';return}
 $('loginScreen').hidden=true;$('dashboard').hidden=false;try{await load()}catch(err){notice('Não foi possível carregar a agenda: '+err.message)}
}
async function start(){
 if(!window.supabase?.createClient){$('loginMessage').textContent='Não foi possível carregar a biblioteca de conexão. Verifique a internet.';return}
 db=window.supabase.createClient(URL_SUPABASE,CHAVE_PUBLICA);
 $('loginForm').onsubmit=async e=>{e.preventDefault();const b=$('loginBtn');b.disabled=true;$('loginMessage').textContent='Entrando...';try{const {data,error}=await db.auth.signInWithPassword({email:$('email').value.trim(),password:$('password').value});if(error)throw error;if(data.user?.id!==OWNER_ID){await db.auth.signOut();throw Error('Este usuário não está autorizado.')}$('password').value='';$('loginMessage').textContent='';await signedIn()}catch(err){$('loginMessage').textContent='Não foi possível entrar: '+err.message}finally{b.disabled=false}};
 $('logout').onclick=async()=>{await db.auth.signOut();records=[];$('dashboard').hidden=true;$('loginScreen').hidden=false};
 $('new').onclick=()=>open();$('close').onclick=()=>$('modal').close();
 document.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>{tab=b.dataset.tab;render()});
 $('form').onsubmit=saveForm;
 $('content').onclick=e=>{const b=e.target.closest('button');if(!b)return;if(b.dataset.edit)open(records.find(x=>x.id===b.dataset.edit));if(b.dataset.delete)remove(b.dataset.delete)};
 $('backup').onclick=()=>{const blob=new Blob([JSON.stringify(records,null,2)],{type:'application/json'});const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='backup-agenda-oraculo.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)};
 await signedIn();
}
start();