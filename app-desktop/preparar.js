// Copia a versão atual da Central AW (o HTML da pasta de cima) para dentro do programa
const fs=require('fs'), path=require('path');
const origem=path.join(__dirname,'..','central-aw.html'), destino=path.join(__dirname,'central-aw.html');
fs.copyFileSync(origem,destino);
console.log('central-aw.html atualizado no programa');
