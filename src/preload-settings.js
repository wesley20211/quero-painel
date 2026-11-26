'use strict';
// Ponte usada SOMENTE pela tela de configuracoes local (nunca pelo site).
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('queroCfg', Object.freeze({
  get: () => ipcRenderer.invoke('cfg:get'),
  printers: () => ipcRenderer.invoke('cfg:printers'),
  save: (c) => ipcRenderer.invoke('cfg:save', c),
  test: (printer) => ipcRenderer.invoke('cfg:test', printer)
}));
