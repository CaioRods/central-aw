/* Ponte com a extensão do Sankhya.
   Serve as notas da Central AW só para este computador (127.0.0.1), nunca para a rede,
   e recebe da extensão os itens de pedido buscados no Sankhya.
   Só extensões do navegador podem usar (sites comuns recebem 403). */
const http=require('http');
const PORTA=47821, LIMITE_CORPO=2*1024*1024;
let pacote={versao:1,atualizadoEm:0,emFoco:null,notas:[],pedidosParaBuscar:[]};
let aoReceberPedido=()=>{};

function atualizar(novo){if(novo&&Array.isArray(novo.notas)) pacote=novo}

function iniciar(funcaoPedido){
  if(funcaoPedido) aoReceberPedido=funcaoPedido;
  const servidor=http.createServer((req,res)=>{
    const origem=req.headers.origin||'';
    const deExtensao=/^chrome-extension:\/\//.test(origem);
    if(deExtensao){res.setHeader('Access-Control-Allow-Origin',origem);res.setHeader('Vary','Origin')}
    if(origem&&!deExtensao){res.writeHead(403);return res.end()}
    if(req.method==='OPTIONS'){res.writeHead(204,{'Access-Control-Allow-Methods':'GET, POST','Access-Control-Allow-Headers':'Content-Type'});return res.end()}
    res.setHeader('Content-Type','application/json; charset=utf-8');
    res.setHeader('Cache-Control','no-store');
    if(req.method==='GET'&&req.url==='/status'){res.end(JSON.stringify({app:'Central AW',versao:2}));return}
    if(req.method==='GET'&&req.url==='/notas'){res.end(JSON.stringify(pacote));return}
    // itens de um pedido lidos no Sankhya: só de extensão (nunca sem origem)
    if(req.method==='POST'&&req.url==='/pedido'&&deExtensao){
      let corpo='';
      req.on('data',p=>{corpo+=p;if(corpo.length>LIMITE_CORPO)req.destroy()});
      req.on('end',()=>{
        try{
          const d=JSON.parse(corpo);
          if(!d.notaId||!Array.isArray(d.itens)) throw new Error('pedido inválido');
          aoReceberPedido(d); res.end('{"ok":true}');
        }catch(e){res.writeHead(400);res.end(JSON.stringify({ok:false,erro:e.message}))}
      });
      return;
    }
    res.writeHead(404);res.end('{}');
  });
  servidor.on('error',e=>console.error('Ponte da extensão não iniciou:',e.message));
  servidor.listen(PORTA,'127.0.0.1');
}
module.exports={iniciar,atualizar,PORTA};
