import { app, BrowserWindow, ipcMain, safeStorage } from "electron";
import { join } from "node:path";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { Api, TelegramClient } from "telegram";
import { StringSession } from "telegram/sessions";

type Channel = { id: string; title: string; username?: string; url: string; addedAt: number };
type Post = { id: string; channel: string; channelTitle: string; text: string; date: number; url: string };
type Settings = { apiId: number; encryptedApiHash?: string; apiHash?: string; encryptedSession?: string; channels: Channel[]; posts: Post[] };
let mainWindow: BrowserWindow | null = null;
let settings: Settings = { apiId: 0, apiHash: "", channels: [], posts: [] };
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

app.whenReady().then(async () => {
  await loadSettings();
  createWindow();
  app.on("activate", () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
});
app.on("before-quit", () => { if (telegram) void telegram.disconnect(); if (pendingClient) void pendingClient.disconnect(); });
app.on("window-all-closed", () => { if (process.platform !== "darwin") app.quit(); });