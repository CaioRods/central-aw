/* Central AW no Sankhya — segundo plano.
   Busca as notas no programa da Central AW (127.0.0.1) e leva o valor clicado no painel
   até o campo do Sankhya que estava selecionado (que pode estar dentro de um iframe). */
const PONTE='http://127.0.0.1:47821';
const ID_SCRIPT='central-aw-sankhya';

async function buscarNotas(){
  const controle=new AbortController(), prazo=setTimeout(()=>controle.abort(),2500);
  try{
    const r=await fetch(PONTE+'/notas',{signal:controle.signal,cache:'no-store'});
    return {ok:true,pacote:await r.json()};
  }catch(e){return {ok:false}}
  finally{clearTimeout(prazo)}
}

// sites onde a extensão está ligada (o endereço do Sankhya da empresa)
async function sitesAtivos(){return (await chrome.storage.local.get('sites')).sites||[]}
async function registrarScripts(sites){
  const existentes=await chrome.scripting.getRegisteredContentScripts({ids:[ID_SCRIPT]});
  if(existentes.length) await chrome.scripting.unregisterContentScripts({ids:[ID_SCRIPT]});
  if(!sites.length) return;
  await chrome.scripting.registerContentScripts([{id:ID_SCRIPT,matches:sites.map(s=>s+'/*'),js:['conteudo.js'],allFrames:true,runAt:'document_idle'}]);
}
// registra de novo os sites ligados (o navegador apaga o registro quando a extensão é recarregada ou atualizada)
async function sincronizarScripts(){
  const sites=[];
  for(const s of await sitesAtivos()) if(await chrome.permissions.contains({origins:[s+'/*']})) sites.push(s);
  try{await registrarScripts(sites)}catch(e){console.warn('Central AW: não registrou os sites',e)}
}
chrome.runtime.onInstalled.addListener(sincronizarScripts);
chrome.runtime.onStartup.addListener(sincronizarScripts);

// põe o painel na aba agora (sem precisar recarregar a página do Sankhya)
async function injetar(tabId){
  await chrome.scripting.executeScript({target:{tabId,allFrames:true},files:['conteudo.js']}).catch(e=>console.warn('Central AW: não injetou',e));
}
async function garantirPainel(tabId){
  const r=await chrome.tabs.sendMessage(tabId,{tipo:'ping'}).catch(()=>null);
  if(r&&r.painel) return {ok:true,jaEstava:true};
  await injetar(tabId);
  const r2=await chrome.tabs.sendMessage(tabId,{tipo:'ping'}).catch(()=>null);
  return {ok:!!(r2&&r2.painel)};
}
async function ativar(origem,tabId){
  const sites=await sitesAtivos(); if(sites.indexOf(origem)<0) sites.push(origem);
  await chrome.storage.local.set({sites});
  if(tabId) await injetar(tabId);
  await sincronizarScripts();
}
async function desativar(origem,tabId){
  const sites=(await sitesAtivos()).filter(s=>s!==origem);
  await chrome.storage.local.set({sites}); await registrarScripts(sites);
  await chrome.permissions.remove({origins:[origem+'/*']}).catch(()=>{});
  if(tabId) chrome.tabs.sendMessage(tabId,{tipo:'remover-painel'}).catch(()=>{});
}

chrome.runtime.onMessage.addListener((msg,remetente,responder)=>{
  const tabId=remetente.tab&&remetente.tab.id;
  (async()=>{
    switch(msg.tipo){
      case 'notas': return buscarNotas();
      case 'enviar-pedido': // itens lidos no Sankhya vão para o programa da Central AW
        try{const r=await fetch(PONTE+'/pedido',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(msg.pedido)});return {ok:r.ok}}
        catch(e){return {ok:false}}
      case 'foco': // guarda em qual quadro (frame) está o último campo selecionado
        await chrome.storage.session.set({['foco'+tabId]:remetente.frameId}); return {ok:true};
      case 'preencher': {
        const k='foco'+tabId, frameId=(await chrome.storage.session.get(k))[k];
        if(frameId===undefined) return {ok:false};
        try{return await chrome.tabs.sendMessage(tabId,{tipo:'preencher',valor:msg.valor},{frameId})}catch(e){return {ok:false}}
      }
      case 'iniciar-fila': { // começa a colagem em sequência no quadro do último campo selecionado
        const k='foco'+tabId, frameId=(await chrome.storage.session.get(k))[k];
        if(frameId===undefined) return {ok:false};
        try{return await chrome.tabs.sendMessage(tabId,{tipo:'iniciar-fila',valores:msg.valores},{frameId})}catch(e){return {ok:false}}
      }
      case 'ativar': await ativar(msg.origem,msg.tabId); return {ok:true};
      case 'desativar': await desativar(msg.origem,msg.tabId); return {ok:true};
      case 'sites': return {sites:await sitesAtivos()};
      case 'garantir-painel': await sincronizarScripts(); return garantirPainel(msg.tabId);
      case 'alternar-painel': await garantirPainel(msg.tabId); return chrome.tabs.sendMessage(msg.tabId,{tipo:'alternar-painel'}).catch(()=>({ok:false}));
    }
  })().then(responder);
  return true;
});
