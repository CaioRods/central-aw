<p align="center"><img src="docs/icone.png" width="96" alt="Central AW"></p>

<h1 align="center">Central AW</h1>
<p align="center">Conferência e lançamento de NF-e de entrada no Sankhya</p>

## O que faz

- Lê os XML das notas e monta a ficha de lançamento, passo a passo, com valores que copiam com um clique
- Confere a nota com o pedido (o valor dos produtos tem que bater com o pedido)
- Mostra o total da nota, o total dos produtos e a composição do total (frete, desconto, adicionais)
- Sugere TOP e CFOP de entrada e lembra os códigos de produto por fornecedor
- Várias janelas ao mesmo tempo, com encaixe nas bordas, divisórias e organizador
- 6 temas, menu normal, flutuante, minimalista ou retrátil
- Programa de desktop que se atualiza sozinho, sem reinstalar
- Extensão para Chrome/Edge que mostra a nota dentro do Sankhya e preenche os campos com um clique

## Como usar

**No navegador:** abra o `central-aw.html` no Chrome ou Edge.

**Como programa (Windows 7 a 11):**

```powershell
cd app-desktop
npm install
npm run instalador
```

O instalador fica em `app-desktop/instalador`. O programa procura versão nova ao abrir e a cada 5 minutos (Ajustes → Atualização).

## Extensão do Sankhya

A extensão mostra um painel dentro das telas do Sankhya com a nota aberta na Central AW. Clique num campo do Sankhya e depois no valor do painel: o campo é preenchido. Sem campo selecionado, o valor é copiado.

**Colar vários códigos de uma vez:** no Portal de Importação, cole a coluna de códigos no campo do 1º item; a extensão distribui um código por item. Se a grade não descer sozinha, cada clique no campo do próximo item já entra com o código certo (Esc cancela). O botão **Colar códigos** do painel faz o mesmo com os códigos da nota.

A extensão também busca os itens do pedido no Sankhya (pelo nº único da nota), usando o login de quem está usando, e a Central AW confere com a nota sozinha.

1. Abra `chrome://extensions` (ou `edge://extensions`) e ligue o **Modo do desenvolvedor**
2. Clique em **Carregar sem compactação** e escolha a pasta `extensao-sankhya`
3. Abra o Sankhya, clique no ícone da Central AW e em **Ligar neste site**

O programa da Central AW precisa estar aberto: ele passa as notas para a extensão só dentro do próprio computador (`127.0.0.1`), nada sai para a rede.

## Estrutura

- `central-aw.html`: o sistema inteiro, em um arquivo
- `app-desktop/`: programa Electron e atualização automática
- `extensao-sankhya/`: extensão do Chrome/Edge para usar dentro do Sankhya
- `exemplo/`: XML de exemplo para testes
