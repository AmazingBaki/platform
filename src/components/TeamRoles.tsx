import React, { useState } from "react";
import { UserPlus, Trash2, ShieldCheck, UserCheck } from "lucide-react";
import { api } from "../api";
import type { AppState, UserRole } from "../types";

interface Props {
  state: AppState;
  onStateChange: (next: AppState) => void;
  notify: (msg: string) => void;
}

export const TeamRoles: React.FC<Props> = ({ state, onStateChange, notify }) => {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<UserRole>("manager");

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
                  {u.role === "admin" ? <ShieldCheck size={16} color="#1E7E5A" /> : <UserCheck size={16} color="#CFA255" />}
                  <div>
                    <strong>{u.name}</strong>
                    <div className="mono small muted">{u.email}</div>
                  </div>
                </div>
                <span className="stage-pill" style={{ color: u.role === "admin" ? "#1E7E5A" : "#C48824", borderColor: u.role === "admin" ? "#1E7E5A" : "#C48824" }}>
                  {u.role === "admin" ? "Администратор" : "Менеджер продаж"}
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
              <option value="admin">Администратор (Полный доступ)</option>
            </select>
          </label>
          <button type="submit" className="btn-accent full">Выдать доступ</button>
        </form>
      </div>
    </div>
  );
};
