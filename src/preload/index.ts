import { contextBridge, ipcRenderer } from "electron";

contextBridge.exposeInMainWorld("maxer", {
  getVersion: () => ipcRenderer.invoke("app:version"),
  checkUpdates: () => ipcRenderer.invoke("updates:check"),
  downloadUpdate: () => ipcRenderer.invoke("updates:download"),
  installUpdate: () => ipcRenderer.invoke("updates:install"),
  onUpdateAvailable: (callback: (version:string)=>void) => ipcRenderer.on("updates:available", (_event, version) => callback(version)),
  onUpdateDownloaded: (callback: (version:string)=>void) => ipcRenderer.on("updates:downloaded", (_event, version) => callback(version)),
  telegramStatus: () => ipcRenderer.invoke("telegram:status"),
  telegramConfigStatus: () => ipcRenderer.invoke("telegram:config-status"),
  saveTelegramApi: (input: { apiId: string; apiHash: string }) => ipcRenderer.invoke("telegram:save-api", input),
  sendTelegramCode: (phone: string) => ipcRenderer.invoke("telegram:send-code", phone),
  signInTelegramCode: (code: string) => ipcRenderer.invoke("telegram:sign-in-code", code),
  signInTelegramPassword: (password: string) => ipcRenderer.invoke("telegram:sign-in-password", password),
  disconnectTelegram: () => ipcRenderer.invoke("telegram:disconnect"),
  listChannels: () => ipcRenderer.invoke("channels:list"),
  addChannel: (url: string) => ipcRenderer.invoke("channels:add", url),
  removeChannel: (id: string) => ipcRenderer.invoke("channels:remove", id),
  listPosts: () => ipcRenderer.invoke("posts:list"),
  syncPosts: () => ipcRenderer.invoke("posts:sync"),
  startMonitor: () => ipcRenderer.invoke("monitor:start"),
  stopMonitor: () => ipcRenderer.invoke("monitor:stop"),
  monitorStatus: () => ipcRenderer.invoke("monitor:status"),
  onMonitorStatus: (callback: (status: {running:boolean;lastCheck:number;newPosts?:number;error?:string}) => void) => ipcRenderer.on("monitor:status", (_event, status) => callback(status)),
  onPostsChanged: (callback: (posts: any[]) => void) => ipcRenderer.on("posts:changed", (_event, posts) => callback(posts)),
  onPreparedChanged: (callback: (items: any[]) => void) => ipcRenderer.on("prepared:changed", (_event, items) => callback(items)),
  saveAiConfig: (input: {provider:string;apiKey:string;baseUrl:string;model:string}) => ipcRenderer.invoke("ai:save-config", input),
  aiConfigStatus: (): Promise<{configured:boolean;provider:string;baseUrl:string;model:string}> => ipcRenderer.invoke("ai:config-status"),
  preparePosts: () => ipcRenderer.invoke("posts:prepare"),
  listPrepared: () => ipcRenderer.invoke("prepared:list"),
  removePrepared: (id:string) => ipcRenderer.invoke("prepared:remove", id),
  copyPreparedText: (id:string) => ipcRenderer.invoke("prepared:copy-text", id)
});

export {};