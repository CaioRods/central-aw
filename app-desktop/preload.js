// Ponte segura entre a tela da Central AW e o programa: só estas funções ficam visíveis para a página
const {contextBridge,ipcRenderer}=require('electron');
contextBridge.exposeInMainWorld('centralDesktop',{
  info:()=>ipcRenderer.invoke('atualizacao:info'),
  procurar:()=>ipcRenderer.invoke('atualizacao:procurar'),
  definirFonte:fonte=>ipcRenderer.invoke('atualizacao:fonte',String(fonte||'')),
  recarregar:()=>ipcRenderer.invoke('atualizacao:recarregar'),
  publicar:pacote=>ipcRenderer.send('ponte:publicar',pacote),
  aoReceberPedido:funcao=>ipcRenderer.on('ponte:pedido',(e,pedido)=>funcao(pedido)),
  aoTerVersaoNova:funcao=>ipcRenderer.on('atualizacao:nova',()=>funcao())
});
