import { contextBridge, ipcRenderer } from "electron";

contextBridge.exposeInMainWorld("maxer", {
  getVersion: () => ipcRenderer.invoke("app:version"),
  telegramStatus: () => ipcRenderer.invoke("telegram:status"),\n  telegramConfigStatus: () => ipcRenderer.invoke("telegram:config-status"),
  saveTelegramApi: (input: { apiId: string; apiHash: string }) => ipcRenderer.invoke("telegram:save-api", input),
  sendTelegramCode: (phone: string) => ipcRenderer.invoke("telegram:send-code", phone),
  signInTelegramCode: (code: string) => ipcRenderer.invoke("telegram:sign-in-code", code),
  signInTelegramPassword: (password: string) => ipcRenderer.invoke("telegram:sign-in-password", password),
  disconnectTelegram: () => ipcRenderer.invoke("telegram:disconnect"),
  listChannels: () => ipcRenderer.invoke("channels:list"),
  addChannel: (url: string) => ipcRenderer.invoke("channels:add", url),
  removeChannel: (id: string) => ipcRenderer.invoke("channels:remove", id),
  listPosts: () => ipcRenderer.invoke("posts:list"),
  syncPosts: () => ipcRenderer.invoke("posts:sync")
});

export {};