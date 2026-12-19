import React from "react";
import { createRoot } from "react-dom/client";
import { Activity, Radio, FileText, Image, Settings, Rss } from "lucide-react";
import "./style.css";

function App() {
  const [section, setSection] = React.useState("Обзор");
  const nav = [
    { label: "Обзор", icon: Activity },
    { label: "Источники", icon: Radio },
    { label: "Публикации", icon: FileText },
    { label: "Материалы", icon: Image },
    { label: "Настройки", icon: Settings }
  ];
  return <div className="shell">
    <aside className="sidebar">
      <div className="brand"><div className="brand-mark">M</div><div><b>MAXER</b><span>MAXIMUM</span></div></div>
      <div className="workspace-label">РАБОЧЕЕ ПРОСТРАНСТВО</div>
      {nav.map(({label, icon: Icon}) => <button key={label} className={section === label ? "nav active" : "nav"} onClick={() => setSection(label)}><Icon size={18}/>{label}</button>)}
      <div className="side-bottom"><span className="status-dot"/> Локальное приложение</div>
    </aside>
    <main className="main">
      <header><div><span className="eyebrow">TELEGRAM NEWS WORKSPACE</span><h1>{section}</h1></div><div className="header-chip"><span className="status-dot"/> Система готова к настройке</div></header>
      {section === "Обзор" ? <><section className="welcome"><div><span className="eyebrow light">КОНТЕНТ-ПОТОК</span><h2>Новости без шума.</h2><p>Собирайте публикации из Telegram-каналов, очищайте их от лишнего и готовьте аккуратные материалы.</p></div><div className="welcome-icon"><Rss size={46}/></div></section><div className="stats"><article><span>Источники</span><strong>0</strong><small>Telegram-каналов</small></article><article><span>Получено публикаций</span><strong>0</strong><small>Ожидают обработки</small></article><article><span>Готовые материалы</span><strong>0</strong><small>Текст и изображение</small></article></div><section className="panel"><div className="panel-head"><div><h3>Начало работы</h3><p>Подключите Telegram и добавьте первые каналы.</p></div><span className="step">01 / 03</span></div><div className="steps"><div><b>01</b><strong>Подключите Telegram API</strong><span>API ID, API Hash и вход в аккаунт</span></div><div><b>02</b><strong>Добавьте каналы</strong><span>Ссылки на открытые или доступные вам каналы</span></div><div><b>03</b><strong>Настройте обработку</strong><span>Фильтрация, редактура и поиск дублей</span></div></div><button className="primary" onClick={() => setSection("Настройки")}>Перейти к настройкам</button></section></> : <section className="panel placeholder"><h3>{section}</h3><p>Раздел подготовлен. Функциональность будет подключена на следующих этапах разработки.</p></section>}
    </main>
  </div>;
}

createRoot(document.getElementById("root")!).render(<React.StrictMode><App /></React.StrictMode>);