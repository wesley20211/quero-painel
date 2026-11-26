'use strict';
// Ponte minima entre o painel (site) e o programa: so existe a funcao de imprimir.
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('queroPrint', Object.freeze({
  print: (job) => ipcRenderer.invoke('print', job),
  desktop: true
}));
