import { contextBridge, ipcRenderer } from "electron";

contextBridge.exposeInMainWorld("maxer", {
  getVersion: () => ipcRenderer.invoke("app:version")
});

export {};