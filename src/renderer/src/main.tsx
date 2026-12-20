import React from "react";
import { createRoot } from "react-dom/client";
import { Activity, Radio, FileText, Image, Settings, Rss, Plus, RefreshCw, Trash2, ShieldCheck, Sparkles, Copy, ExternalLink, X } from "lucide-react";
import "./style.css";

declare global {
  interface Window {
    maxer: {
      getVersion(): Promise<string>;      checkUpdates():Promise<{available:boolean;version?:string;message?:string}>;
      downloadUpdate():Promise<{ok:boolean}>;
      installUpdate():Promise<void>;
      onUpdateAvailable(callback:(version:string)=>void):void;
      onUpdateDownloaded(callback:(version:string)=>void):void;
      telegramStatus(): Promise<{connected:boolean;name?:string;phone?:string;error?:string}>;
      telegramConfigStatus(): Promise<{configured:boolean}>;
      saveTelegramApi(input:{apiId:string;apiHash:string}):Promise<{ok:boolean}>;
      sendTelegramCode(phone:string):Promise<{ok:boolean}>;
      signInTelegramCode(code:string):Promise<{ok?:boolean;name?:string;passwordRequired?:boolean}>;
      signInTelegramPassword(password:string):Promise<{ok:boolean;name:string}>;
      disconnectTelegram():Promise<{ok:boolean}>;
      listChannels():Promise<Channel[]>;
      addChannel(url:string):Promise<Channel>;
      removeChannel(id:string):Promise<Channel[]>;
      listPosts():Promise<Post[]>;
      syncPosts():Promise<{added:number;posts:Post[]}>;
      startMonitor():Promise<{running:boolean;intervalSeconds:number}>;
      stopMonitor():Promise<{running:boolean}>;
      monitorStatus():Promise<{running:boolean;lastCheck:number}>;
      onMonitorStatus(callback:(status:{running:boolean;lastCheck:number;newPosts?:number;error?:string})=>void):void;
      onPostsChanged(callback:(posts:Post[])=>void):void;
      onPreparedChanged(callback:(items:PreparedItem[])=>void):void;
      saveAiConfig(input:{provider:string;apiKey:string;baseUrl:string;model:string}):Promise<{ok:boolean}>;
      aiConfigStatus():Promise<{configured:boolean;provider:string;baseUrl:string;model:string}>;
      preparePosts():Promise<{items:PreparedItem[];processed:number}>;
      listPrepared():Promise<PreparedItem[]>;
      removePrepared(id:string):Promise<PreparedItem[]>;
      copyPreparedText(id:string):Promise<string>;
    };
  }
}
type Channel = {id:string;title:string;username?:string;url:string;addedAt:number};
type Post = {id:string;channel:string;channelTitle:string;text:string;date:number;url:string};
type Status = {connected:boolean;name?:string;phone?:string;error?:string};
type PreparedItem = {id:string;sourceIds:string[];title:string;text:string;imageUrl?:string;imagePage?:string;imageLicense?:string;status:"ready"|"review";reason?:string;createdAt:number};
function App() {
  const [section,setSection]=React.useState("Обзор");
  const [status,setStatus]=React.useState<Status>({connected:false});
  const [channels,setChannels]=React.useState<Channel[]>([]);
  const [posts,setPosts]=React.useState<Post[]>([]);
  const [prepared,setPrepared]=React.useState<PreparedItem[]>([]);
  const [aiProvider,setAiProvider]=React.useState("gemini");
  const [aiKey,setAiKey]=React.useState("");
  const [aiBase,setAiBase]=React.useState("https://generativelanguage.googleapis.com/v1beta/openai");
  const [aiModel,setAiModel]=React.useState("gemini-2.5-flash");
  const [aiConfigured,setAiConfigured]=React.useState(false);
  const [monitorRunning,setMonitorRunning]=React.useState(false);
  const [monitorInfo,setMonitorInfo]=React.useState("Мониторинг остановлен.");
  const [updateState,setUpdateState]=React.useState("Проверка обновлений доступна вручную.");
  const [apiId,setApiId]=React.useState("");
  const [apiHash,setApiHash]=React.useState("");
  const [phone,setPhone]=React.useState("");
  const [code,setCode]=React.useState("");
  const [password,setPassword]=React.useState("");
  const [channelUrl,setChannelUrl]=React.useState("");
  const [stage,setStage]=React.useState<"credentials"|"phone"|"code"|"password">("credentials");
  const [busy,setBusy]=React.useState(false);
  const [message,setMessage]=React.useState("");
  const [error,setError]=React.useState("");
  const nav=[{label:"Обзор",icon:Activity},{label:"Источники",icon:Radio},{label:"Публикации",icon:FileText},{label:"Материалы",icon:Image},{label:"Настройки",icon:Settings}];
  const refresh=async()=>{const [s,c,p]=await Promise.all([window.maxer.telegramStatus(),window.maxer.listChannels(),window.maxer.listPosts()]);setStatus(s);setChannels(c);setPosts(p);};
  React.useEffect(()=>{void refresh();void window.maxer.listPrepared().then(setPrepared);void window.maxer.monitorStatus().then(v=>setMonitorRunning(v.running));window.maxer.onMonitorStatus(v=>{setMonitorRunning(v.running);setMonitorInfo(v.error?"Ошибка мониторинга: "+v.error:(v.newPosts? "Найдено новых постов: "+v.newPosts : v.running?"Мониторинг активен. Проверка каждые 30 секунд.":"Мониторинг остановлен."));});window.maxer.onPostsChanged(setPosts);window.maxer.onPreparedChanged(setPrepared);void window.maxer.aiConfigStatus().then(v=>{setAiConfigured(v.configured);setAiProvider(v.provider);setAiBase(v.baseUrl);setAiModel(v.model);});void window.maxer.telegramConfigStatus().then(v=>{if(v.configured)setStage("phone");});},[]);
  const run=async(fn:()=>Promise<any>,success?:string)=>{setBusy(true);setError("");setMessage("");try{const result=await fn();if(success)setMessage(success);return result;}catch(e){setError(e instanceof Error?e.message:String(e));return null;}finally{setBusy(false);}};
  const saveApi=async()=>{const r=await run(()=>window.maxer.saveTelegramApi({apiId,apiHash}),"API-данные сохранены локально.");if(r)setStage("phone");};
  const requestCode=async()=>{const r=await run(()=>window.maxer.sendTelegramCode(phone),"Код отправлен в Telegram.");if(r)setStage("code");};
  const submitCode=async()=>{const r=await run(()=>window.maxer.signInTelegramCode(code));if(r?.passwordRequired)setStage("password");else if(r?.ok){setMessage("Telegram подключён: "+r.name);await refresh();}};
  const submitPassword=async()=>{const r=await run(()=>window.maxer.signInTelegramPassword(password));if(r?.ok){setMessage("Telegram подключён: "+r.name);await refresh();}};
  const addChannel=async()=>{const r=await run(()=>window.maxer.addChannel(channelUrl),"Канал добавлен.");if(r){setChannelUrl("");await refresh();}};
  const sync=async()=>{const r=await run(()=>window.maxer.syncPosts(),"Синхронизация завершена. Новых публикаций: "+(0));if(r){setMessage("Синхронизация завершена. Новых публикаций: "+r.added);await refresh();}};
  const disconnect=async()=>{await run(()=>window.maxer.disconnectTelegram(),"Telegram отключён.");await refresh();};
  React.useEffect(()=>{window.maxer.onUpdateAvailable(v=>setUpdateState("Доступна версия "+v));window.maxer.onUpdateDownloaded(v=>setUpdateState("Версия "+v+" загружена. Перезапустите приложение."));},[]);
  const checkUpdates=async()=>{const r=await run(()=>window.maxer.checkUpdates());if(r)setUpdateState(r.available?"Доступна версия "+r.version:(r.message||"Обновлений нет."));};
  const saveAi=async()=>{const r=await run(()=>window.maxer.saveAiConfig({provider:aiProvider,apiKey:aiKey,baseUrl:aiBase,model:aiModel}),"AI API настройки сохранены.");if(r){setAiConfigured(true);setAiKey("");}};
  const startMonitor=async()=>{const r=await run(()=>window.maxer.startMonitor());if(r){setMonitorRunning(true);setMessage("Мониторинг запущен. Новые публикации будут обрабатываться автоматически.");}};
  const stopMonitor=async()=>{const r=await run(()=>window.maxer.stopMonitor());if(r){setMonitorRunning(false);setMonitorInfo("Мониторинг остановлен.");setMessage("Мониторинг остановлен.");}};
  const copyPrepared=async(id:string)=>{const text=await window.maxer.copyPreparedText(id);await navigator.clipboard.writeText(text);setMessage("Текст скопирован.");};
  return <div className="shell">
    <aside className="sidebar"><div className="brand"><div className="brand-mark">M</div><div><b>MAXER</b><span>MAXIMUM</span></div></div><div className="workspace-label">РАБОЧЕЕ ПРОСТРАНСТВО</div>{nav.map(({label,icon:Icon})=><button key={label} className={section===label?"nav active":"nav"} onClick={()=>setSection(label)}><Icon size={18}/>{label}</button>)}<div className="side-bottom"><span className={status.connected?"status-dot":"status-dot off"}/>{status.connected?"Telegram подключён":"Ожидание подключения"}</div></aside>
    <main className="main"><header><div><span className="eyebrow">TELEGRAM NEWS WORKSPACE</span><h1>{section}</h1></div><div className="header-chip"><span className={status.connected?"status-dot":"status-dot off"}/>{status.connected?"Подключено: "+status.name:"Telegram не подключён"}</div></header>
      {message&&<div className="notice success">{message}</div>}{error&&<div className="notice error">{error}</div>}
      {section==="Обзор"&&<><section className="welcome"><div><span className="eyebrow light">КОНТЕНТ-ПОТОК</span><h2>Новости без шума.</h2><p>Собирайте публикации из Telegram-каналов, очищайте их от лишнего и готовьте аккуратные материалы.</p></div><div className="welcome-icon"><Rss size={46}/></div></section><div className="stats"><article><span>Источники</span><strong>{channels.length}</strong><small>Telegram-каналов</small></article><article><span>Получено публикаций</span><strong>{posts.length}</strong><small>В локальной базе</small></article><article><span>Статус</span><strong className="status-word">{status.connected?"Online":"Offline"}</strong><small>{status.connected?status.name:"Нужно подключить аккаунт"}</small></article></div><section className="panel"><div className="panel-head"><div><h3>Начало работы</h3><p>Сначала подключите Telegram API, затем добавьте каналы.</p></div><span className="step">01 / 03</span></div><div className="steps"><div><b>01</b><strong>Подключите Telegram API</strong><span>API ID, API Hash и вход в аккаунт</span></div><div><b>02</b><strong>Добавьте каналы</strong><span>Публичные каналы и доступные вам источники</span></div><div><b>03</b><strong>Получите публикации</strong><span>Последние 30 постов из каждого источника</span></div></div><button className="primary" onClick={()=>setSection("Настройки")}>Настроить Telegram</button></section></>}
      {section==="Настройки"&&<section className="panel"><div className="panel-head"><div><h3>Подключение Telegram MTProto</h3><p>Используются API ID и API Hash с my.telegram.org. Bot API не используется.</p></div><ShieldCheck color="#6a9c83"/></div><div className="security-note">Данные и сессия сохраняются в профиле Windows. Сессия шифруется системным защищённым хранилищем.</div>{status.connected?<><div className="connected-card"><span className="status-dot"/>Аккаунт подключён: <b>{status.name}</b></div><button className="secondary" disabled={busy} onClick={disconnect}>Отключить аккаунт</button></>:<><label>API ID</label><input value={apiId} onChange={e=>setApiId(e.target.value)} placeholder="Например, 12345678"/><label>API Hash</label><input value={apiHash} onChange={e=>setApiHash(e.target.value)} placeholder="Ваш API Hash" type="password"/>{stage==="credentials"&&<button className="primary" disabled={busy} onClick={saveApi}>Сохранить API-данные</button>}{stage!=="credentials"&&<><label>Номер телефона</label><input value={phone} onChange={e=>setPhone(e.target.value)} placeholder="+49..."/>{stage==="phone"&&<button className="primary" disabled={busy} onClick={requestCode}>Получить код Telegram</button>}</>}{stage==="code"&&<><label>Код из Telegram</label><input value={code} onChange={e=>setCode(e.target.value)} placeholder="Код подтверждения"/><button className="primary" disabled={busy} onClick={submitCode}>Подтвердить код</button></>}{stage==="password"&&<><label>Пароль двухэтапной проверки</label><input value={password} onChange={e=>setPassword(e.target.value)} type="password" placeholder="Пароль Telegram"/><button className="primary" disabled={busy} onClick={submitPassword}>Подтвердить пароль</button></>}</>}<div className="security-note" style={{marginTop:28}}>AI-редактура и фильтрация. Ключ хранится в зашифрованном хранилище Windows.</div><label>AI-провайдер</label><select value={aiProvider} onChange={e=>{const v=e.target.value;setAiProvider(v);if(v==="gemini"){setAiBase("https://generativelanguage.googleapis.com/v1beta/openai");setAiModel("gemini-2.5-flash");}else if(v==="groq"){setAiBase("https://api.groq.com/openai/v1");setAiModel("openai/gpt-oss-20b");}else{setAiBase("https://api.openai.com/v1");setAiModel("gpt-4o-mini");}}}><option value="gemini">Google Gemini API</option><option value="groq">Groq API</option><option value="openai">OpenAI API (платный)</option></select><label>API Key</label><input value={aiKey} onChange={e=>setAiKey(e.target.value)} placeholder={aiConfigured?"Ключ сохранён — введите новый для замены":"Введите API-ключ"} type="password"/><label>Совместимый API endpoint</label><input value={aiBase} onChange={e=>setAiBase(e.target.value)} placeholder="URL API endpoint"/><label>Модель</label><input value={aiModel} onChange={e=>setAiModel(e.target.value)} placeholder="Название модели"/><button className="primary" disabled={busy||!aiKey.trim()} onClick={saveAi}>Сохранить AI-настройки</button><div className="security-note" style={{marginTop:28}}>Обновления приложения</div><p className="muted">{updateState}</p><div className="prepared-actions"><button className="secondary" disabled={busy} onClick={checkUpdates}>Проверить обновления</button><button className="secondary" onClick={()=>void run(()=>window.maxer.downloadUpdate(),"Загрузка обновления началась.")}>Скачать</button><button className="primary" onClick={()=>void window.maxer.installUpdate()}>Перезапустить и установить</button></div></section>}
      {section==="Источники"&&<section className="panel"><div className="panel-head"><div><h3>Telegram-каналы</h3><p>Добавляйте публичные ссылки или username каналов, доступных вашему аккаунту.</p></div><Radio color="#7892a4"/></div><div className="add-row"><input value={channelUrl} onChange={e=>setChannelUrl(e.target.value)} placeholder="https://t.me/channel или @channel"/><button className="primary" disabled={busy||!status.connected} onClick={addChannel}><Plus size={16}/>Добавить</button></div>{!status.connected&&<p className="muted">Сначала подключите аккаунт в разделе «Настройки».</p>}<div className="channel-list">{channels.map(c=><div className="channel-row" key={c.id}><div className="channel-avatar">{(c.title[0]||"T").toUpperCase()}</div><div className="channel-info"><b>{c.title}</b><a href={c.url} onClick={e=>{e.preventDefault();}}>{c.username?"@"+c.username:c.url}</a></div><button className="icon-button" title="Удалить канал" onClick={()=>void run(()=>window.maxer.removeChannel(c.id),"Канал удалён.").then(refresh)}><Trash2 size={16}/></button></div>)}</div></section>}
      {section==="Публикации"&&<section className="panel"><div className="panel-head"><div><h3>Полученные публикации</h3><p>Собираются последние 30 текстовых постов из каждого канала.</p></div><button className="primary" disabled={busy||!status.connected||channels.length===0} onClick={sync}><RefreshCw size={15}/>Синхронизировать</button></div><div className="post-list">{posts.map(p=><article className="post" key={p.id}><div className="post-meta"><b>{p.channelTitle}</b><span>{new Date(p.date).toLocaleString("ru-RU")}</span></div><p>{p.text}</p><a href={p.url} onClick={e=>{e.preventDefault();}}>{p.url}</a></article>)}{posts.length===0&&<p className="muted">Публикаций пока нет. Добавьте каналы и нажмите «Синхронизировать».</p>}</div></section>}
      {section==="Материалы"&&<section className="panel"><div className="panel-head"><div><h3>Подготовка материалов</h3><p>Фильтрация, деловая редактура, объединение повторов и поиск отдельного изображения.</p></div><div className="prepared-actions"><button className="primary" disabled={busy||monitorRunning||!aiConfigured||channels.length===0||!status.connected} onClick={startMonitor}><Sparkles size={15}/>Запустить мониторинг</button><button className="secondary" disabled={busy||!monitorRunning} onClick={stopMonitor}>Остановить</button></div></div>{!aiConfigured&&<p className="muted" style={{marginTop:18}}>Сначала выберите и настройте AI-провайдера в разделе «Настройки».</p>}<p className="muted">{monitorInfo} {monitorRunning?"Новые посты обрабатываются автоматически.":""}</p><div className="prepared-list">{prepared.map(item=><article className="prepared-card" key={item.id}><div className="post-meta"><b>{item.status==="ready"?"Готово":"Требует проверки"}</b><span>{item.sourceIds.length} источн.</span></div><h3>{item.title}</h3><p>{item.text}</p>{item.imageUrl&&<img className="prepared-image" src={item.imageUrl} alt="Иллюстрация к новости"/>}{item.imagePage&&<p className="image-credit"><a href={item.imagePage} target="_blank" rel="noreferrer">Источник изображения <ExternalLink size={12}/></a> · {item.imageLicense}</p>}{item.reason&&<p className="muted">{item.reason}</p>}<div className="prepared-actions"><button className="primary" onClick={()=>void copyPrepared(item.id)}><Copy size={14}/>Копировать текст</button><button className="icon-button" title="Удалить материал" onClick={()=>void window.maxer.removePrepared(item.id).then(setPrepared)}><X size={16}/></button></div></article>)}{prepared.length===0&&<p className="muted" style={{marginTop:20}}>Пока нет подготовленных материалов. Запустите мониторинг — новые публикации будут обрабатываться автоматически.</p>}</div></section>}
    </main>
  </div>;
}
createRoot(document.getElementById("root")!).render(<React.StrictMode><App/></React.StrictMode>);