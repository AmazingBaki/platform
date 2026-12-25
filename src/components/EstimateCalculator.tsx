import React, { useMemo, useState } from "react";
import { Calculator, Check, FileDown, Send } from "lucide-react";
import { getSiteContent, type Project, type Unit } from "../types";

export interface EstimateSummary {
  unit: Unit;
  totalUsd: number;
  monthlyUsd: number;
  downPaymentUsd: number;
  finishLabel: string;
  paymentLabel: string;
  notesText: string;
}

interface Props {
  project: Project;
  units?: Unit[];
  selectedUnit: Unit;
  onSelectUnit?: (unit: Unit) => void;
  compact?: boolean;
  onAttachToLead?: (summary: EstimateSummary) => void;
}

function escapeHtml(val: unknown): string {
  return String(val ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

type FinishId = "pso" | "whitebox" | "turnkey" | "premium";
type PaymentMode = "installment" | "full" | "mortgage";

export function EstimateCalculator({
  project,
  units,
  selectedUnit,
  onSelectUnit,
  compact = false,
  onAttachToLead,
}: Props) {
  const cms = getSiteContent(project);
  const KGS_RATE = cms.kgs_rate || 87.5;
  const FINISH_TIERS = [
    { id: "pso" as const, label: "Без ремонта (черновая)", rate: 0, desc: "Свободная планировка, стяжка пола, входная дверь" },
    { id: "whitebox" as const, label: "Предчистовая отделка", rate: cms.rate_whitebox, desc: "Ровные стены под покраску, разводка электрики и воды" },
    { id: "turnkey" as const, label: "Ремонт «Под ключ»", rate: cms.rate_turnkey, desc: "Готовый ремонт: полы, двери, свет, плитка и сантехника" },
    { id: "premium" as const, label: "С мебелью и техникой", rate: cms.rate_premium, desc: "Дизайнерский ремонт + кухня, техника и мебель — заезжай и живи" },
  ];
  const EXTRA_OPTIONS = [
    { id: "parking", label: "Подземный паркинг", price: cms.price_parking },
    { id: "storage", label: "Кладовая 4.5 м²", price: cms.price_storage },
    { id: "smarthome", label: "Умный дом", price: cms.price_smarthome },
    { id: "legal", label: "Оформление документов", price: cms.price_legal },
  ];
  const discountPct = cms.full_pay_discount_pct ?? 5;
  const mortgagePct = cms.mortgage_rate_pct ?? 14;
  const discountRate = discountPct / 100;
  const mortgageRate = mortgagePct / 100;

  const [currency, setCurrency] = useState<"USD" | "KGS">("USD");
  const [finishId, setFinishId] = useState<FinishId>("turnkey");
  const [extras, setExtras] = useState<Record<string, boolean>>({
    parking: false,
    storage: false,
    smarthome: false,
    legal: true,
  });
  const [paymentMode, setPaymentMode] = useState<PaymentMode>("installment");
  const [downPct, setDownPct] = useState(30);
  const [months, setMonths] = useState(24);
  const [mortgageYears, setMortgageYears] = useState(10);

  const fmt = (usd: number) => {
    if (currency === "KGS") {
      return `${Math.round(usd * KGS_RATE).toLocaleString("ru-RU")} сом`;
    }
    return `$${Math.round(usd).toLocaleString("ru-RU")}`;
  };

  const toggleExtra = (id: string) => {
    setExtras((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const calc = useMemo(() => {
    const finish = FINISH_TIERS.find((t) => t.id === finishId) || FINISH_TIERS[0];
    const basePrice = selectedUnit.price;
    const discount = paymentMode === "full" ? Math.round(basePrice * discountRate) : 0;
    const finishCost = Math.round(selectedUnit.area * finish.rate);
    const chosenExtras = EXTRA_OPTIONS.filter((e) => extras[e.id]);
    const extrasCost = chosenExtras.reduce((sum, e) => sum + e.price, 0);

    const totalUsd = basePrice - discount + finishCost + extrasCost;

    let downPaymentUsd = totalUsd;
    let monthlyUsd = 0;
    let paymentLabel = discountPct > 0 ? `100% оплата (скидка ${discountPct}%)` : "100% оплата";

    if (paymentMode === "installment") {
      downPaymentUsd = Math.round((totalUsd * downPct) / 100);
      monthlyUsd = Math.round((totalUsd - downPaymentUsd) / months);
      paymentLabel = `Рассрочка 0% · взнос ${downPct}% · ${months} мес.`;
    } else if (paymentMode === "mortgage") {
      downPaymentUsd = Math.round((totalUsd * downPct) / 100);
      const loan = totalUsd - downPaymentUsd;
      const r = mortgageRate / 12;
      const n = mortgageYears * 12;
      monthlyUsd = r === 0
        ? Math.round(loan / n)
        : Math.round((loan * r * Math.pow(1 + r, n)) / (Math.pow(1 + r, n) - 1));
      paymentLabel = `Ипотека ${mortgagePct}% · взнос ${downPct}% · ${mortgageYears} лет`;
    }

    const extrasNames = chosenExtras.map((e) => e.label).join(", ") || "Без доп. опций";
    const notesText = [
      `Смета для кв. ${selectedUnit.code} (${selectedUnit.area} м², ${selectedUnit.floor} эт.):`,
      `• Квартира: $${basePrice.toLocaleString("ru-RU")}${discount ? ` (−$${discount.toLocaleString("ru-RU")} скидка ${discountPct}%)` : ""}`,
      `• Отделка (${finish.label}): $${finishCost.toLocaleString("ru-RU")}`,
      `• Опции (${extrasNames}): $${extrasCost.toLocaleString("ru-RU")}`,
      `• Итого под ключ: $${totalUsd.toLocaleString("ru-RU")}`,
      `• Оплата: ${paymentLabel}${monthlyUsd ? ` ($${monthlyUsd.toLocaleString("ru-RU")}/мес)` : ""}`,
    ].join("\n");

    return {
      finish,
      basePrice,
      discount,
      finishCost,
      chosenExtras,
      extrasCost,
      totalUsd,
      downPaymentUsd,
      monthlyUsd,
      paymentLabel,
      notesText,
    };
  }, [project, selectedUnit, finishId, extras, paymentMode, downPct, months, mortgageYears]);

  const handlePrintPdf = () => {
    const win = window.open("", "_blank", "width=840,height=920");
    if (!win) return;
    win.opener = null;
    const today = new Date().toLocaleDateString("ru-RU");
    const rowsHtml = [
      `<tr><td>Квартира № ${escapeHtml(selectedUnit.code)} (${escapeHtml(selectedUnit.rooms)}-комн., ${escapeHtml(selectedUnit.area)} м², ${escapeHtml(selectedUnit.floor)} этаж)</td><td style="text-align:right;font-family:monospace">${escapeHtml(fmt(calc.basePrice))}</td></tr>`,
      calc.discount > 0
        ? `<tr><td>Скидка ${escapeHtml(discountPct)}% при 100% оплате</td><td style="text-align:right;font-family:monospace;color:#1B5E43">−${escapeHtml(fmt(calc.discount))}</td></tr>`
        : "",
      `<tr><td>Пакет отделки: ${escapeHtml(calc.finish.label)} (${escapeHtml(calc.finish.rate)} $/м² × ${escapeHtml(selectedUnit.area)} м²)</td><td style="text-align:right;font-family:monospace">${escapeHtml(fmt(calc.finishCost))}</td></tr>`,
      ...calc.chosenExtras.map(
        (e) =>
          `<tr><td>Доп. опция: ${escapeHtml(e.label)}</td><td style="text-align:right;font-family:monospace">${escapeHtml(fmt(e.price))}</td></tr>`
      ),
    ]
      .filter(Boolean)
      .join("");

    win.document.write(`<!doctype html>
<html lang="ru">
<head>
  <meta charset="utf-8" />
  <title>Смета — ${escapeHtml(project.name)} · Кв. ${escapeHtml(selectedUnit.code)}</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; color: #14161A; margin: 40px; line-height: 1.5; }
    .top { display: flex; justify-content: space-between; align-items: flex-end; border-bottom: 2px solid #14161A; padding-bottom: 16px; margin-bottom: 24px; }
    h1 { margin: 0; font-size: 24px; }
    .sub { color: #6B7280; font-size: 13px; }
    table { width: 100%; border-collapse: collapse; margin: 20px 0; }
    th, td { padding: 12px 10px; border-bottom: 1px solid #E5E2DA; font-size: 14px; }
    th { text-align: left; background: #F6F5F1; font-size: 12px; text-transform: uppercase; letter-spacing: 0.04em; color: #4B5563; }
    .total { background: #14161A; color: #fff; padding: 18px 20px; border-radius: 10px; display: flex; justify-content: space-between; align-items: center; margin-top: 20px; }
    .total strong { font-size: 24px; font-family: monospace; color: #E4C382; }
    .pay { margin-top: 18px; padding: 16px; border: 1px solid #E5E2DA; border-radius: 10px; background: #FAF9F6; font-size: 14px; }
    .foot { margin-top: 32px; font-size: 12px; color: #6B7280; display: flex; justify-content: space-between; }
  </style>
</head>
<body>
  <div class="top">
    <div>
      <div class="sub">Предварительная смета покупки и отделки</div>
      <h1>${escapeHtml(project.name)} — Квартира № ${escapeHtml(selectedUnit.code)}</h1>
    </div>
    <div class="sub" style="text-align:right">
      Дата: ${escapeHtml(today)}<br/>
      Адрес: ${escapeHtml(project.address)}
    </div>
  </div>
  <table>
    <thead><tr><th>Статья расходов</th><th style="text-align:right">Сумма (${escapeHtml(currency)})</th></tr></thead>
    <tbody>${rowsHtml}</tbody>
  </table>
  <div class="total">
    <span>Итого «Под ключ»</span>
    <strong>${escapeHtml(fmt(calc.totalUsd))}</strong>
  </div>
  <div class="pay">
    <strong>Условия оплаты:</strong> ${escapeHtml(calc.paymentLabel)}<br/>
    <strong>Первоначальный взнос:</strong> ${escapeHtml(fmt(calc.downPaymentUsd))}
    ${calc.monthlyUsd > 0 ? `<br/><strong>Ежемесячный платёж:</strong> ${escapeHtml(fmt(calc.monthlyUsd))} / мес` : ""}
  </div>
  <div class="foot">
    <span>${escapeHtml(project.name)} · Сдача: ${escapeHtml(project.delivery_date)}</span>
    <span>Курс расчёта: 1 USD = ${escapeHtml(KGS_RATE)} KGS</span>
  </div>
  <script>window.onload = function(){ window.print(); };</script>
</body>
</html>`);
    win.document.close();
  };

  return (
    <div className={`est-wrap ${compact ? "compact" : ""}`}>
      <div className="est-left">
        <div className="est-top-bar">
          {units && units.length > 0 && onSelectUnit ? (
            <label className="est-unit-select">
              <span>Квартира для расчёта</span>
              <select
                value={selectedUnit.id}
                onChange={(e) => {
                  const found = units.find((u) => u.id === e.target.value);
                  if (found) onSelectUnit(found);
                }}
              >
                {units.map((u) => (
                  <option key={u.id} value={u.id}>
                    Кв. {u.code} · {u.rooms}-комн. · {u.area} м² · {u.floor} эт. — ${u.price.toLocaleString("ru-RU")}
                  </option>
                ))}
              </select>
            </label>
          ) : (
            <div className="est-compact-title">
              <strong>Смета для Кв. {selectedUnit.code}</strong>
              <span>{selectedUnit.area} м² · {selectedUnit.rooms}-комн. · {selectedUnit.floor} этаж</span>
            </div>
          )}

          <div className="est-curr-toggle" role="group" aria-label="Валюта">
            <button type="button" className={currency === "USD" ? "active" : ""} onClick={() => setCurrency("USD")}>
              USD ($)
            </button>
            <button type="button" className={currency === "KGS" ? "active" : ""} onClick={() => setCurrency("KGS")}>
              Сом (KGS)
            </button>
          </div>
        </div>

        <div className="est-group">
          <div className="est-group-head">
            <span>1. Формат отделки и ремонта</span>
            <small className="mono">{selectedUnit.area} м²</small>
          </div>
          <div className="est-tier-grid">
            {FINISH_TIERS.map((tier) => (
              <button
                key={tier.id}
                type="button"
                className={`est-tier-card ${finishId === tier.id ? "active" : ""}`}
                onClick={() => setFinishId(tier.id)}
              >
                <div className="etc-top">
                  <strong>{tier.label}</strong>
                  <span className="mono">{tier.rate === 0 ? "Включено" : `+${fmt(tier.rate)}/м²`}</span>
                </div>
                <p>{tier.desc}</p>
              </button>
            ))}
          </div>
        </div>

        <div className="est-group">
          <div className="est-group-head">
            <span>2. Дополнительные опции</span>
          </div>
          <div className="est-extras-grid">
            {EXTRA_OPTIONS.map((opt) => {
              const checked = !!extras[opt.id];
              return (
                <button
                  key={opt.id}
                  type="button"
                  className={`est-extra-btn ${checked ? "active" : ""}`}
                  onClick={() => toggleExtra(opt.id)}
                >
                  <span className="est-check-box">{checked && <Check size={12} />}</span>
                  <span className="est-extra-label">{opt.label}</span>
                  <strong className="mono">+{fmt(opt.price)}</strong>
                </button>
              );
            })}
          </div>
        </div>

        <div className="est-group">
          <div className="est-group-head">
            <span>3. Схема оплаты</span>
          </div>
          <div className="est-pay-tabs">
            <button
              type="button"
              className={paymentMode === "installment" ? "active" : ""}
              onClick={() => setPaymentMode("installment")}
            >
              Рассрочка 0%
            </button>
            <button
              type="button"
              className={paymentMode === "full" ? "active" : ""}
              onClick={() => setPaymentMode("full")}
            >
              {discountPct > 0 ? `100% оплата (−${discountPct}%)` : "100% оплата"}
            </button>
            <button
              type="button"
              className={paymentMode === "mortgage" ? "active" : ""}
              onClick={() => setPaymentMode("mortgage")}
            >
              Ипотека {mortgagePct}%
            </button>
          </div>

          {paymentMode !== "full" && (
            <div className="est-sliders">
              <label className="calc-field">
                <div className="cf-head">
                  <span>Первоначальный взнос ({downPct}%)</span>
                  <strong className="mono">{fmt(calc.downPaymentUsd)}</strong>
                </div>
                <input
                  type="range"
                  min={20}
                  max={70}
                  step={5}
                  value={downPct}
                  onChange={(e) => setDownPct(Number(e.target.value))}
                />
              </label>

              {paymentMode === "installment" ? (
                <div className="calc-months">
                  {[12, 18, 24, 36].map((m) => (
                    <button
                      key={m}
                      type="button"
                      className={`lux-fbtn ${months === m ? "active" : ""}`}
                      onClick={() => setMonths(m)}
                    >
                      {m} мес.
                    </button>
                  ))}
                </div>
              ) : (
                <div className="calc-months">
                  {[5, 10, 15].map((y) => (
                    <button
                      key={y}
                      type="button"
                      className={`lux-fbtn ${mortgageYears === y ? "active" : ""}`}
                      onClick={() => setMortgageYears(y)}
                    >
                      {y} лет
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      <div className="est-receipt">
        <div className="crc-top">
          <Calculator size={17} className="est-receipt-icon" />
          <span>Постатейная смета · Кв. {selectedUnit.code}</span>
        </div>

        <div className="est-lines">
          <div className="est-line">
            <span>Квартира ({selectedUnit.area} м²)</span>
            <strong className="mono">{fmt(calc.basePrice)}</strong>
          </div>
          {calc.discount > 0 && (
            <div className="est-line discount">
              <span>Скидка {discountPct}% (100% оплата)</span>
              <strong className="mono">−{fmt(calc.discount)}</strong>
            </div>
          )}
          <div className="est-line">
            <span>Отделка: {calc.finish.label}</span>
            <strong className="mono">{fmt(calc.finishCost)}</strong>
          </div>
          {calc.chosenExtras.map((e) => (
            <div key={e.id} className="est-line">
              <span>{e.label}</span>
              <strong className="mono">+{fmt(e.price)}</strong>
            </div>
          ))}
        </div>

        <div className="est-total-box">
          <span>Итого «Под ключ»</span>
          <strong className="mono">{fmt(calc.totalUsd)}</strong>
          <small className="mono">
            {fmt(Math.round(calc.totalUsd / Math.max(1, selectedUnit.area)))} / м² с учётом опций
          </small>
        </div>

        <div className="est-pay-summary">
          <div>
            <span>Первый взнос</span>
            <strong className="mono">{fmt(calc.downPaymentUsd)}</strong>
          </div>
          {calc.monthlyUsd > 0 ? (
            <div>
              <span>Ежемесячный платёж</span>
              <strong className="mono est-accent-val">
                {fmt(calc.monthlyUsd)} / мес
              </strong>
            </div>
          ) : (
            <div>
              <span>Выгода при 100% оплате</span>
              <strong className="mono est-accent-val">
                {fmt(calc.discount)}
              </strong>
            </div>
          )}
        </div>

        <div className="est-actions">
          {onAttachToLead && (
            <button
              type="button"
              className="lux-btn-gold full"
              onClick={() =>
                onAttachToLead({
                  unit: selectedUnit,
                  totalUsd: calc.totalUsd,
                  monthlyUsd: calc.monthlyUsd,
                  downPaymentUsd: calc.downPaymentUsd,
                  finishLabel: calc.finish.label,
                  paymentLabel: calc.paymentLabel,
                  notesText: calc.notesText,
                })
              }
            >
              <Send size={15} /> Отправить заявку с этой сметой
            </button>
          )}
          <button type="button" className="est-pdf-btn" onClick={handlePrintPdf}>
            <FileDown size={15} /> Скачать смету (PDF / Печать)
          </button>
        </div>
      </div>
    </div>
  );
}
