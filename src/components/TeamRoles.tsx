import React, { useEffect, useState } from "react";
import { UserPlus, Trash2, ShieldCheck, UserCheck, Send, Briefcase } from "lucide-react";
import { api } from "../api";
import type { AppState, UserRole } from "../types";

interface Props {
  state: AppState;
  activeProjectId: string;
  onStateChange: (next: AppState) => void;
  notify: (msg: string) => void;
}

export const TeamRoles: React.FC<Props> = ({ state, activeProjectId, onStateChange, notify }) => {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<UserRole>("manager");

  const activeProj = state.projects.find((p) => p.id === activeProjectId) || state.projects[0];
  const [tgToken, setTgToken] = useState(activeProj?.telegram_bot_token || "");
  const [tgChat, setTgChat] = useState(activeProj?.telegram_chat_id || "");

  useEffect(() => {
    setTgToken(activeProj?.telegram_bot_token || "");
    setTgChat(activeProj?.telegram_chat_id || "");
  }, [activeProj?.id, activeProj?.telegram_bot_token, activeProj?.telegram_chat_id]);

  async function saveTelegram(e: React.FormEvent) {
    e.preventDefault();
    if (!activeProj) return;
    try {
      const res = await api.updateProjectTelegram(activeProj.id, {
        telegram_bot_token: tgToken.trim(),
        telegram_chat_id: tgChat.trim(),
      });
      onStateChange(res);
      notify("Настройки Telegram-бота сохранены");
    } catch (err) {
      notify(err instanceof Error ? err.message : "Ошибка сохранения");
    }
  }

  async function testTelegram() {
    if (!activeProj) return;
    try {
      const res = await api.testProjectTelegram(activeProj.id);
      notify(res.message);
    } catch (err) {
      notify(err instanceof Error ? err.message : "Ошибка проверки Telegram");
    }
  }

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim() || !email.trim() || !password.trim()) return;
    try {
      const res = await api.createUser({ name: name.trim(), email: email.trim(), password, role });
      onStateChange(res);
      setName("");
      setEmail("");
      setPassword("");
      notify("Сотрудник добавлен");
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : "Ошибка");
    }
  }

  async function handleDelete(id: string) {
    try {
      const res = await api.deleteUser(id);
      onStateChange(res);
      notify("Доступ удалён");
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : "Ошибка");
    }
  }

  return (
    <div className="dash-shell">
      <div className="dash-head">
        <div>
          <h1>Команда и права доступа (RBAC)</h1>
          <p className="muted">
            Администратор управляет объектами, редактором планов, embed-кодом и ролями. Менеджер продаж работает только с CRM-воронкой и статусами квартир.
          </p>
        </div>
      </div>

      <div className="embed-layout">
        <div className="panel dash-card">
          <div className="panel-head"><span className="panel-title">Сотрудники ({state.users.length})</span></div>
          <div className="dash-table">
            {state.users.map((u) => (
              <div key={u.id} className="dash-row">
                <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                  {u.role === "admin" ? (
                    <ShieldCheck size={16} color="#1E7E5A" />
                  ) : u.role === "broker" ? (
                    <Briefcase size={16} color="#2563EB" />
                  ) : (
                    <UserCheck size={16} color="#CFA255" />
                  )}
                  <div>
                    <strong>{u.name}</strong>
                    <div className="mono small muted">{u.email}</div>
                  </div>
                </div>
                <span
                  className="stage-pill"
                  style={{
                    color: u.role === "admin" ? "#1E7E5A" : u.role === "broker" ? "#2563EB" : "#C48824",
                    borderColor: u.role === "admin" ? "#1E7E5A" : u.role === "broker" ? "#2563EB" : "#C48824",
                  }}
                >
                  {u.role === "admin" ? "Администратор" : u.role === "broker" ? "Брокер / АН" : "Менеджер продаж"}
                </span>
                {u.id !== state.user.id ? (
                  <button type="button" className="icon-ghost danger" onClick={() => handleDelete(u.id)} title="Удалить">
                    <Trash2 size={14} />
                  </button>
                ) : (
                  <span className="mono small muted">Вы</span>
                )}
              </div>
            ))}
          </div>
        </div>

        <form className="panel dash-card" onSubmit={handleAdd}>
          <div className="panel-head"><span className="panel-title"><UserPlus size={15} /> Добавить сотрудника</span></div>
          <label className="field">
            <span>Имя</span>
            <input required placeholder="Например, Тимур" value={name} onChange={(e) => setName(e.target.value)} />
          </label>
          <label className="field">
            <span>Email для входа</span>
            <input type="email" required placeholder="timur@planflow.kg" value={email} onChange={(e) => setEmail(e.target.value)} />
          </label>
          <label className="field">
            <span>Пароль</span>
            <input type="password" required placeholder="Минимум 6 символов" value={password} onChange={(e) => setPassword(e.target.value)} />
          </label>
          <label className="field">
            <span>Роль доступа</span>
            <select value={role} onChange={(e) => setRole(e.target.value as UserRole)}>
              <option value="manager">Менеджер продаж (CRM + Шахматка)</option>
              <option value="broker">Брокер / Партнёр АН (Шахматка + Фиксация клиента)</option>
              <option value="admin">Администратор (Полный доступ)</option>
            </select>
          </label>
          <button type="submit" className="btn-accent full">Выдать доступ</button>
        </form>
      </div>

      {activeProj && (
        <form className="panel dash-card" style={{ marginTop: 18 }} onSubmit={saveTelegram}>
          <div className="panel-head">
            <span className="panel-title"><Send size={15} /> Уведомления заявок в Telegram-бот · {activeProj.name}</span>
          </div>
          <p className="muted small" style={{ marginBottom: 14 }}>
            При новой заявке или отправке сметы с сайта/виджета бот мгновенно отправит карточку клиента в чат отдела продаж.
          </p>
          <div className="inline-add-form" style={{ gridTemplateColumns: "1.4fr 1fr auto auto" }}>
            <input
              type="password"
              value={tgToken}
              onChange={(e) => setTgToken(e.target.value)}
              placeholder="Telegram Bot Token (от @BotFather)"
            />
            <input
              value={tgChat}
              onChange={(e) => setTgChat(e.target.value)}
              placeholder="Chat ID (например, -100123456789)"
            />
            <button type="submit" className="btn-accent sm">Сохранить</button>
            <button type="button" className="mini-btn" onClick={testTelegram}>Тест</button>
          </div>
        </form>
      )}
    </div>
  );
};
