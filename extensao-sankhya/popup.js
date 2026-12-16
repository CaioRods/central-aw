// Popup: mostra se o programa está aberto e liga/desliga a extensão no site do Sankhya
const $=s=>document.querySelector(s);
let aba=null, origem=null;

async function iniciar(){
  [aba]=await chrome.tabs.query({active:true,currentWindow:true});
  try{const u=new URL(aba.url);if(/^https?:$/.test(u.protocol))origem=u.origin}catch(e){}
  $('#site').textContent=origem||'Abra a tela do Sankhya para ligar aqui';

  const r=await chrome.runtime.sendMessage({tipo:'notas'});
  const est=$('#estado');
  if(r&&r.ok){est.querySelector('span').textContent='Programa conectado · '+r.pacote.notas.length+' nota(s) em aberto'}
  else{est.classList.add('off');est.querySelector('span').textContent='Programa da Central AW fechado'}

  if(!origem) return;
  const {sites}=await chrome.runtime.sendMessage({tipo:'sites'});
  const ligado=sites.indexOf(origem)>=0;
  $('#acoes').innerHTML=ligado
    ?'<button class="principal" id="painel">Mostrar ou recolher o painel</button><button id="desligar">Desligar neste site</button>'
    :'<button class="principal" id="ligar">Ligar neste site</button>';
  if(ligado){
    // garante o painel nesta aba (por exemplo, depois de a extensão ser recarregada)
    chrome.runtime.sendMessage({tipo:'garantir-painel',tabId:aba.id}).then(r=>{
      if(!(r&&r.ok)) $('#site').textContent=origem+' — não consegui abrir o painel nesta página. Recarregue a página do Sankhya (F5).';
    });
    $('#painel').onclick=()=>chrome.runtime.sendMessage({tipo:'alternar-painel',tabId:aba.id}).then(()=>window.close());
    $('#desligar').onclick=()=>chrome.runtime.sendMessage({tipo:'desativar',origem,tabId:aba.id}).then(()=>window.close());
  }else{
    // a permissão do site precisa ser pedida direto no clique
    $('#ligar').onclick=()=>chrome.permissions.request({origins:[origem+'/*']}).then(ok=>{
      if(ok) chrome.runtime.sendMessage({tipo:'ativar',origem,tabId:aba.id}).then(()=>window.close());
    });
  }
}
iniciar();
