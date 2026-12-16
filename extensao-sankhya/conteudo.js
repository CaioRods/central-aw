/* Central AW no Sankhya — roda em cada quadro (frame) das telas do Sankhya.
   Em todos os quadros: lembra o último campo selecionado e preenche quando o painel pede.
   Só na página de cima: desenha o painel flutuante com a nota da Central AW. */
(()=>{
if(window.__centralAW) return;
window.__centralAW=true;

/* ---------- campo selecionado e preenchimento (todos os quadros) ---------- */
let ultimoCampo=null;
function ehEditavel(el){
  if(!el||el.disabled||el.readOnly) return false;
  if(el.tagName==='TEXTAREA') return true;
  if(el.tagName==='INPUT') return /^(text|search|number|tel|email|url|)$/i.test(el.type||'');
  return el.isContentEditable;
}
document.addEventListener('focusin',e=>{
  const el=e.composedPath?e.composedPath()[0]:e.target;
  if(!ehEditavel(el)) return;
  ultimoCampo=el;
  chrome.runtime.sendMessage({tipo:'foco'}).catch(()=>{});
},true);

function preencher(valor){
  const el=ultimoCampo;
  if(!el||!el.isConnected) return false;
  el.focus();
  if(el.isContentEditable){
    el.textContent=valor;
  }else{
    // usa o "setter" nativo para que telas feitas em frameworks percebam a mudança
    const proto=el.tagName==='TEXTAREA'?HTMLTextAreaElement.prototype:HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(proto,'value').set.call(el,valor);
  }
  el.dispatchEvent(new Event('input',{bubbles:true}));
  el.dispatchEvent(new Event('change',{bubbles:true}));
  el.dispatchEvent(new KeyboardEvent('keyup',{bubbles:true,key:'Unidentified'}));
  // destaque rápido no campo preenchido
  const antes=el.style.boxShadow; el.style.boxShadow='0 0 0 2px #4f6ef7';
  setTimeout(()=>{el.style.boxShadow=antes},700);
  return true;
}

chrome.runtime.onMessage.addListener((msg,remetente,responder)=>{
  if(msg.tipo==='preencher'){responder({ok:preencher(msg.valor)});return}
  if(window!==window.top) return;
  if(msg.tipo==='alternar-painel'){alternarPainel();responder({ok:true})}
  if(msg.tipo==='remover-painel'){removerPainel();responder({ok:true})}
});

if(window!==window.top) return;

/* ---------- itens do pedido, lidos no Sankhya (só na página de cima) ----------
   Usa o mesmo serviço que a tela do Sankhya usa, com a sessão de quem está logado:
   só vê o que o usuário já pode ver, e nenhuma senha passa pela extensão. */
const tentativasPedido={};   // nº único → quando tentou pela última vez
let situacaoPedido='';       // texto mostrado no painel
const numeroSankhya=v=>{if(v==null||v==='')return null;const s=String(v).trim();return Number(s.indexOf(',')>=0?s.replace(/\./g,'').replace(',','.'):s)};

async function lerItensPedidoSankhya(nuPedido){
  const servico='CRUDServiceProvider.loadRecords';
  const corpo={serviceName:servico,requestBody:{dataSet:{rootEntity:'ItemNota',includePresentationFields:'S',offsetPage:'0',
    criteria:{expression:{$:'this.NUNOTA = ?'},parameter:[{$:String(nuPedido),type:'I'}]},
    entity:{fieldset:{list:'SEQUENCIA,CODPROD,CODVOL,QTDNEG,QTDENTREGUE,VLRUNIT,VLRTOT,VLRDESC'}}}}};
  const r=await fetch(location.origin+'/mge/service.sbr?serviceName='+servico+'&outputType=json',
    {method:'POST',credentials:'include',headers:{'Content-Type':'application/json; charset=UTF-8'},body:JSON.stringify(corpo)});
  if(!r.ok) throw new Error('Sankhya respondeu '+r.status);
  const d=await r.json();
  if(String(d.status)!=='1') throw new Error(d.statusMessage||'Sankhya recusou a consulta');
  const ents=d.responseBody&&d.responseBody.entities;
  if(!ents||!ents.entity) return [];
  // o Sankhya devolve as colunas como f0, f1…; os nomes vêm em metadata
  const nomes=[].concat(ents.metadata.fields.field).map(x=>x.name);
  const linhas=[].concat(ents.entity).map(e=>{const o={};nomes.forEach((n,k)=>{const v=e['f'+k];o[n]=v&&v.$!=null?v.$:(v==null?null:v)});return o});
  const campo=(o,trecho)=>{const k=Object.keys(o).find(n=>n.toUpperCase().indexOf(trecho)>=0);return k?o[k]:null};
  return linhas.sort((a,b)=>numeroSankhya(a.SEQUENCIA)-numeroSankhya(b.SEQUENCIA)).map(o=>{
    const q=numeroSankhya(o.QTDNEG), entregue=numeroSankhya(o.QTDENTREGUE)||0;
    return {cod:String(o.CODPROD),descricao:campo(o,'DESCRPROD')||'',un:o.CODVOL||'',q,pendente:q-entregue,
      vUn:numeroSankhya(o.VLRUNIT),vTotal:numeroSankhya(o.VLRTOT),desconto:numeroSankhya(o.VLRDESC)||0};
  });
}

async function buscarPedidosPendentes(){
  const lista=(pacote&&pacote.pedidosParaBuscar)||[];
  for(const p of lista){
    if(tentativasPedido[p.nuPedido]&&Date.now()-tentativasPedido[p.nuPedido]<60000) continue;
    tentativasPedido[p.nuPedido]=Date.now();
    situacaoPedido='Buscando o pedido '+p.nuPedido+' no Sankhya…'; desenhar();
    try{
      const itens=await lerItensPedidoSankhya(p.nuPedido);
      const r=await chrome.runtime.sendMessage({tipo:'enviar-pedido',pedido:{notaId:p.notaId,nuPedido:p.nuPedido,itens}});
      situacaoPedido=r&&r.ok?(itens.length?'Pedido '+p.nuPedido+': '+itens.length+' itens enviados para a Central AW':'Pedido '+p.nuPedido+' não encontrado no Sankhya'):'Não consegui entregar o pedido para a Central AW';
    }catch(e){situacaoPedido='Pedido '+p.nuPedido+': '+e.message}
    desenhar();
  }
}

/* ---------- painel (só na página de cima) ---------- */
const esc=s=>String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
let hospedeiro=null, raiz=null, pacote=null, conectado=false, notaEscolhida=null, recolhido=false, temporizador=null;

const ESTILO=`
:host{all:initial}
*{box-sizing:border-box;font-family:-apple-system,"Segoe UI",system-ui,sans-serif}
.painel{position:fixed;top:80px;right:16px;width:340px;max-height:calc(100vh - 100px);display:flex;flex-direction:column;
  background:rgba(250,250,252,.88);-webkit-backdrop-filter:blur(24px) saturate(180%);backdrop-filter:blur(24px) saturate(180%);
  border-radius:14px;box-shadow:0 0 0 .5px rgba(0,0,0,.14),0 18px 48px rgba(0,0,0,.22);color:#1d1d1f;font-size:13px;overflow:hidden}
.topo{display:flex;align-items:center;gap:8px;padding:10px 10px 10px 12px;cursor:move;user-select:none;border-bottom:.5px solid rgba(0,0,0,.08)}
.logo{width:22px;height:22px;border-radius:7px;background:linear-gradient(135deg,#8ec5ff,#4f6ef7);display:grid;place-items:center;color:#fff;font:700 10px system-ui;flex:none}
.titulo{font-weight:600;flex:1}
.estado{display:flex;align-items:center;gap:5px;font-size:11.5px;color:#6e6e73}
.estado i{width:7px;height:7px;border-radius:50%;background:#30c46b}
.estado.off i{background:#ee8430}
.icone{border:0;background:transparent;width:24px;height:24px;border-radius:6px;cursor:pointer;color:#6e6e73;font-size:15px;line-height:1}
.icone:hover{background:rgba(0,0,0,.06)}
.corpo{overflow:auto;padding:10px 12px 12px}
select{width:100%;height:30px;border-radius:8px;border:.5px solid rgba(0,0,0,.16);background:#fff;padding:0 8px;font-size:13px;margin-bottom:10px;color:#1d1d1f}
.dica{font-size:11.5px;color:#6e6e73;margin:0 0 10px}
.situacao{font-size:11.5px;margin:-4px 0 10px;padding:6px 9px;border-radius:8px;background:#eef2ff;color:#3150d8}
.grade{display:grid;grid-template-columns:1fr 1fr;gap:6px}
.valor{display:flex;flex-direction:column;align-items:flex-start;gap:2px;padding:7px 9px;border-radius:9px;background:#fff;border:.5px solid rgba(0,0,0,.1);
  cursor:pointer;text-align:left;min-width:0;transition:transform .15s,background .12s}
.valor:hover{background:#f2f5ff;border-color:rgba(79,110,247,.4)}
.valor:active{transform:scale(.97)}
.valor.largo{grid-column:1/-1}
.valor small{font-size:10.5px;color:#6e6e73}
.valor b{font-weight:600;font-size:13.5px;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.valor.mono b{font-family:ui-monospace,Consolas,monospace;font-size:11.5px;font-weight:500}
.vazio b{color:#c0392b;font-weight:500}
.secao{font-size:11px;font-weight:600;color:#6e6e73;text-transform:uppercase;letter-spacing:.04em;margin:14px 0 6px}
table{width:100%;border-collapse:collapse;font-size:12px}
td{padding:2px}
td.n{color:#6e6e73;width:20px;text-align:right;padding-right:6px}
.celula{width:100%;border:0;background:transparent;border-radius:6px;padding:5px 6px;text-align:left;cursor:pointer;font-size:12px;color:#1d1d1f;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.celula:hover{background:#f2f5ff;color:#3150d8}
.celula.num{text-align:right}
.desc{font-size:10.5px;color:#6e6e73;padding:0 6px 4px;max-width:270px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.aviso{text-align:center;color:#6e6e73;padding:18px 8px;line-height:1.45}
.toast{position:absolute;left:50%;bottom:12px;transform:translate(-50%,10px);opacity:0;background:rgba(29,29,31,.92);color:#fff;padding:6px 12px;border-radius:9px;font-size:12px;font-weight:500;transition:.25s;pointer-events:none;white-space:nowrap}
.toast.ver{opacity:1;transform:translate(-50%,0)}
.bolha{position:fixed;right:16px;bottom:16px;width:44px;height:44px;border-radius:14px;border:0;cursor:pointer;
  background:linear-gradient(135deg,#8ec5ff,#4f6ef7);color:#fff;font:700 14px system-ui;box-shadow:0 8px 24px rgba(0,0,0,.25)}
`;

function criarPainel(){
  if(hospedeiro) return;
  hospedeiro=document.createElement('central-aw-painel');
  hospedeiro.style.cssText='position:fixed;z-index:2147483647;top:0;left:0;width:0;height:0';
  raiz=hospedeiro.attachShadow({mode:'open'});
  document.documentElement.appendChild(hospedeiro);
  chrome.storage.local.get(['posicao','recolhido']).then(c=>{recolhido=!!c.recolhido;desenhar();if(c.posicao)posicionar(c.posicao)});
  buscar(); temporizador=setInterval(buscar,3000);
}
function removerPainel(){clearInterval(temporizador);if(hospedeiro)hospedeiro.remove();hospedeiro=null}
function alternarPainel(){if(!hospedeiro){criarPainel();return}recolhido=!recolhido;chrome.storage.local.set({recolhido});desenhar()}

function buscar(){
  chrome.runtime.sendMessage({tipo:'notas'}).then(r=>{
    const antes=JSON.stringify(pacote)+conectado;
    conectado=!!(r&&r.ok); if(conectado) pacote=r.pacote;
    // acompanha a nota aberta na Central AW, até o usuário escolher outra aqui
    if(pacote&&(!notaEscolhida||!pacote.notas.some(n=>n.id===notaEscolhida))) notaEscolhida=pacote.emFoco||(pacote.notas[0]&&pacote.notas[0].id)||null;
    if(antes!==JSON.stringify(pacote)+conectado) desenhar();
    if(conectado) buscarPedidosPendentes();
  }).catch(()=>{});
}

function valor(rotulo,v,classe){
  return v?`<button class="valor ${classe||''}" data-valor="${esc(v)}" data-rotulo="${esc(rotulo)}"><small>${esc(rotulo)}</small><b>${esc(v)}</b></button>`
    :`<div class="valor vazio ${classe||''}"><small>${esc(rotulo)}</small><b>—</b></div>`;
}
function celula(rotulo,v,num){return v?`<button class="celula${num?' num':''}" data-valor="${esc(v)}" data-rotulo="${esc(rotulo)}">${esc(v)}</button>`:'<span class="celula" style="color:#c0392b;cursor:default">—</span>'}

function desenhar(){
  if(!raiz) return;
  if(recolhido){raiz.innerHTML=`<style>${ESTILO}</style><button class="bolha" data-acao="abrir" title="Central AW">AW</button>`;return}
  const nota=pacote&&pacote.notas.find(n=>n.id===notaEscolhida);
  let corpo;
  if(!conectado) corpo=`<div class="aviso">Abra o programa da <b>Central AW</b> neste computador.<br>O painel conecta sozinho.</div>`;
  else if(!nota) corpo=`<div class="aviso">Nenhuma nota em aberto na Central AW.</div>`;
  else corpo=`
    <select data-escolher>${pacote.notas.map(n=>`<option value="${esc(n.id)}"${n.id===nota.id?' selected':''}>NF ${esc(n.nNF)} · ${esc(n.fornecedor)}</option>`).join('')}</select>
    <p class="dica">Clique num campo do Sankhya e depois no valor. Sem campo selecionado, o valor é copiado.</p>
    ${situacaoPedido?`<p class="situacao">${esc(situacaoPedido)}</p>`:''}
    <div class="grade">
      ${valor('Nº da nota',nota.nNF)}${valor('Série',nota.serie)}
      ${valor('Chave de acesso',nota.chave,'largo mono')}
      ${valor('Total da nota',nota.totalNota)}${valor('Total dos produtos',nota.totalProdutos)}
      ${valor('CNPJ',nota.cnpj)}${valor('Cód. parceiro',nota.parceiro)}
      ${valor('TOP',nota.top)}${valor('Nº único do pedido',nota.nuPedido)}
    </div>
    <div class="secao">Produtos, na ordem da nota</div>
    <table>${nota.itens.map(i=>`<tr><td class="n">${i.n}</td><td>${celula('Código',i.codigo)}</td><td>${celula('Quantidade',i.qtd,1)}</td><td>${celula('Valor',i.valor,1)}</td><td>${celula('CFOP',i.cfop)}</td></tr>
      <tr><td></td><td colspan="4"><div class="desc">${esc(i.descricao)}</div></td></tr>`).join('')}</table>`;
  raiz.innerHTML=`<style>${ESTILO}</style><div class="painel">
    <div class="topo" data-arrastar><span class="logo">AW</span><span class="titulo">Central AW</span>
      <span class="estado${conectado?'':' off'}"><i></i>${conectado?'Conectado':'Programa fechado'}</span>
      <button class="icone" data-acao="recolher" title="Recolher">–</button></div>
    <div class="corpo">${corpo}</div><div class="toast"></div></div>`;
  const p=raiz.querySelector('.painel'); if(p&&posicaoAtual) posicionar(posicaoAtual);
}

function avisar(texto){
  const t=raiz&&raiz.querySelector('.toast'); if(!t) return;
  t.textContent=texto; t.classList.add('ver'); clearTimeout(avisar.t); avisar.t=setTimeout(()=>t.classList.remove('ver'),1400);
}

// não deixa o clique no painel tirar o foco do campo do Sankhya
document.addEventListener('mousedown',e=>{if(hospedeiro&&e.target===hospedeiro&&!e.composedPath()[0].closest('select'))e.preventDefault()},true);

document.addEventListener('click',e=>{
  if(!hospedeiro||e.target!==hospedeiro) return;
  const alvo=e.composedPath()[0], botao=alvo.closest&&alvo.closest('[data-valor],[data-acao]');
  if(!botao) return;
  if(botao.dataset.acao==='recolher'||botao.dataset.acao==='abrir'){alternarPainel();return}
  const v=botao.dataset.valor, rotulo=botao.dataset.rotulo;
  chrome.runtime.sendMessage({tipo:'preencher',valor:v}).then(r=>{
    if(r&&r.ok) avisar(rotulo+' preenchido');
    else navigator.clipboard.writeText(v).then(()=>avisar(rotulo+' copiado'),()=>avisar('Selecione um campo do Sankhya'));
  });
},true);

document.addEventListener('change',e=>{
  if(!hospedeiro||e.target!==hospedeiro) return;
  const s=e.composedPath()[0]; if(s.matches&&s.matches('[data-escolher]')){notaEscolhida=s.value;desenhar()}
},true);

// arrastar o painel pelo topo
let posicaoAtual=null;
function posicionar(pos){
  const p=raiz&&raiz.querySelector('.painel'); if(!p) return;
  const x=Math.max(0,Math.min(innerWidth-120,pos.x)), y=Math.max(0,Math.min(innerHeight-60,pos.y));
  posicaoAtual={x,y}; p.style.left=x+'px'; p.style.top=y+'px'; p.style.right='auto';
}
document.addEventListener('pointerdown',e=>{
  if(!hospedeiro||e.target!==hospedeiro) return;
  const alvo=e.composedPath()[0]; if(!alvo.closest||!alvo.closest('[data-arrastar]')||alvo.closest('button')) return;
  const p=raiz.querySelector('.painel'), r=p.getBoundingClientRect(), dx=e.clientX-r.left, dy=e.clientY-r.top;
  const mover=ev=>posicionar({x:ev.clientX-dx,y:ev.clientY-dy});
  const soltar=()=>{removeEventListener('pointermove',mover,true);removeEventListener('pointerup',soltar,true);if(posicaoAtual)chrome.storage.local.set({posicao:posicaoAtual})};
  addEventListener('pointermove',mover,true); addEventListener('pointerup',soltar,true);
},true);

criarPainel();
})();
