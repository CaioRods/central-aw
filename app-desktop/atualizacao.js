/* Atualização automática da Central AW, sem reinstalar.
   O programa (Electron) é só a "casca"; a tela da Central AW é o central-aw.html.
   A versão em uso fica em <dados do programa>/app/central-aw.html. A "fonte" é de onde vêm as
   versões novas: um arquivo, uma pasta (local ou de rede, ex.: \\servidor\CentralAW) ou um
   endereço http(s). Se o conteúdo da fonte for diferente do instalado, ele é baixado e passa a valer. */
const {app}=require('electron');
const fs=require('fs'), path=require('path'), os=require('os'), crypto=require('crypto');

const NOME='central-aw.html';
// fonte padrão: a pasta do projeto onde a Central AW é desenvolvida
const FONTE_PADRAO=path.join(os.homedir(),'Claude Code','Tipos de notas fiscais e TOPs',NOME);

const pastaApp=()=>path.join(app.getPath('userData'),'app');
const arquivoInstalado=()=>path.join(pastaApp(),NOME);
const arquivoEmbutido=()=>path.join(__dirname,NOME);
const arquivoConfig=()=>path.join(app.getPath('userData'),'atualizacao.json');

function lerConfig(){
  let c={};
  try{c=JSON.parse(fs.readFileSync(arquivoConfig(),'utf8'))}catch(e){}
  return Object.assign({fonte:FONTE_PADRAO,instaladoEm:null,hash:null,ultimaVerificacao:null,ultimoErro:null},c);
}
function salvarConfig(c){try{fs.mkdirSync(path.dirname(arquivoConfig()),{recursive:true});fs.writeFileSync(arquivoConfig(),JSON.stringify(c,null,1))}catch(e){}}
const resumo=t=>crypto.createHash('sha256').update(t).digest('hex');

// a tela que vale agora: a baixada (se houver) ou a que veio no instalador
function arquivoEmUso(){return fs.existsSync(arquivoInstalado())?arquivoInstalado():arquivoEmbutido()}
function conteudoEmUso(){try{return fs.readFileSync(arquivoEmUso(),'utf8')}catch(e){return ''}}

// pasta vira pasta/central-aw.html
function caminhoDaFonte(fonte){
  if(/^https?:/i.test(fonte)) return fonte;
  try{if(fs.statSync(fonte).isDirectory()) return path.join(fonte,NOME)}catch(e){}
  return fonte;
}
function comPrazo(promessa,ms){return Promise.race([promessa,new Promise((_,falha)=>setTimeout(()=>falha(new Error('A fonte demorou a responder')),ms))])}
function baixar(url){
  return new Promise((ok,falha)=>{
    const mod=url.startsWith('https')?require('https'):require('http');
    mod.get(url,{headers:{'Cache-Control':'no-cache'}},r=>{
      if(r.statusCode>=300&&r.statusCode<400&&r.headers.location){r.resume();return baixar(new URL(r.headers.location,url).toString()).then(ok,falha)}
      if(r.statusCode!==200){r.resume();return falha(new Error('Resposta '+r.statusCode))}
      const partes=[]; r.on('data',p=>partes.push(p)); r.on('end',()=>ok(Buffer.concat(partes).toString('utf8')));
    }).on('error',falha);
  });
}
async function lerFonte(fonte){
  const alvo=caminhoDaFonte(fonte);
  if(/^https?:/i.test(alvo)) return comPrazo(baixar(alvo),8000);
  return comPrazo(fs.promises.readFile(alvo,'utf8'),5000);
}
// só aceita um arquivo que seja mesmo a Central AW completa
function ehValido(t){return t&&t.length>20000&&t.indexOf('<title>Central AW')>=0&&/<\/html>\s*$/i.test(t)}

/* Procura versão nova. Devolve {nova:true, ...} quando instalou uma. */
async function verificar(){
  const c=lerConfig();
  c.ultimaVerificacao=Date.now();
  try{
    const novo=await lerFonte(c.fonte);
    if(!ehValido(novo)) throw new Error('O arquivo da fonte não parece ser a Central AW');
    const hashNovo=resumo(novo), hashAtual=resumo(conteudoEmUso());
    c.ultimoErro=null;
    if(hashNovo===hashAtual){c.hash=hashAtual;salvarConfig(c);return {nova:false}}
    // grava num temporário e troca de uma vez (nunca fica um arquivo pela metade)
    fs.mkdirSync(pastaApp(),{recursive:true});
    const temp=arquivoInstalado()+'.baixando';
    fs.writeFileSync(temp,novo,'utf8'); fs.renameSync(temp,arquivoInstalado());
    c.hash=hashNovo; c.instaladoEm=Date.now(); salvarConfig(c);
    return {nova:true,instaladoEm:c.instaladoEm};
  }catch(e){
    c.ultimoErro=e.message; salvarConfig(c);
    return {nova:false,erro:e.message};
  }
}
function info(){
  const c=lerConfig();
  return {versaoPrograma:app.getVersion(),fonte:c.fonte,fontePadrao:FONTE_PADRAO,instaladoEm:c.instaladoEm,
    ultimaVerificacao:c.ultimaVerificacao,ultimoErro:c.ultimoErro,hash:(c.hash||resumo(conteudoEmUso())).slice(0,8)};
}
function definirFonte(fonte){
  const c=lerConfig(); c.fonte=(fonte||'').trim()||FONTE_PADRAO; c.ultimoErro=null; salvarConfig(c); return info();
}
module.exports={verificar,info,definirFonte,arquivoEmUso};
