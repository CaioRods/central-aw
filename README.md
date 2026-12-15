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

## Como usar

**No navegador:** abra o `central-aw.html` no Chrome ou Edge.

**Como programa (Windows 7 a 11):**

```powershell
cd app-desktop
npm install
npm run instalador
```

O instalador fica em `app-desktop/instalador`. O programa procura versão nova ao abrir e a cada 5 minutos (Ajustes → Atualização).

## Estrutura

- `central-aw.html`: o sistema inteiro, em um arquivo
- `app-desktop/`: programa Electron e atualização automática
- `exemplo/`: XML de exemplo para testes
