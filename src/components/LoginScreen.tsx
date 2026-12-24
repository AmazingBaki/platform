import React, { useState } from "react";
import { Building2, ExternalLink, Lock, ShieldCheck, UserCheck } from "lucide-react";
import { api, setStoredToken } from "../api";
import type { AppState } from "../types";

interface Props {
  onSuccess: (state: AppState) => void;
}

export const LoginScreen: React.FC<Props> = ({ onSuccess }) => {
  const [email, setEmail] = useState("admin@planflow.kg");
  const [password, setPassword] = useState("admin123");
  const [err, setErr] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function doLogin(em: string, pw: string) {
    setErr(null);
    setLoading(true);
    try {
      const res = await api.login(em, pw);
      setStoredToken(res.token);
      onSuccess(res);
    } catch (e: unknown) {
      setErr(e instanceof Error ? e.message : "Ошибка входа");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="login-screen">
      <div className="login-card">
        <div className="login-brand">
          <div className="brand-icon"><Building2 size={18} /></div>
          <div>
            <strong>PlanFlow CRM</strong>
            <span>Платформа интерактивных планировок и продаж</span>
          </div>
        </div>

        <h1>Вход в рабочее пространство</h1>
        <p className="muted">
          Войдите под ролью администратора или менеджера продаж — права доступа разделены на уровне API и интерфейса.
        </p>

        <div className="demo-roles">
          <button
            type="button"
            className="role-quick"
            onClick={() => {
              setEmail("admin@planflow.kg");
              setPassword("admin123");
              doLogin("admin@planflow.kg", "admin123");
            }}
          >
            <ShieldCheck size={16} color="#1E7E5A" />
            <div>
              <strong>Администратор</strong>
              <span>Проекты, Редактор, Embed, CRM, Команда</span>
            </div>
          </button>

          <button
            type="button"
            className="role-quick"
            onClick={() => {
              setEmail("manager@planflow.kg");
              setPassword("manager123");
              doLogin("manager@planflow.kg", "manager123");
            }}
          >
            <UserCheck size={16} color="#CFA255" />
            <div>
              <strong>Менеджер продаж</strong>
              <span>Дашборд, CRM-воронка и Шахматка</span>
            </div>
          </button>
        </div>

        <form
          className="login-form"
          onSubmit={(e) => {
            e.preventDefault();
            doLogin(email, password);
          }}
        >
          <label className="field">
            <span>Email</span>
            <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
          </label>
          <label className="field">
            <span>Пароль</span>
            <input type="password" required value={password} onChange={(e) => setPassword(e.target.value)} />
          </label>

          {err && <div className="login-err">{err}</div>}

          <button type="submit" className="btn-accent full" disabled={loading}>
            <Lock size={14} /> {loading ? "Вход..." : "Войти в систему"}
          </button>
        </form>

        <div className="login-foot">
          <a href="/?embed=alatoo" target="_blank" rel="noopener noreferrer" className="public-link">
            <ExternalLink size={14} /> Открыть публичный виджет ЖК «Ала-Тоо» (без входа)
          </a>
        </div>
      </div>
    </div>
  );
};
