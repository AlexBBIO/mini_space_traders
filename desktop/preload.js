// What the page can ask of the app. On the website window.desktop does not exist.
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('desktop', {
  quit: () => ipcRenderer.send('quit'),
  setFullscreen: on => ipcRenderer.send('set-fullscreen', !!on),
  onFullscreen: fn => { // called with the current state, then on every change
    ipcRenderer.on('fullscreen', (e, on) => fn(on)); ipcRenderer.invoke('is-fullscreen').then(on => fn(on));
  },
});
