import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron';
import { CARD_CH, type CardApi, type CardState } from '../shared/aiResultCard';

const api: CardApi = {
  onState: (cb) => {
    const handler = (_e: IpcRendererEvent, state: CardState) => cb(state);
    ipcRenderer.on(CARD_CH.state, handler);
    return () => ipcRenderer.removeListener(CARD_CH.state, handler);
  },
  ready: () => ipcRenderer.send(CARD_CH.ready),
  close: () => ipcRenderer.send(CARD_CH.close),
  copy: () => ipcRenderer.send(CARD_CH.copy),
  save: () => ipcRenderer.send(CARD_CH.save),
  retry: () => ipcRenderer.send(CARD_CH.retry),
  openSettings: () => ipcRenderer.send(CARD_CH.settings),
};

contextBridge.exposeInMainWorld('cardApi', api);
