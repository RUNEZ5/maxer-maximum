import { app, BrowserWindow, ipcMain, safeStorage, clipboard } from "electron";
import { autoUpdater } from "electron-updater";
import { join } from "node:path";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { Api, TelegramClient } from "telegram";
import { StringSession } from "telegram/sessions";

type Channel = { id: string; title: string; username?: string; url: string; addedAt: number };
type Post = { id: string; channel: string; channelTitle: string; text: string; date: number; url: string };
type Settings = { apiId: number; encryptedApiHash?: string; apiHash?: string; encryptedSession?: string; encryptedAiKey?: string; aiProvider?: string; aiBaseUrl?: string; aiModel?: string; monitorEnabled?: boolean; channels: Channel[]; posts: Post[]; prepared?: PreparedItem[] };
let mainWindow: BrowserWindow | null = null;
let settings: Settings = { apiId: 0, apiHash: "", channels: [], posts: [], prepared: [] };
let prepared: PreparedItem[] = [];
let telegram: TelegramClient | null = null;
let pendingPhone = "";
let pendingPhoneCodeHash = "";
let pendingClient: TelegramClient | null = null;

const dataDir = () => app.getPath("userData");
const settingsPath = () => join(dataDir(), "maxer-settings.json");
async function saveSettings() {
  await mkdir(dataDir(), { recursive: true });
  await writeFile(settingsPath(), JSON.stringify(settings, null, 2), "utf8");
}
async function loadSettings() {
  try {
    settings = { ...settings, ...JSON.parse(await readFile(settingsPath(), "utf8")) };
    if (settings.aiProvider === "ollama") {
      settings.aiProvider = "gemini";
      settings.aiBaseUrl = "https://generativelanguage.googleapis.com/v1beta/openai";
      settings.aiModel = "gemini-2.5-flash";
    }
    prepared = settings.prepared || [];
  } catch { /* first launch */ }
}
function decryptApiHash(): string {
  if (settings.encryptedApiHash && safeStorage.isEncryptionAvailable()) {
    return safeStorage.decryptString(Buffer.from(settings.encryptedApiHash, "base64"));
  }
  return settings.apiHash || "";
}
function encryptApiHash(value: string): string {
  if (!safeStorage.isEncryptionAvailable()) throw new Error("Windows secure storage is unavailable. API Hash was not saved.");
  return safeStorage.encryptString(value).toString("base64");
}
function decryptSession(): string {
  if (!settings.encryptedSession || !safeStorage.isEncryptionAvailable()) return "";
  return safeStorage.decryptString(Buffer.from(settings.encryptedSession, "base64"));
}
function decryptAiKey(): string { if (!settings.encryptedAiKey || !safeStorage.isEncryptionAvailable()) return ""; return safeStorage.decryptString(Buffer.from(settings.encryptedAiKey, "base64")); }
function encryptAiKey(value: string): string { if (!safeStorage.isEncryptionAvailable()) throw new Error("Windows secure storage is unavailable. AI key was not saved."); return safeStorage.encryptString(value).toString("base64"); }
function encryptSession(session: string): string {
  if (!safeStorage.isEncryptionAvailable()) throw new Error("Windows secure storage is unavailable. Telegram session was not saved.");
  return safeStorage.encryptString(session).toString("base64");
}
async function createClient(session = "") {
  if (!settings.apiId || !decryptApiHash()) throw new Error("Сначала укажите Telegram API ID и API Hash.");
  const client = new TelegramClient(new StringSession(session), settings.apiId, decryptApiHash(), { connectionRetries: 5 });
  await client.connect();
  return client;
}
async function requireClient() {
  if (telegram?.connected) return telegram;
  const session = decryptSession();
  if (!session) throw new Error("Сначала подключите Telegram-аккаунт.");
  telegram = await createClient(session);
  if (!await telegram.isUserAuthorized()) {
    await telegram.disconnect();
    telegram = null;
    throw new Error("Сессия Telegram истекла. Подключитесь снова.");
  }
  return telegram;
}
function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1440, height: 920, minWidth: 1120, minHeight: 720,
    backgroundColor: "#f4f6f8", title: "MAXER MAXIMUM",
    webPreferences: { preload: join(__dirname, "../preload/index.js"), contextIsolation: true, nodeIntegration: false, sandbox: true }
  });
  if (process.env.ELECTRON_RENDERER_URL) void mainWindow.loadURL(process.env.ELECTRON_RENDERER_URL);
  else void mainWindow.loadFile(join(__dirname, "../renderer/index.html"));
}

ipcMain.handle("app:version", () => app.getVersion());
ipcMain.handle("updates:check", async () => { if (!app.isPackaged) return {available:false, message:"Обновления проверяются в установленной версии."}; const result=await autoUpdater.checkForUpdates(); return {available:Boolean(result?.updateInfo),version:result?.updateInfo.version}; });
ipcMain.handle("updates:download", async () => { await autoUpdater.downloadUpdate(); return {ok:true}; });
ipcMain.handle("updates:install", () => { autoUpdater.quitAndInstall(); });
ipcMain.handle("telegram:config-status", () => ({ configured: Boolean(settings.apiId && decryptApiHash()) }));
ipcMain.handle("telegram:status", async () => {
  try {
    const client = await requireClient();
    const me = await client.getMe() as any;
    return { connected: true, name: [me.firstName, me.lastName].filter(Boolean).join(" ") || me.username || "Telegram account", phone: me.phone || "" };
  } catch (error) { return { connected: false, error: error instanceof Error ? error.message : String(error) }; }
});
ipcMain.handle("telegram:save-api", async (_event, input: { apiId: string; apiHash: string }) => {
  const apiId = Number(input.apiId);
  const apiHash = String(input.apiHash || "").trim();
  if (!Number.isInteger(apiId) || apiId <= 0 || !apiHash) throw new Error("Введите корректные API ID и API Hash.");
  if (telegram) { await telegram.disconnect(); telegram = null; }
  settings.apiId = apiId; settings.encryptedApiHash = encryptApiHash(apiHash); settings.apiHash = undefined;
  settings.encryptedSession = undefined;
  await saveSettings();
  return { ok: true };
});
ipcMain.handle("telegram:send-code", async (_event, phone: string) => {
  if (pendingClient) { await pendingClient.disconnect(); pendingClient = null; }
  pendingClient = await createClient();
  pendingPhone = String(phone).trim();
  if (!pendingPhone.startsWith("+")) throw new Error("Укажите номер телефона в международном формате, например +49123456789.");
  const result = await pendingClient.sendCode({ apiId: settings.apiId, apiHash: decryptApiHash() }, pendingPhone);
  pendingPhoneCodeHash = result.phoneCodeHash;
  return { ok: true };
});
ipcMain.handle("telegram:sign-in-code", async (_event, code: string) => {
  if (!pendingClient || !pendingPhoneCodeHash) throw new Error("Сначала запросите код Telegram.");
  try {
    await pendingClient.invoke(new Api.auth.SignIn({ phoneNumber: pendingPhone, phoneCodeHash: pendingPhoneCodeHash, phoneCode: String(code).trim() }));
    settings.encryptedSession = encryptSession((pendingClient.session as StringSession).save());
    await saveSettings();
    telegram = pendingClient; pendingClient = null; pendingPhoneCodeHash = "";
    const me = await telegram.getMe() as any;
    return { ok: true, name: [me.firstName, me.lastName].filter(Boolean).join(" ") || me.username || "Telegram account" };
  } catch (error) {
    if ((error as any)?.errorMessage === "SESSION_PASSWORD_NEEDED") return { passwordRequired: true };
    throw new Error(error instanceof Error ? error.message : String(error));
  }
});
ipcMain.handle("telegram:sign-in-password", async (_event, password: string) => {
  if (!pendingClient) throw new Error("Сессия авторизации не найдена. Запросите код повторно.");
  await pendingClient.signInWithPassword({ apiId: settings.apiId, apiHash: decryptApiHash() }, { password: async () => String(password), onError: async (error) => { throw error; } });
  settings.encryptedSession = encryptSession((pendingClient.session as StringSession).save());
  await saveSettings();
  telegram = pendingClient; pendingClient = null; pendingPhoneCodeHash = "";
  const me = await telegram.getMe() as any;
  return { ok: true, name: [me.firstName, me.lastName].filter(Boolean).join(" ") || me.username || "Telegram account" };
});
ipcMain.handle("telegram:disconnect", async () => {
  if (monitorTimer) clearInterval(monitorTimer); monitorTimer = null; settings.monitorEnabled = false;
  if (telegram) { await telegram.disconnect(); telegram = null; }
  if (pendingClient) { await pendingClient.disconnect(); pendingClient = null; }
  settings.encryptedSession = undefined; await saveSettings(); return { ok: true };
});
ipcMain.handle("channels:list", () => settings.channels);
ipcMain.handle("channels:add", async (_event, rawUrl: string) => {
  const url = String(rawUrl).trim();
  if (!/^https?:\/\/(t\.me|telegram\.me)\//i.test(url) && !/^@?[a-zA-Z0-9_]{5,}$/.test(url)) throw new Error("Добавьте ссылку t.me/... или публичный @username канала.");
  const client = await requireClient();
  const clean = url.replace(/^https?:\/\/(t\.me|telegram\.me)\//i, "").split("?")[0];
  const usernameInput = clean.startsWith("@") ? clean.slice(1) : clean.split("/").filter(Boolean)[0];
  if (!usernameInput || usernameInput.startsWith("+")) throw new Error("Пока поддерживаются публичные каналы по ссылке t.me/username. Приватные invite-ссылки пока не поддерживаются.");
  const entity = await client.getEntity(usernameInput);
  const item = entity as any;
  const username = item.username || usernameInput;
  const id = String(item.id);
  if (settings.channels.some(c => c.id === id)) throw new Error("Этот канал уже добавлен.");
  const channel: Channel = { id, title: item.title || username, username, url: "https://t.me/" + username, addedAt: Date.now() };
  settings.channels.push(channel); await saveSettings(); return channel;
});
ipcMain.handle("channels:remove", async (_event, id: string) => {
  settings.channels = settings.channels.filter(c => c.id !== String(id)); await saveSettings(); return settings.channels;
});
ipcMain.handle("posts:list", () => settings.posts);
ipcMain.handle("posts:sync", async () => {
  const client = await requireClient();
  const added: Post[] = [];
  for (const channel of settings.channels) {
    const entity = await client.getEntity(channel.username || channel.id);
    for await (const message of client.iterMessages(entity, { limit: 30 })) {
      const m = message as any;
      const body = String(m.message || "").trim();
      if (!body) continue;
      const postId = channel.id + ":" + String(m.id);
      if (settings.posts.some(p => p.id === postId)) continue;
      added.push({ id: postId, channel: channel.id, channelTitle: channel.title, text: body, date: m.date instanceof Date ? m.date.getTime() : Number(m.date || 0) * 1000, url: channel.username ? "https://t.me/" + channel.username + "/" + m.id : channel.url });
    }
  }
  settings.posts = [...added, ...settings.posts].sort((a,b) => b.date-a.date).slice(0, 500);
  await saveSettings();
  return { added: added.length, posts: settings.posts };
});


type PreparedItem = { id: string; sourceIds: string[]; title: string; imageQuery?: string; region?: string; text: string; imageUrl?: string; imagePage?: string; imageLicense?: string; status: "ready" | "review"; reason?: string; createdAt: number };
async function callAi(system: string, user: string): Promise<string> {
  const provider = settings.aiProvider || "gemini";
  const key = decryptAiKey();
  if (!key) throw new Error("Для выбранного облачного AI-провайдера нужен API-ключ.");
  const defaults: Record<string, { base: string; model: string }> = {
    openai: { base: "https://api.openai.com/v1", model: "gpt-4o-mini" },
    gemini: { base: "https://generativelanguage.googleapis.com/v1beta/openai", model: "gemini-2.5-flash" },
    groq: { base: "https://api.groq.com/openai/v1", model: "openai/gpt-oss-20b" },
  };
  const preset = defaults[provider] || defaults.openai;
  const base = (settings.aiBaseUrl || preset.base).replace(/\/$/, "");
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  headers.Authorization = "Bearer " + key;
  let response: Response;
  try {
    response = await fetch(base + "/chat/completions", { method:"POST", headers, body:JSON.stringify({ model:settings.aiModel || preset.model, temperature:0.2, messages:[{role:"system",content:system},{role:"user",content:user}] }) });
  } catch (error) { throw error; }
  if (!response.ok) throw new Error("AI API (" + provider + "): " + response.status + " " + (await response.text()).slice(0,300));
  const data = await response.json() as any;
  return String(data.choices?.[0]?.message?.content || "").trim();
}
function similarity(a:string,b:string):number {
  const words=(v:string)=>new Set(v.toLowerCase().replace(/https?:\/\/\S+/g," ").replace(/[^\p{L}\p{N} ]/gu," ").split(/\s+/).filter(w=>w.length>2));
  const x=words(a), y=words(b); if(!x.size||!y.size)return 0;
  let same=0; for(const w of x)if(y.has(w))same++;
  return same/(x.size+y.size-same);
}
function imageTerms(value:string):string[] {
  return value.toLowerCase().replace(/https?:\\/\\/\\S+/g," ").replace(/[^\\p{L}\\p{N} ]/gu," ").split(/\\s+/).filter(w=>w.length>2);
}
async function findImage(query:string, region=""):Promise<any|null> {
  const cleanQuery=String(query||"").trim();
  const cleanRegion=String(region||"").trim();
  const searches=[cleanRegion ? cleanQuery+" "+cleanRegion : cleanQuery, cleanQuery];
  let lastError="";
  for (const search of [...new Set(searches)].filter(Boolean)) {
    const url="https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrsearch="+encodeURIComponent(search)+"&gsrnamespace=6&gsrlimit=25&prop=imageinfo&iiprop=url|extmetadata|mime&iiurlwidth=1200&format=json&origin=*";
    const r=await fetch(url,{headers:{"User-Agent":"MAXER-MAXIMUM/1.0 (news research app; image search)"}});
    if(!r.ok){lastError="Wikimedia Commons вернул HTTP "+r.status+".";continue;}
    const data=await r.json() as any;
    if(data.error){lastError="Wikimedia Commons: "+String(data.error.info||data.error.code||"ошибка API");continue;}
    const pages=Object.values(data.query?.pages||{}) as any[];
    const terms=imageTerms(cleanQuery+" "+cleanRegion);
    const candidates=pages.filter(v=>v.imageinfo?.[0]?.thumburl && v.imageinfo?.[0]?.mime!=="image/svg+xml" && !/logo|icon|flag|map|coat of arms|герб|флаг/i.test(v.title||""));
    const ranked=candidates.map(p=>{
      const titleTerms=new Set(imageTerms(String(p.title||"").replace(/^File:/i,"")));
      const hits=terms.filter(t=>titleTerms.has(t)).length;
      return {p,score:terms.length?hits/terms.length:0};
    }).sort((a,b)=>b.score-a.score);
    const best=ranked[0];
    if(!best || (terms.length>0 && best.score<0.12)) continue;
    const p=best.p, info=p.imageinfo[0], meta=info.extmetadata||{};
    return {imageUrl:info.thumburl,imagePage:info.descriptionurl,imageLicense:String(meta.LicenseShortName?.value||meta.UsageTerms?.value||"Проверьте лицензию"),title:p.title};
  }
  if(lastError) throw new Error(lastError);
  return null;
}
ipcMain.handle("ai:save-config", async (_e,input:{provider:string;apiKey:string;baseUrl:string;model:string}) => {
  const provider = String(input.provider || "gemini");
  if (!["openai","gemini","groq"].includes(provider)) throw new Error("Неизвестный AI-провайдер.");
  const apiKey = String(input.apiKey || "").trim();
  if (!apiKey) throw new Error("Введите API-ключ выбранного провайдера.");
  settings.aiProvider = provider;
  settings.encryptedAiKey = encryptAiKey(apiKey);
  const defaults: Record<string, { base: string; model: string }> = {
    openai: { base: "https://api.openai.com/v1", model: "gpt-4o-mini" },
    gemini: { base: "https://generativelanguage.googleapis.com/v1beta/openai", model: "gemini-2.5-flash" },
    groq: { base: "https://api.groq.com/openai/v1", model: "openai/gpt-oss-20b" },
  };
  const preset = defaults[provider];
  settings.aiBaseUrl = String(input.baseUrl || preset.base).trim();
  settings.aiModel = String(input.model || preset.model).trim();
  await saveSettings(); return {ok:true};
});
ipcMain.handle("ai:config-status",()=> {
  const provider = settings.aiProvider || "gemini";
  const defaults: Record<string, { base: string; model: string }> = {
    openai: { base: "https://api.openai.com/v1", model: "gpt-4o-mini" },
    gemini: { base: "https://generativelanguage.googleapis.com/v1beta/openai", model: "gemini-2.5-flash" },
    groq: { base: "https://api.groq.com/openai/v1", model: "openai/gpt-oss-20b" },
  };
  const preset = defaults[provider] || defaults.openai;
  return {configured:Boolean(decryptAiKey()),provider,baseUrl:settings.aiBaseUrl||preset.base,model:settings.aiModel||preset.model};
});
async function processPostBatch(batch: Post[]): Promise<PreparedItem[]> {
  const output: PreparedItem[] = [];
  for (const post of batch) {
    if (prepared.some(item => item.sourceIds.includes(post.id))) continue;
    const cleaned = post.text.replace(/https?:\/\/\S+/g, "").trim();
    if (cleaned.length < 50) continue;
    const raw = await callAi(
      "Ты редактор новостной ленты. Оцени текст. Исключи политические материалы, ненормативную лексику, рекламу, личные мнения, эмоциональные оценки и неподтверждённые утверждения. Не исключай нейтральные новости о государственных решениях, если они не являются политической агитацией. Если материал проходит, перепиши на русском деловым информационным стилем, кратко и без воды. Сохраняй только факты исходника, ничего не выдумывай. Для изображения подбирай фотографию по сути события: сначала конкретное событие/объект, затем тематически близкий сюжет. imageQuery — 3-6 конкретных поисковых слов НА АНГЛИЙСКОМ (например: derelict apartment building emergency housing). region — страна или регион, прямо упомянутые в посте; если упоминаются Путин, Кремль, российские власти или Россия, укажи Russia. Не угадывай регион, если его нельзя определить. Верни строго JSON: {\\"keep\\":boolean,\\"reason\\":string,\\"title\\":string,\\"text\\":string,\\"imageQuery\\":string,\\"region\\":string}.",
      cleaned);
    let parsed: any;
    try {
      const json = raw.replace(/^\`\`\`json\s*/, "").replace(/\`\`\`$/, "");
      parsed = JSON.parse(json);
    } catch { continue; }
    if (!parsed.keep || !parsed.text || !parsed.title) continue;
    const duplicate = output.find(item => similarity(item.title + " " + item.text, parsed.title + " " + parsed.text) >= 0.58)
      || prepared.find(item => similarity(item.title + " " + item.text, parsed.title + " " + parsed.text) >= 0.58);
    if (duplicate) {
      if ("sourceIds" in duplicate && !duplicate.sourceIds.includes(post.id)) duplicate.sourceIds.push(post.id);
      continue;
    }
    output.push({ id: post.id, sourceIds: [post.id], title: String(parsed.title), imageQuery: String(parsed.imageQuery || parsed.title), region: String(parsed.region || ""), text: String(parsed.text), status: "ready", createdAt: Date.now() });
  }
  for (const item of output) {
    try {
      const image = await findImage(item.imageQuery || item.title, item.region || "") || await findImage(item.title, item.region || "");
      if (image) Object.assign(item, image);
      else { item.status = "review"; item.reason = "Подходящее изображение не найдено в Wikimedia Commons."; }
    } catch (error) {
      item.status = "review";
      item.reason = "Ошибка поиска изображения: " + (error instanceof Error ? error.message : String(error));
    }
  }
  return output;
}
let monitorTimer: NodeJS.Timeout | null = null;
let monitorBusy = false;
let monitorLastCheck = 0;
function emitMonitorStatus(extra: Record<string, unknown> = {}) {
  mainWindow?.webContents.send("monitor:status", { running: Boolean(monitorTimer), lastCheck: monitorLastCheck, ...extra });
}
async function pollMonitor() {
  if (monitorBusy || !monitorTimer) return;
  monitorBusy = true;
  try {
    const client = await requireClient();
    const added: Post[] = [];
    for (const channel of settings.channels) {
      const entity = await client.getEntity(channel.username || channel.id);
      for await (const message of client.iterMessages(entity, { limit: 50 })) {
        const msg = message as any;
        const body = String(msg.message || "").trim();
        if (!body) continue;
        const id = channel.id + ":" + String(msg.id);
        if (settings.posts.some(post => post.id === id) || added.some(post => post.id === id)) continue;
        added.push({ id, channel: channel.id, channelTitle: channel.title, text: body, date: msg.date instanceof Date ? msg.date.getTime() : Number(msg.date || 0) * 1000, url: channel.username ? "https://t.me/" + channel.username + "/" + msg.id : channel.url });
      }
    }
    if (added.length) {
      settings.posts = [...added, ...settings.posts].sort((a, b) => b.date - a.date).slice(0, 1000);
      await saveSettings();
      const fresh = await processPostBatch(added.sort((a, b) => a.date - b.date));
      if (fresh.length) {
        prepared = [...fresh.reverse(), ...prepared].slice(0, 500);
        settings.prepared = prepared;
        await saveSettings();
      }
    }
    monitorLastCheck = Date.now();
    emitMonitorStatus({ newPosts: added.length, prepared: prepared.length });
    mainWindow?.webContents.send("posts:changed", settings.posts);
    mainWindow?.webContents.send("prepared:changed", prepared);
  } catch (error) {
    emitMonitorStatus({ error: error instanceof Error ? error.message : String(error) });
  } finally {
    monitorBusy = false;
  }
}
ipcMain.handle("monitor:status", () => ({ running: Boolean(monitorTimer), lastCheck: monitorLastCheck }));
ipcMain.handle("monitor:start", async () => {
  if (!settings.channels.length) throw new Error("Сначала добавьте Telegram-каналы.");
  if (!decryptAiKey()) throw new Error("Сначала настройте AI API в разделе «Настройки».");
  await requireClient();
  if (!monitorTimer) {
    settings.monitorEnabled = true;
    await saveSettings();
    monitorTimer = setInterval(() => { void pollMonitor(); }, 30_000);
    emitMonitorStatus();
    void pollMonitor();
  }
  return { running: true, intervalSeconds: 30 };
});
ipcMain.handle("monitor:stop", async () => {
  if (monitorTimer) clearInterval(monitorTimer);
  monitorTimer = null;
  settings.monitorEnabled = false;
  await saveSettings();
  emitMonitorStatus();
  return { running: false };
});
ipcMain.handle("posts:prepare", async () => {
  if (!settings.posts.length) throw new Error("Сначала соберите публикации из Telegram.");
  const output = await processPostBatch(settings.posts.slice(0, 100));
  prepared = [...output, ...prepared].slice(0, 500);
  settings.prepared = prepared;
  await saveSettings();
  return { items: prepared, processed: Math.min(settings.posts.length, 100) };
});
ipcMain.handle("prepared:list",()=>prepared);
ipcMain.handle("prepared:remove",async(_e,id:string)=>{prepared=prepared.filter(x=>x.id!==id);settings.prepared=prepared;await saveSettings();return prepared;});
ipcMain.handle("prepared:copy-text",(_e,id:string)=>{const item=prepared.find(x=>x.id===id);if(!item)throw new Error("Материал не найден.");const value=item.title+"\n\n"+item.text;clipboard.writeText(value);return value;});

app.whenReady().then(async () => {
  await loadSettings();
  createWindow();
  if (settings.monitorEnabled && settings.channels.length && decryptAiKey()) {
    try {
      await requireClient();
      monitorTimer = setInterval(() => { void pollMonitor(); }, 30_000);
      emitMonitorStatus();
      void pollMonitor();
    } catch (error) { emitMonitorStatus({ error: error instanceof Error ? error.message : String(error) }); }
  }
  app.on("activate", () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
});
app.on("before-quit", () => { if (monitorTimer) clearInterval(monitorTimer); if (telegram) void telegram.disconnect(); if (pendingClient) void pendingClient.disconnect(); });
app.on("window-all-closed", () => { if (process.platform !== "darwin") app.quit(); });