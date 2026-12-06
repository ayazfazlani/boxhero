"use client";

import { useEffect, useState, type CSSProperties } from "react";

export type ReceiptFormat = "58mm" | "76mm" | "80mm" | "a4" | "a5" | "letter" | "custom";

export type POSReceiptItem = {
  variantId?: number;
  productName: string;
  sku?: string | null;
  options?: Record<string, string>;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
};

export type POSReceiptData = {
  orderId: number;
  orderNumber: string;
  createdAt: string;
  status?: string;
  storeName: string;
  locationName: string;
  locationCity?: string | null;
  cashierName?: string | null;
  customerName?: string | null;
  customerPhone?: string | null;
  currency: string;
  subtotal: number;
  discountTotal?: number;
  taxRate?: number;
  taxTotal: number;
  total: number;
  paymentMethod?: string;
  paidAmount?: number;
  changeAmount?: number;
  balanceDue?: number;
  notes?: string | null;
  items: POSReceiptItem[];
};

function formatCurrency(amount: number, currency: string) {
  try {
    return new Intl.NumberFormat(undefined, { style: "currency", currency }).format(amount);
  } catch {
    return `${currency} ${amount.toFixed(2)}`;
  }
}

function formatDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString();
}

function formatOptions(options?: Record<string, string>) {
  if (!options) return "";
  return Object.entries(options)
    .map(([key, value]) => `${key}: ${value}`)
    .join(" · ");
}

export function POSReceipt({
  receipt,
  autoPrintAllowed = false,
  onClose,
}: {
  receipt: POSReceiptData | null;
  autoPrintAllowed?: boolean;
  onClose: () => void;
}) {
  const [format, setFormat] = useState<ReceiptFormat>(() => {
    if (typeof window === "undefined") return "80mm";
    const saved = window.localStorage.getItem("pos-receipt-format");
    return saved === "58mm" || saved === "76mm" || saved === "80mm" ||
      saved === "a4" || saved === "a5" || saved === "letter" || saved === "custom" ? saved : "80mm";
  });
  const [customWidth, setCustomWidth] = useState(() => {
    if (typeof window === "undefined") return "80";
    const savedWidth = Number(window.localStorage.getItem("pos-receipt-custom-width"));
    return Number.isFinite(savedWidth) && savedWidth >= 58 && savedWidth <= 120
      ? String(savedWidth)
      : "80";
  });
  const [autoPrint, setAutoPrint] = useState<boolean>(() => {
    if (typeof window === "undefined") return false;
    return window.localStorage.getItem("pos-auto-print") === "true";
  });

  function updateFormat(next: ReceiptFormat) {
    setFormat(next);
    if (typeof window !== "undefined") {
      window.localStorage.setItem("pos-receipt-format", next);
    }
  }

  function updateCustomWidth(value: string) {
    setCustomWidth(value);
    const width = Number(value);
    if (Number.isFinite(width) && width >= 58 && width <= 120) {
      window.localStorage.setItem("pos-receipt-custom-width", String(width));
    }
  }

  function updateAutoPrint(next: boolean) {
    if (!autoPrintAllowed) return;
    setAutoPrint(next);
    if (typeof window !== "undefined") {
      window.localStorage.setItem("pos-auto-print", String(next));
    }
  }

  useEffect(() => {
    if (!receipt || !autoPrintAllowed || !autoPrint) return;
    const timer = window.setTimeout(() => {
      window.print();
    }, 250);
    return () => window.clearTimeout(timer);
  }, [receipt, autoPrintAllowed, autoPrint]);

  if (!receipt) return null;

  const customWidthMm = Number(customWidth) >= 58 && Number(customWidth) <= 120
    ? Number(customWidth)
    : 80;

  return (
    <div
      className="modal-backdrop pos-receipt-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={`Bill ${receipt.orderNumber}`}
    >
      <div className={`modal-card pos-receipt-modal pos-format-${format}`}>
        <header className="pos-receipt-toolbar no-print">
          <div>
            <h2>Sale Bill</h2>
            <small>{receipt.orderNumber}</small>
          </div>
          <div className="pos-receipt-controls">
            <label className="pos-receipt-select-label">
              <span>Paper</span>
              <select
                aria-label="Receipt paper size"
                value={format}
                onChange={(event) => updateFormat(event.target.value as ReceiptFormat)}
              >
                <option value="80mm">80mm Thermal</option>
                <option value="76mm">76mm Thermal</option>
                <option value="58mm">58mm Thermal</option>
                <option value="a4">A4 Invoice</option>
                <option value="a5">A5 Invoice</option>
                <option value="letter">US Letter Invoice</option>
                <option value="custom">Custom Thermal</option>
              </select>
            </label>
            {format === "custom" && (
              <label className="pos-receipt-width-label">
                <span>Width (mm)</span>
                <input
                  type="number"
                  min="58"
                  max="120"
                  step="1"
                  value={customWidth}
                  onChange={(event) => updateCustomWidth(event.target.value)}
                  aria-label="Custom thermal paper width in millimeters"
                />
              </label>
            )}
            <label className="pos-receipt-autoprint">
              <input
                type="checkbox"
                checked={autoPrintAllowed && autoPrint}
                disabled={!autoPrintAllowed}
                onChange={(event) => updateAutoPrint(event.target.checked)}
              />
              <span>{autoPrintAllowed ? "Auto-print" : "Auto-print (Paid plans)"}</span>
            </label>
          </div>
        </header>

        <p className="pos-receipt-print-help no-print">
          Print Bill opens your device’s print dialog. Pair Bluetooth printers in your device settings and select the matching paper size there.
        </p>

        <div
          className={`pos-receipt-paper pos-paper-${format}${format === "custom" && customWidthMm <= 64 ? " pos-paper-narrow" : ""}`}
          style={format === "custom" ? { "--receipt-width": `${customWidthMm}mm` } as CSSProperties : undefined}
        >
          <div className="pos-receipt-store">
            <strong>{receipt.storeName}</strong>
            <span>
              {receipt.locationName}
              {receipt.locationCity ? ` · ${receipt.locationCity}` : ""}
            </span>
          </div>

          <div className="pos-receipt-meta">
            <div>
              <span>Bill #</span>
              <strong>{receipt.orderNumber}</strong>
            </div>
            <div>
              <span>Date</span>
              <span>{formatDate(receipt.createdAt)}</span>
            </div>
            {receipt.cashierName && (
              <div>
                <span>Cashier</span>
                <span>{receipt.cashierName}</span>
              </div>
            )}
            {(receipt.customerName || receipt.customerPhone) && (
              <div>
                <span>Customer</span>
                <span>
                  {[receipt.customerName, receipt.customerPhone].filter(Boolean).join(" · ")}
                </span>
              </div>
            )}
            {receipt.status && receipt.status !== "confirmed" && (
              <div>
                <span>Status</span>
                <strong>{receipt.status.toUpperCase()}</strong>
              </div>
            )}
          </div>

          <table className="pos-receipt-table">
            <thead>
              <tr>
                <th>Item</th>
                <th className="num">Qty</th>
                <th className="num">Price</th>
                <th className="num">Total</th>
              </tr>
            </thead>
            <tbody>
              {receipt.items.map((item, idx) => {
                const opts = formatOptions(item.options);
                return (
                  <tr key={`${item.variantId ?? idx}-${item.productName}`}>
                    <td>
                      <strong>{item.productName}</strong>
                      {(opts || item.sku) && (
                        <small>{[opts, item.sku].filter(Boolean).join(" · ")}</small>
                      )}
                    </td>
                    <td className="num">{item.quantity}</td>
                    <td className="num">{formatCurrency(item.unitPrice, receipt.currency)}</td>
                    <td className="num">{formatCurrency(item.lineTotal, receipt.currency)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>

          <div className="pos-receipt-totals">
            <div>
              <span>Subtotal</span>
              <span>{formatCurrency(receipt.subtotal, receipt.currency)}</span>
            </div>
            {(receipt.discountTotal ?? 0) > 0 && (
              <div>
                <span>Discount</span>
                <span>-{formatCurrency(receipt.discountTotal ?? 0, receipt.currency)}</span>
              </div>
            )}
            {receipt.taxTotal > 0 && (
              <div>
                <span>{receipt.taxRate ? `Tax (${receipt.taxRate}%)` : "Tax"}</span>
                <span>{formatCurrency(receipt.taxTotal, receipt.currency)}</span>
              </div>
            )}
            <div className="pos-receipt-grand-total">
              <strong>Total</strong>
              <strong>{formatCurrency(receipt.total, receipt.currency)}</strong>
            </div>
            {receipt.paymentMethod && (
              <div>
                <span>Payment</span>
                <span>{receipt.paymentMethod.toUpperCase()}</span>
              </div>
            )}
            {receipt.paidAmount !== undefined && (
              <div>
                <span>Paid</span>
                <span>{formatCurrency(receipt.paidAmount, receipt.currency)}</span>
              </div>
            )}
            {(receipt.changeAmount ?? 0) > 0 && (
              <div>
                <span>Change</span>
                <span>{formatCurrency(receipt.changeAmount ?? 0, receipt.currency)}</span>
              </div>
            )}
            {(receipt.balanceDue ?? 0) > 0 && (
              <div>
                <strong>Balance Due</strong>
                <strong>{formatCurrency(receipt.balanceDue ?? 0, receipt.currency)}</strong>
              </div>
            )}
          </div>

          {receipt.notes && <p className="pos-receipt-notes">Note: {receipt.notes}</p>}

          <p className="pos-receipt-footer">Thank you for shopping with us!</p>
        </div>

        <div className="modal-actions no-print">
          <button type="button" className="button secondary" onClick={onClose}>
            Close
          </button>
          <button type="button" className="button" onClick={() => window.print()}>
            Print Bill
          </button>
        </div>
      </div>
    </div>
  );
}
