import React, { useEffect, useState } from "react";
import { api } from "../api";
import type { AppState, UserRole } from "../types";

interface Props {
  state: AppState;
  activeProjectId: string;
  onStateChange: (next: AppState) => void;
  notify: (msg: string) => void;
}

const ROLE_LABELS: Record<UserRole, string> = {
  admin: "Администратор",
  manager: "Менеджер продаж",
  broker: "Брокер / АН",
};

export const TeamRoles: React.FC<Props> = ({ state, activeProjectId, onStateChange, notify }) => {
  const [roleFilter, setRoleFilter] = useState<"all" | UserRole>("all");
  const [search, setSearch] = useState("");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkRole, setBulkRole] = useState<UserRole>("manager");
  const [showAddForm, setShowAddForm] = useState(false);

  // Add new user form (WordPress user-new.php style)
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<UserRole>("manager");

  // Telegram settings (WordPress options-general.php style)
  const activeProj = state.projects.find((p) => p.id === activeProjectId) || state.projects[0];
  const [tgToken, setTgToken] = useState(activeProj?.telegram_bot_token || "");
  const [tgChat, setTgChat] = useState(activeProj?.telegram_chat_id || "");

  useEffect(() => {
    setTgToken(activeProj?.telegram_bot_token || "");
    setTgChat(activeProj?.telegram_chat_id || "");
  }, [activeProj?.id, activeProj?.telegram_bot_token, activeProj?.telegram_chat_id]);

  const counts = {
    all: state.users.length,
    admin: state.users.filter((u) => u.role === "admin").length,
    manager: state.users.filter((u) => u.role === "manager").length,
    broker: state.users.filter((u) => u.role === "broker").length,
  };

  const filteredUsers = state.users
    .filter((u) => (roleFilter === "all" ? true : u.role === roleFilter))
    .filter((u) => {
      if (!search.trim()) return true;
      const q = search.trim().toLowerCase();
      return u.name.toLowerCase().includes(q) || u.email.toLowerCase().includes(q);
    });

  const allSelected = filteredUsers.length > 0 && filteredUsers.every((u) => selectedIds.includes(u.id));

  function toggleAll() {
    if (allSelected) setSelectedIds([]);
    else setSelectedIds(filteredUsers.map((u) => u.id));
  }

  function toggleOne(id: string) {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  function countDealsForUser(userName: string) {
    const first = userName.split(" ")[0].toLowerCase();
    return state.deals.filter((d) => d.manager.toLowerCase().includes(first)).length;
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
      setShowAddForm(false);
      notify("Новый пользователь добавлен");
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : "Ошибка создания пользователя");
    }
  }

  async function handleChangeRole(id: string, nextRole: UserRole) {
    try {
      const res = await api.updateUserRole(id, nextRole);
      onStateChange(res);
      notify(`Роль обновлена → ${ROLE_LABELS[nextRole]}`);
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : "Ошибка смены роли");
    }
  }

  async function handleBulkRoleChange() {
    const targets = selectedIds.filter((id) => id !== state.user.id);
    if (!targets.length) {
      notify("Выберите пользователей в таблице (кроме себя)");
      return;
    }
    try {
      let latest = state;
      for (const id of targets) {
        latest = await api.updateUserRole(id, bulkRole);
      }
      onStateChange(latest);
      setSelectedIds([]);
      notify(`Роль «${ROLE_LABELS[bulkRole]}» назначена (${targets.length})`);
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : "Ошибка массового обновления");
    }
  }

  async function handleDelete(id: string) {
    try {
      const res = await api.deleteUser(id);
      onStateChange(res);
      setSelectedIds((prev) => prev.filter((x) => x !== id));
      notify("Пользователь удалён");
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : "Ошибка удаления");
    }
  }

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

  return (
    <div className="dash-shell wp-users-wrap">
      {/* WORDPRESS PAGE TITLE + "ADD NEW" BUTTON */}
      <div className="wp-title-row">
        <h1>Пользователи</h1>
        <button type="button" className="mini-btn" onClick={() => setShowAddForm((v) => !v)}>
          {showAddForm ? "Скрыть форму" : "Добавить нового"}
        </button>
      </div>

      {/* WORDPRESS ADD NEW USER FORM (COLLAPSIBLE) */}
      {showAddForm && (
        <form className="panel wp-add-user-box" onSubmit={handleAdd}>
          <div className="panel-head">
            <span className="panel-title">Добавить нового пользователя</span>
          </div>
          <table className="wp-form-table">
            <tbody>
              <tr>
                <th><label htmlFor="wp-u-name">Имя пользователя (обязательно)</label></th>
                <td>
                  <input id="wp-u-name" required placeholder="Например, Тимур Касымов" value={name} onChange={(e) => setName(e.target.value)} />
                </td>
              </tr>
              <tr>
                <th><label htmlFor="wp-u-email">Email (обязательно)</label></th>
                <td>
                  <input id="wp-u-email" type="email" required placeholder="timur@planflow.kg" value={email} onChange={(e) => setEmail(e.target.value)} />
                </td>
              </tr>
              <tr>
                <th><label htmlFor="wp-u-pass">Пароль (обязательно)</label></th>
                <td>
                  <input id="wp-u-pass" type="password" required placeholder="Минимум 6 символов" value={password} onChange={(e) => setPassword(e.target.value)} />
                </td>
              </tr>
              <tr>
                <th><label htmlFor="wp-u-role">Роль</label></th>
                <td>
                  <select id="wp-u-role" value={role} onChange={(e) => setRole(e.target.value as UserRole)}>
                    <option value="manager">Менеджер продаж (CRM + Шахматка)</option>
                    <option value="broker">Брокер / АН (Шахматка + Фиксация клиента)</option>
                    <option value="admin">Администратор (Полный доступ)</option>
                  </select>
                </td>
              </tr>
            </tbody>
          </table>
          <div style={{ marginTop: 14 }}>
            <button type="submit" className="btn-accent">Добавить нового пользователя</button>
          </div>
        </form>
      )}

      {/* SUBSUBSUB ROLE FILTER LINKS + SEARCH BOX */}
      <div className="wp-filter-row">
        <ul className="wp-subsubsub">
          {(["all", "admin", "manager", "broker"] as const).map((key, idx) => (
            <li key={key}>
              {idx > 0 && <span className="wp-sep">|</span>}
              <button
                type="button"
                className={roleFilter === key ? "current" : ""}
                onClick={() => setRoleFilter(key)}
              >
                {key === "all" ? "Все" : ROLE_LABELS[key]}{" "}
                <span className="count">({counts[key]})</span>
              </button>
            </li>
          ))}
        </ul>

        <div className="wp-search-box">
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Поиск по имени или email..."
          />
        </div>
      </div>

      {/* TABLENAV: BULK ROLE CHANGE + ITEM COUNT */}
      <div className="wp-tablenav">
        <div className="wp-bulk-actions">
          <select value={bulkRole} onChange={(e) => setBulkRole(e.target.value as UserRole)}>
            <option value="manager">Изменить роль на: Менеджер продаж</option>
            <option value="broker">Изменить роль на: Брокер / АН</option>
            <option value="admin">Изменить роль на: Администратор</option>
          </select>
          <button type="button" className="mini-btn" onClick={handleBulkRoleChange}>
            Изменить
          </button>
        </div>
        <span className="wp-displaying-num">{filteredUsers.length} элем.</span>
      </div>

      {/* WORDPRESS CLASSIC WP-LIST-TABLE */}
      <div className="wp-table-wrap">
        <table className="wp-list-table">
          <thead>
            <tr>
              <th className="check-col">
                <input type="checkbox" checked={allSelected} onChange={toggleAll} aria-label="Выбрать всех" />
              </th>
              <th>Имя пользователя</th>
              <th>Email</th>
              <th>Роль</th>
              <th className="num-col">Сделки</th>
              <th>Дата добавления</th>
            </tr>
          </thead>
          <tbody>
            {filteredUsers.map((u) => {
              const isSelf = u.id === state.user.id;
              const cleanName = u.name.replace(/\(.*?\)/g, "").trim();
              const parts = cleanName.split(/\s+/).filter(Boolean);
              const initials = (parts.length >= 2 ? parts[0][0] + parts[1][0] : cleanName.slice(0, 2)).toUpperCase();
              const dealsCount = countDealsForUser(u.name);
              const dateStr = u.created_at ? new Date(u.created_at).toLocaleDateString("ru-RU") : "—";

              return (
                <tr key={u.id}>
                  <td className="check-col">
                    <input
                      type="checkbox"
                      checked={selectedIds.includes(u.id)}
                      onChange={() => toggleOne(u.id)}
                      aria-label={`Выбрать ${u.name}`}
                    />
                  </td>
                  <td className="wp-user-col">
                    <div className="wp-user-cell">
                      <span className={`wp-avatar role-${u.role}`}>{initials}</span>
                      <div>
                        <strong>
                          {u.name} {isSelf && <span className="wp-you-tag">(Вы)</span>}
                        </strong>
                        <div className="wp-row-actions">
                          {!isSelf ? (
                            <>
                              <button
                                type="button"
                                onClick={() =>
                                  handleChangeRole(u.id, u.role === "admin" ? "manager" : u.role === "manager" ? "broker" : "admin")
                                }
                              >
                                Сменить роль
                              </button>
                              <span className="wp-sep">|</span>
                              <button type="button" className="delete" onClick={() => handleDelete(u.id)}>
                                Удалить
                              </button>
                            </>
                          ) : (
                            <span className="muted">Текущая сессия</span>
                          )}
                        </div>
                      </div>
                    </div>
                  </td>
                  <td>
                    <a href={`mailto:${u.email}`} className="wp-link">
                      {u.email}
                    </a>
                  </td>
                  <td>
                    {isSelf ? (
                      <span>{ROLE_LABELS[u.role]}</span>
                    ) : (
                      <select
                        className="wp-inline-role"
                        value={u.role}
                        onChange={(e) => handleChangeRole(u.id, e.target.value as UserRole)}
                      >
                        <option value="admin">Администратор</option>
                        <option value="manager">Менеджер продаж</option>
                        <option value="broker">Брокер / АН</option>
                      </select>
                    )}
                  </td>
                  <td className="num-col mono">{dealsCount}</td>
                  <td className="mono">{dateStr}</td>
                </tr>
              );
            })}
          </tbody>
          <tfoot>
            <tr>
              <th className="check-col">
                <input type="checkbox" checked={allSelected} onChange={toggleAll} aria-label="Выбрать всех" />
              </th>
              <th>Имя пользователя</th>
              <th>Email</th>
              <th>Роль</th>
              <th className="num-col">Сделки</th>
              <th>Дата добавления</th>
            </tr>
          </tfoot>
        </table>
      </div>

      {/* TELEGRAM SETTINGS METABOX (WP OPTIONS-GENERAL STYLE) */}
      {activeProj && (
        <form className="panel" style={{ marginTop: 22 }} onSubmit={saveTelegram}>
          <div className="panel-head">
            <span className="panel-title">Уведомления в Telegram-бот — {activeProj.name}</span>
          </div>
          <table className="wp-form-table">
            <tbody>
              <tr>
                <th><label htmlFor="tg-token">Bot Token (@BotFather)</label></th>
                <td>
                  <input
                    id="tg-token"
                    type="password"
                    value={tgToken}
                    onChange={(e) => setTgToken(e.target.value)}
                    placeholder="123456:ABC-DEF..."
                  />
                </td>
              </tr>
              <tr>
                <th><label htmlFor="tg-chat">Chat ID отдела продаж</label></th>
                <td>
                  <input
                    id="tg-chat"
                    value={tgChat}
                    onChange={(e) => setTgChat(e.target.value)}
                    placeholder="-100123456789"
                  />
                </td>
              </tr>
            </tbody>
          </table>
          <div style={{ display: "flex", gap: 8, marginTop: 14 }}>
            <button type="submit" className="btn-accent">Сохранить изменения</button>
            <button type="button" className="mini-btn" onClick={testTelegram}>Отправить тест</button>
          </div>
        </form>
      )}
    </div>
  );
};
