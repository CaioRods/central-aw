/* Central AW no Sankhya — roda em cada quadro (frame) das telas do Sankhya.
   Em todos os quadros: lembra o último campo selecionado e preenche quando o painel pede.
   Só na página de cima: desenha o painel flutuante com a nota da Central AW. */
(()=>{
/* Quando a extensão é recarregada, o script antigo continua na página, mas sem conexão com ela.
   O script novo assume: encerra o antigo e tira o painel dele da tela. */
const extensaoViva=()=>{try{return !!(chrome.runtime&&chrome.runtime.id)}catch(e){return false}};
const anterior=window.__centralAW;
if(anterior&&typeof anterior.viva==='function'&&anterior.viva()) return; // já está rodando e conectado
if(anterior&&typeof anterior.encerrar==='function') try{anterior.encerrar()}catch(e){}
document.querySelectorAll('central-aw-painel,central-aw-fila').forEach(e=>e.remove());
let encerrado=false;
const limpezas=[];
function encerrarEste(){
  if(encerrado) return; encerrado=true;
  limpezas.forEach(f=>{try{f()}catch(e){}});
}
window.__centralAW={viva:extensaoViva,encerrar:encerrarEste};
// fala com a extensão sem quebrar quando ela foi recarregada (aí este script se encerra)
function enviar(msg){
  if(encerrado) return Promise.resolve(null);
  if(!extensaoViva()){encerrarEste();return Promise.resolve(null)}
  try{return chrome.runtime.sendMessage(msg).catch(()=>{if(!extensaoViva())encerrarEste();return null})}
  catch(e){encerrarEste();return Promise.resolve(null)}
}

/* Em qual quadro fica o painel: na página de cima; se ela for montada em quadros (frameset),
   o painel vai para o maior quadro dela, porque um frameset não mostra nada além dos quadros. */
function ehQuadroDoPainel(){
  if(window===window.top) return !(document.body&&document.body.tagName==='FRAMESET');
  try{
    const topo=window.top.document;
    if(!(topo.body&&topo.body.tagName==='FRAMESET')||window.parent!==window.top) return false;
    const area=q=>{const r=q.getBoundingClientRect();return r.width*r.height};
    const maior=Array.prototype.slice.call(topo.querySelectorAll('frame')).sort((a,b)=>area(b)-area(a))[0];
    return !!maior&&maior.contentWindow===window;
  }catch(e){return false}
}
const quadroDoPainel=ehQuadroDoPainel();

/* ---------- campo selecionado e preenchimento (todos os quadros) ---------- */
let ultimoCampo=null;
function ehEditavel(el){
  if(!el||el.disabled||el.readOnly) return false;
  if(el.tagName==='TEXTAREA') return true;
  if(el.tagName==='INPUT') return /^(text|search|number|tel|email|url|)$/i.test(el.type||'');
  return el.isContentEditable;
}
document.addEventListener('focusin',e=>{
  if(encerrado) return;
  const el=e.composedPath?e.composedPath()[0]:e.target;
  if(!ehEditavel(el)) return;
  ultimoCampo=el;
  enviar({tipo:'foco'}).catch(()=>{});
  // colagem em sequência: o campo do próximo item recebeu o foco → entra o próximo valor
  if(fila&&!preenchendo&&assinaturaCampo(el)===fila.assinatura) setTimeout(()=>colocarProximo(el),30);
},true);

function preencher(valor){
  const el=ultimoCampo;
  if(!el||!el.isConnected) return false;
  return preencherCampo(el,valor);
}
let preenchendo=false;
function preencherCampo(el,valor){
  preenchendo=true; el.focus(); preenchendo=false;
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

/* ---------- colar vários valores em sequência (todos os quadros) ----------
   A grade do Sankhya só aceita um valor por campo. Ao colar várias linhas num campo,
   a 1ª linha entra nele e as próximas vão para os itens de baixo, um por item.
   Se a grade não descer sozinha, cada clique no campo do próximo item já entra com o valor. */
let fila=null; // {valores, pos, assinatura, ultimoValor, prazo}
function campoAtivo(){
  let a=document.activeElement;
  while(a&&a.shadowRoot&&a.shadowRoot.activeElement) a=a.shadowRoot.activeElement;
  return ehEditavel(a)?a:null;
}
// "impressão digital" do campo, para reconhecer o mesmo campo (coluna) no item de baixo
function assinaturaCampo(el){
  const celula=el.closest('td,[role=gridcell],[aria-colindex]');
  const coluna=celula?(celula.getAttribute('aria-colindex')||(celula.cellIndex!=null?celula.cellIndex:'')):'';
  const classes=String(el.className||'').split(/\s+/).filter(k=>!/focus|ativ|activ|select|invalid|dirty|touched|pristine|valid/i.test(k)).sort().join('.');
  return [el.tagName,el.type||'',el.name||'',el.getAttribute('data-field')||'',coluna,classes].join('|');
}
function iniciarFila(valores,el){
  fila={valores,pos:0,assinatura:assinaturaCampo(el),prazo:Date.now()+5*60000};
  colocarProximo(el);
}
function colocarProximo(el){
  if(!fila) return;
  if(Date.now()>fila.prazo){fila=null;mostrarFila('');return}
  const v=fila.valores[fila.pos];
  if(v) preencherCampo(el,v);   // linha vazia: deixa o item como está
  fila.valorDepois=el.value; fila.pos++;   // como o campo ficou depois de mexer nele
  if(fila.pos>=fila.valores.length){const total=fila.valores.length;fila=null;mostrarFila('Pronto: '+total+' itens preenchidos ✓',true);return}
  mostrarFila();
  descerSozinho(el);
}
// confirma o campo com Enter, como no teclado; se a grade abrir o campo do item de baixo, continua sozinho
function descerSozinho(el){
  const filaAtual=fila, posAtual=fila.pos;
  ['keydown','keypress','keyup'].forEach(t=>el.dispatchEvent(new KeyboardEvent(t,{key:'Enter',code:'Enter',keyCode:13,which:13,bubbles:true,cancelable:true})));
  setTimeout(()=>{
    if(fila!==filaAtual||fila.pos!==posAtual) return; // o usuário já clicou no próximo
    const a=campoAtivo();
    if(a&&assinaturaCampo(a)===fila.assinatura&&(a!==el||a.value!==fila.valorDepois)) colocarProximo(a);
  },300);
}

document.addEventListener('paste',e=>{
  if(encerrado) return;
  const el=e.composedPath?e.composedPath()[0]:e.target;
  if(!ehEditavel(el)||!e.clipboardData) return;
  const linhas=e.clipboardData.getData('text/plain').replace(/\r/g,'').replace(/\n+$/,'').split('\n').map(l=>l.split('\t')[0].trim());
  if(linhas.length<2) return; // um valor só: colagem normal
  e.preventDefault(); e.stopImmediatePropagation();
  iniciarFila(linhas,el);
},true);
document.addEventListener('keydown',e=>{if(fila&&e.key==='Escape'){fila=null;mostrarFila('Colagem cancelada')}},true);

// aviso pequeno dentro do próprio quadro onde está a grade
let avisoFila=null;
function mostrarFila(texto,ok){
  if(!avisoFila){
    avisoFila=document.createElement('central-aw-fila');
    avisoFila.style.cssText='position:fixed;z-index:2147483646;left:50%;bottom:18px;transform:translateX(-50%);pointer-events:none';
    avisoFila.attachShadow({mode:'open'});
    const este=avisoFila; limpezas.push(()=>este.remove());
    (document.body||document.documentElement).appendChild(avisoFila);
  }
  const msg=texto!==undefined?texto:(fila?'Colando: '+fila.pos+' de '+fila.valores.length+' · próximo '+(fila.valores[fila.pos]||'(vazio, pula)')+' — clique no campo do próximo item · Esc cancela':'');
  avisoFila.shadowRoot.innerHTML=msg?`<div style="font:500 12.5px -apple-system,'Segoe UI',sans-serif;color:#fff;background:${ok?'rgba(31,165,114,.95)':'rgba(29,29,31,.92)'};padding:8px 14px;border-radius:10px;box-shadow:0 8px 24px rgba(0,0,0,.25);white-space:nowrap">${msg.replace(/</g,'&lt;')}</div>`:'';
  clearTimeout(mostrarFila.t);
  if(texto) mostrarFila.t=setTimeout(()=>{if(!fila)avisoFila.shadowRoot.innerHTML=''},2500);
}

chrome.runtime.onMessage.addListener((msg,remetente,responder)=>{
  if(msg.tipo==='preencher'){responder({ok:preencher(msg.valor)});return}
  if(msg.tipo==='iniciar-fila'){
    if(!ultimoCampo||!ultimoCampo.isConnected){responder({ok:false});return}
    iniciarFila(msg.valores,ultimoCampo); responder({ok:true}); return;
  }
  if(!quadroDoPainel) return;
  if(msg.tipo==='ping'){responder({painel:true});return}
  if(msg.tipo==='alternar-painel'){alternarPainel();responder({ok:true})}
  if(msg.tipo==='remover-painel'){removerPainel();responder({ok:true})}
});

if(!quadroDoPainel) return;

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
      const r=await enviar({tipo:'enviar-pedido',pedido:{notaId:p.notaId,nuPedido:p.nuPedido,itens}});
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
.sequencia{display:flex;gap:6px;margin-bottom:8px}
.botao-seq{flex:1;height:28px;border-radius:8px;border:.5px solid rgba(79,110,247,.35);background:#eef2ff;color:#3150d8;font-size:12px;font-weight:500;cursor:pointer}
.botao-seq:hover{background:#e2e8ff}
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
  if(hospedeiro||encerrado) return;
  limpezas.push(removerPainel);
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
  enviar({tipo:'notas'}).then(r=>{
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
    <div class="sequencia"><button class="botao-seq" data-sequencia="codigo">Colar códigos</button><button class="botao-seq" data-sequencia="qtd">Colar quantidades</button></div>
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
  const alvo=e.composedPath()[0], botao=alvo.closest&&alvo.closest('[data-valor],[data-acao],[data-sequencia]');
  if(!botao) return;
  if(botao.dataset.sequencia){
    const nota=pacote&&pacote.notas.find(n=>n.id===notaEscolhida); if(!nota) return;
    const valores=nota.itens.map(i=>botao.dataset.sequencia==='codigo'?i.codigo:i.qtd);
    enviar({tipo:'iniciar-fila',valores}).then(r=>{
      if(!(r&&r.ok)) avisar('Clique antes no campo do 1º item no Sankhya');
    });
    return;
  }
  if(botao.dataset.acao==='recolher'||botao.dataset.acao==='abrir'){alternarPainel();return}
  const v=botao.dataset.valor, rotulo=botao.dataset.rotulo;
  enviar({tipo:'preencher',valor:v}).then(r=>{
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
