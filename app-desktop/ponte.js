/* Ponte com a extensão do Sankhya.
   Serve as notas da Central AW só para este computador (127.0.0.1), nunca para a rede.
   Só extensões do navegador conseguem ler a resposta (CORS liberado apenas para chrome-extension://). */
const http=require('http');
const PORTA=47821;
let pacote={versao:1,atualizadoEm:0,emFoco:null,notas:[]};

function atualizar(novo){if(novo&&Array.isArray(novo.notas)) pacote=novo}

function iniciar(){
  const servidor=http.createServer((req,res)=>{
    const origem=req.headers.origin||'';
    const deExtensao=/^chrome-extension:\/\//.test(origem);
    if(deExtensao){res.setHeader('Access-Control-Allow-Origin',origem);res.setHeader('Vary','Origin')}
    // página da web comum (http/https) não pode usar a ponte
    if(origem&&!deExtensao){res.writeHead(403);return res.end()}
    if(req.method==='OPTIONS'){res.writeHead(204,{'Access-Control-Allow-Methods':'GET'});return res.end()}
    res.setHeader('Content-Type','application/json; charset=utf-8');
    res.setHeader('Cache-Control','no-store');
    if(req.url==='/status'){res.end(JSON.stringify({app:'Central AW',versao:1}));return}
    if(req.url==='/notas'){res.end(JSON.stringify(pacote));return}
    res.writeHead(404);res.end('{}');
  });
  servidor.on('error',e=>console.error('Ponte da extensão não iniciou:',e.message));
  servidor.listen(PORTA,'127.0.0.1');
}
module.exports={iniciar,atualizar,PORTA};
