import { contextBridge, ipcRenderer } from 'electron';
import { COLLECTION_CH, type CollectionsApi } from '../shared/aiCollections';

const api: CollectionsApi = {
  getLabels: () => ipcRenderer.invoke(COLLECTION_CH.labels),
  list: () => ipcRenderer.invoke(COLLECTION_CH.list),
  image: (id) => ipcRenderer.invoke(COLLECTION_CH.image, id),
  remove: (id) => ipcRenderer.invoke(COLLECTION_CH.remove, id),
  setTags: (id, tags) => ipcRenderer.invoke(COLLECTION_CH.setTags, id, tags),
  copy: (text) => ipcRenderer.send(COLLECTION_CH.copy, text),
  exportItems: (ids) => ipcRenderer.invoke(COLLECTION_CH.exportItems, ids),
  onChanged: (cb) => {
    const handler = () => cb();
    ipcRenderer.on(COLLECTION_CH.changed, handler);
    return () => ipcRenderer.removeListener(COLLECTION_CH.changed, handler);
  },
};

contextBridge.exposeInMainWorld('collectionsApi', api);
