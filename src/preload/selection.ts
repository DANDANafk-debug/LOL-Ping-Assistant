import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron';
import { SELECTION_CH, type SelectionApi } from '../shared/selectionIpc';

function subscribe<T>(channel: string, cb: (payload: T) => void): () => void {
  const handler = (_e: IpcRendererEvent, payload: T) => cb(payload);
  ipcRenderer.on(channel, handler);
  return () => ipcRenderer.removeListener(channel, handler);
}

const api: SelectionApi = {
  onConfig: (cb) => subscribe(SELECTION_CH.config, cb),
  onStart: (cb) => subscribe(SELECTION_CH.start, cb),
  onMove: (cb) => subscribe(SELECTION_CH.move, cb),
  onWheel: (cb) => subscribe(SELECTION_CH.wheel, cb),
  onReset: (cb) => {
    const handler = () => cb();
    ipcRenderer.on(SELECTION_CH.reset, handler);
    return () => ipcRenderer.removeListener(SELECTION_CH.reset, handler);
  },
  pick: (signalId) => ipcRenderer.send(SELECTION_CH.pick, signalId),
  cancel: () => ipcRenderer.send(SELECTION_CH.cancel),
};

contextBridge.exposeInMainWorld('selectionApi', api);
