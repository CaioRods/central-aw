/* Central AW — programa de desktop.
   Electron 22 é a última versão que roda no Windows 7 e 8 (Chromium 108). */
const {app,BrowserWindow,Menu,shell,screen,ipcMain}=require('electron');
const path=require('path'), fs=require('fs');
const atualizacao=require('./atualizacao');
const ponte=require('./ponte');
const MINUTOS_ENTRE_VERIFICACOES=5;

// só uma Central AW aberta: abrir de novo traz a janela existente para a frente
if(!app.requestSingleInstanceLock()){app.quit();process.exit(0)}
let janela=null;

// lembra o tamanho e a posição da janela entre uma abertura e outra
const arquivoEstado=()=>path.join(app.getPath('userData'),'janela.json');
function lerEstado(){try{return JSON.parse(fs.readFileSync(arquivoEstado(),'utf8'))}catch(e){return null}}
function salvarEstado(){
  if(!janela) return;
  try{fs.writeFileSync(arquivoEstado(),JSON.stringify(Object.assign(janela.getNormalBounds(),{maximizada:janela.isMaximized()})))}catch(e){}
}
// a posição salva ainda cabe em algum monitor? (o monitor pode ter sido desligado)
function cabeNaTela(b){
  return screen.getAllDisplays().some(d=>{const a=d.workArea;return b.x<a.x+a.width-120&&b.x+b.width>a.x+120&&b.y>=a.y-10&&b.y<a.y+a.height-80});
}

function criarJanela(){
  const estado=lerEstado(), area=screen.getPrimaryDisplay().workAreaSize;
  const opcoes={
    width:Math.min(1360,area.width),height:Math.min(860,area.height),minWidth:900,minHeight:600,
    title:'Central AW',icon:path.join(__dirname,'icone.ico'),backgroundColor:'#f5f5f7',show:false,autoHideMenuBar:true,
    webPreferences:{contextIsolation:true,nodeIntegration:false,spellcheck:false,preload:path.join(__dirname,'preload.js')}
  };
  if(estado&&cabeNaTela(estado)) Object.assign(opcoes,{x:estado.x,y:estado.y,width:estado.width,height:estado.height});
  janela=new BrowserWindow(opcoes);
  if(estado&&estado.maximizada) janela.maximize();
  janela.loadFile(atualizacao.arquivoEmUso());
  janela.once('ready-to-show',()=>janela.show());

  // a Central AW é uma página só: nunca navega; links da web abrem no navegador
  janela.webContents.setWindowOpenHandler(({url})=>{if(/^https?:/i.test(url))shell.openExternal(url);return {action:'deny'}});
  janela.webContents.on('will-navigate',(e,url)=>{if(url.startsWith('file:'))return;e.preventDefault();if(/^https?:/i.test(url))shell.openExternal(url)});
  // F5 recarrega; Ctrl+Shift+I abre as ferramentas de desenvolvedor (para suporte)
  janela.webContents.on('before-input-event',(e,t)=>{
    if(t.type!=='keyDown') return;
    if(t.key==='F5'){janela.webContents.reload();e.preventDefault()}
    else if(t.control&&t.shift&&t.key.toLowerCase()==='i'){janela.webContents.toggleDevTools();e.preventDefault()}
  });
  janela.on('close',salvarEstado);
  janela.on('closed',()=>{janela=null});
}

// procura versão nova; se instalou uma, avisa a tela (o usuário escolhe quando recarregar)
let avisada=false;
async function procurarVersaoNova(){
  const r=await atualizacao.verificar();
  if(r.nova&&janela&&!janela.isDestroyed()){avisada=true;janela.webContents.send('atualizacao:nova')}
  return r;
}
ipcMain.on('ponte:publicar',(e,pacote)=>ponte.atualizar(pacote));
ipcMain.handle('atualizacao:info',()=>Object.assign(atualizacao.info(),{avisada}));
ipcMain.handle('atualizacao:procurar',()=>procurarVersaoNova());
ipcMain.handle('atualizacao:fonte',(e,fonte)=>atualizacao.definirFonte(fonte));
ipcMain.handle('atualizacao:recarregar',()=>{avisada=false;if(janela)janela.loadFile(atualizacao.arquivoEmUso())});

app.on('second-instance',()=>{if(janela){if(janela.isMinimized())janela.restore();janela.focus()}});
app.whenReady().then(async()=>{
  Menu.setApplicationMenu(null);
  // ao abrir: se a versão nova já estiver disponível (até 2 s), abre direto nela
  await Promise.race([atualizacao.verificar(),new Promise(r=>setTimeout(r,2000))]);
  // pedido lido no Sankhya pela extensão: entrega para a tela aplicar na nota
  ponte.iniciar(pedido=>{if(janela&&!janela.isDestroyed())janela.webContents.send('ponte:pedido',pedido)});
  criarJanela();
  setInterval(procurarVersaoNova,MINUTOS_ENTRE_VERIFICACOES*60*1000);
});
app.on('window-all-closed',()=>app.quit());
