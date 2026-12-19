import React from "react";
import { createRoot } from "react-dom/client";
import { Activity, Radio, FileText, Image, Settings, Rss, Plus, RefreshCw, Trash2, ShieldCheck } from "lucide-react";
import "./style.css";

declare global {
  interface Window {
    maxer: {
      getVersion(): Promise<string>;
      telegramStatus(): Promise<{connected:boolean;name?:string;phone?:string;error?:string}>;\n      telegramConfigStatus(): Promise<{configured:boolean}>;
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
    };
  }
}
type Channel = {id:string;title:string;username?:string;url:string;addedAt:number};
type Post = {id:string;channel:string;channelTitle:string;text:string;date:number;url:string};
type Status = {connected:boolean;name?:string;phone?:string;error?:string};
function App() {
  const [section,setSection]=React.useState("Обзор");
  const [status,setStatus]=React.useState<Status>({connected:false});
  const [channels,setChannels]=React.useState<Channel[]>([]);
  const [posts,setPosts]=React.useState<Post[]>([]);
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
  React.useEffect(()=>{void refresh();void window.maxer.telegramConfigStatus().then(v=>{if(v.configured)setStage("phone");});},[]);
  const run=async(fn:()=>Promise<any>,success?:string)=>{setBusy(true);setError("");setMessage("");try{const result=await fn();if(success)setMessage(success);return result;}catch(e){setError(e instanceof Error?e.message:String(e));return null;}finally{setBusy(false);}};
  const saveApi=async()=>{const r=await run(()=>window.maxer.saveTelegramApi({apiId,apiHash}),"API-данные сохранены локально.");if(r)setStage("phone");};
  const requestCode=async()=>{const r=await run(()=>window.maxer.sendTelegramCode(phone),"Код отправлен в Telegram.");if(r)setStage("code");};
  const submitCode=async()=>{const r=await run(()=>window.maxer.signInTelegramCode(code));if(r?.passwordRequired)setStage("password");else if(r?.ok){setMessage("Telegram подключён: "+r.name);await refresh();}};
  const submitPassword=async()=>{const r=await run(()=>window.maxer.signInTelegramPassword(password));if(r?.ok){setMessage("Telegram подключён: "+r.name);await refresh();}};
  const addChannel=async()=>{const r=await run(()=>window.maxer.addChannel(channelUrl),"Канал добавлен.");if(r){setChannelUrl("");await refresh();}};
  const sync=async()=>{const r=await run(()=>window.maxer.syncPosts(),"Синхронизация завершена. Новых публикаций: "+(0));if(r){setMessage("Синхронизация завершена. Новых публикаций: "+r.added);await refresh();}};
  const disconnect=async()=>{await run(()=>window.maxer.disconnectTelegram(),"Telegram отключён.");await refresh();};
  return <div className="shell">
    <aside className="sidebar"><div className="brand"><div className="brand-mark">M</div><div><b>MAXER</b><span>MAXIMUM</span></div></div><div className="workspace-label">РАБОЧЕЕ ПРОСТРАНСТВО</div>{nav.map(({label,icon:Icon})=><button key={label} className={section===label?"nav active":"nav"} onClick={()=>setSection(label)}><Icon size={18}/>{label}</button>)}<div className="side-bottom"><span className={status.connected?"status-dot":"status-dot off"}/>{status.connected?"Telegram подключён":"Ожидание подключения"}</div></aside>
    <main className="main"><header><div><span className="eyebrow">TELEGRAM NEWS WORKSPACE</span><h1>{section}</h1></div><div className="header-chip"><span className={status.connected?"status-dot":"status-dot off"}/>{status.connected?"Подключено: "+status.name:"Telegram не подключён"}</div></header>
      {message&&<div className="notice success">{message}</div>}{error&&<div className="notice error">{error}</div>}
      {section==="Обзор"&&<><section className="welcome"><div><span className="eyebrow light">КОНТЕНТ-ПОТОК</span><h2>Новости без шума.</h2><p>Собирайте публикации из Telegram-каналов, очищайте их от лишнего и готовьте аккуратные материалы.</p></div><div className="welcome-icon"><Rss size={46}/></div></section><div className="stats"><article><span>Источники</span><strong>{channels.length}</strong><small>Telegram-каналов</small></article><article><span>Получено публикаций</span><strong>{posts.length}</strong><small>В локальной базе</small></article><article><span>Статус</span><strong className="status-word">{status.connected?"Online":"Offline"}</strong><small>{status.connected?status.name:"Нужно подключить аккаунт"}</small></article></div><section className="panel"><div className="panel-head"><div><h3>Начало работы</h3><p>Сначала подключите Telegram API, затем добавьте каналы.</p></div><span className="step">01 / 03</span></div><div className="steps"><div><b>01</b><strong>Подключите Telegram API</strong><span>API ID, API Hash и вход в аккаунт</span></div><div><b>02</b><strong>Добавьте каналы</strong><span>Публичные каналы и доступные вам источники</span></div><div><b>03</b><strong>Получите публикации</strong><span>Последние 30 постов из каждого источника</span></div></div><button className="primary" onClick={()=>setSection("Настройки")}>Настроить Telegram</button></section></>}
      {section==="Настройки"&&<section className="panel"><div className="panel-head"><div><h3>Подключение Telegram MTProto</h3><p>Используются API ID и API Hash с my.telegram.org. Bot API не используется.</p></div><ShieldCheck color="#6a9c83"/></div><div className="security-note">Данные и сессия сохраняются в профиле Windows. Сессия шифруется системным защищённым хранилищем.</div>{status.connected?<><div className="connected-card"><span className="status-dot"/>Аккаунт подключён: <b>{status.name}</b></div><button className="secondary" disabled={busy} onClick={disconnect}>Отключить аккаунт</button></>:<><label>API ID</label><input value={apiId} onChange={e=>setApiId(e.target.value)} placeholder="Например, 12345678"/><label>API Hash</label><input value={apiHash} onChange={e=>setApiHash(e.target.value)} placeholder="Ваш API Hash" type="password"/>{stage==="credentials"&&<button className="primary" disabled={busy} onClick={saveApi}>Сохранить API-данные</button>}{stage!=="credentials"&&<><label>Номер телефона</label><input value={phone} onChange={e=>setPhone(e.target.value)} placeholder="+49..."/>{stage==="phone"&&<button className="primary" disabled={busy} onClick={requestCode}>Получить код Telegram</button>}</>}{stage==="code"&&<><label>Код из Telegram</label><input value={code} onChange={e=>setCode(e.target.value)} placeholder="Код подтверждения"/><button className="primary" disabled={busy} onClick={submitCode}>Подтвердить код</button></>}{stage==="password"&&<><label>Пароль двухэтапной проверки</label><input value={password} onChange={e=>setPassword(e.target.value)} type="password" placeholder="Пароль Telegram"/><button className="primary" disabled={busy} onClick={submitPassword}>Подтвердить пароль</button></>}</>}</section>}
      {section==="Источники"&&<section className="panel"><div className="panel-head"><div><h3>Telegram-каналы</h3><p>Добавляйте публичные ссылки или username каналов, доступных вашему аккаунту.</p></div><Radio color="#7892a4"/></div><div className="add-row"><input value={channelUrl} onChange={e=>setChannelUrl(e.target.value)} placeholder="https://t.me/channel или @channel"/><button className="primary" disabled={busy||!status.connected} onClick={addChannel}><Plus size={16}/>Добавить</button></div>{!status.connected&&<p className="muted">Сначала подключите аккаунт в разделе «Настройки».</p>}<div className="channel-list">{channels.map(c=><div className="channel-row" key={c.id}><div className="channel-avatar">{(c.title[0]||"T").toUpperCase()}</div><div className="channel-info"><b>{c.title}</b><a href={c.url} onClick={e=>{e.preventDefault();}}>{c.username?"@"+c.username:c.url}</a></div><button className="icon-button" title="Удалить канал" onClick={()=>void run(()=>window.maxer.removeChannel(c.id),"Канал удалён.").then(refresh)}><Trash2 size={16}/></button></div>)}</div></section>}
      {section==="Публикации"&&<section className="panel"><div className="panel-head"><div><h3>Полученные публикации</h3><p>Собираются последние 30 текстовых постов из каждого канала.</p></div><button className="primary" disabled={busy||!status.connected||channels.length===0} onClick={sync}><RefreshCw size={15}/>Синхронизировать</button></div><div className="post-list">{posts.map(p=><article className="post" key={p.id}><div className="post-meta"><b>{p.channelTitle}</b><span>{new Date(p.date).toLocaleString("ru-RU")}</span></div><p>{p.text}</p><a href={p.url} onClick={e=>{e.preventDefault();}}>{p.url}</a></article>)}{posts.length===0&&<p className="muted">Публикаций пока нет. Добавьте каналы и нажмите «Синхронизировать».</p>}</div></section>}
      {section==="Материалы"&&<section className="panel placeholder"><h3>Подготовка материалов</h3><p>Следующий этап: фильтрация тем, редактура, поиск похожих новостей и подбор отдельного изображения.</p></section>}
    </main>
  </div>;
}
createRoot(document.getElementById("root")!).render(<React.StrictMode><App/></React.StrictMode>);