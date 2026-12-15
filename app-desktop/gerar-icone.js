/* Gera o icone.ico a partir do logo da Central AW (rodar com: npm run icone).
   Desenha o SVG em vários tamanhos numa janela invisível e junta tudo num .ico (PNG por dentro). */
const {app,BrowserWindow}=require('electron');
const fs=require('fs'), path=require('path');
const TAMANHOS=[16,24,32,48,64,128,256];
const svg=t=>`<svg xmlns="http://www.w3.org/2000/svg" width="${t}" height="${t}" viewBox="0 0 64 64">
  <defs><linearGradient id="f" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#8ec5ff"/><stop offset="1" stop-color="#4f6ef7"/></linearGradient>
  <linearGradient id="b" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".42"/><stop offset=".55" stop-color="#fff" stop-opacity="0"/></linearGradient></defs>
  <rect x="2" y="2" width="60" height="60" rx="17" fill="url(#f)"/><rect x="2" y="2" width="60" height="60" rx="17" fill="url(#b)"/>
  <rect x="2.5" y="2.5" width="59" height="59" rx="16.5" fill="none" stroke="#fff" stroke-opacity=".25"/>
  <path d="M14 44 L22 20 L30 44 L36 31 L42 44 L50 20" fill="none" stroke="#fff" stroke-width="${t<=24?6.4:5.2}" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

function montarIco(pngs){
  const cab=Buffer.alloc(6); cab.writeUInt16LE(0,0); cab.writeUInt16LE(1,2); cab.writeUInt16LE(pngs.length,4);
  const entradas=[]; let deslocamento=6+16*pngs.length;
  pngs.forEach(({tamanho,dados})=>{
    const e=Buffer.alloc(16);
    e.writeUInt8(tamanho>=256?0:tamanho,0); e.writeUInt8(tamanho>=256?0:tamanho,1);
    e.writeUInt16LE(1,4); e.writeUInt16LE(32,6); e.writeUInt32LE(dados.length,8); e.writeUInt32LE(deslocamento,12);
    deslocamento+=dados.length; entradas.push(e);
  });
  return Buffer.concat([cab].concat(entradas,pngs.map(p=>p.dados)));
}

app.whenReady().then(async()=>{
  // uma janela invisível desenha cada tamanho num canvas e devolve o PNG
  const w=new BrowserWindow({show:false,webPreferences:{offscreen:true}});
  await w.loadURL('about:blank');
  const pngs=[];
  for(const t of TAMANHOS){
    const dataUrl=await w.webContents.executeJavaScript(`new Promise(ok=>{
      const img=new Image(),c=document.createElement('canvas');c.width=c.height=${t};
      img.onload=()=>{c.getContext('2d').drawImage(img,0,0,${t},${t});ok(c.toDataURL('image/png'))};
      img.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(${JSON.stringify(svg(t))});
    })`);
    pngs.push({tamanho:t,dados:Buffer.from(dataUrl.split(',')[1],'base64')});
  }
  w.destroy();
  fs.writeFileSync(path.join(__dirname,'icone.ico'),montarIco(pngs));
  fs.writeFileSync(path.join(__dirname,'icone-256.png'),pngs[pngs.length-1].dados);
  console.log('icone.ico gerado ('+TAMANHOS.join(', ')+' px)');
  app.quit();
}).catch(e=>{console.error(e);app.exit(1)});
