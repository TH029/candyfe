import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  DollarSign,
  Lock,
  Receipt,
  TrendingUp,
} from 'lucide-react';
import { Invoice, PaymentMethod, User } from '../types';
import { canPerformAction } from '../utils/businessLogic';
import { formatCOP, formatDateTimeCO } from '../utils/formatters';

interface VentasDiaViewProps {
  currentUser: User;
  invoices: Invoice[];
  onCloseRegisterAudit: (total: number, count: number) => void;
  onToast: (type: 'success' | 'error' | 'warning' | 'info', message: string) => void;
}

export function VentasDiaView({
  currentUser,
  invoices,
  onCloseRegisterAudit,
  onToast,
}: VentasDiaViewProps) {
  const canCloseRegister = canPerformAction(currentUser.role, 'cerrar_caja');
  const [period, setPeriod] = useState<'hoy' | 'ayer' | 'semana' | 'mes' | 'rango'>('hoy');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [showCloseModal, setShowCloseModal] = useState(false);
  const [registerClosedToday, setRegisterClosedToday] = useState(false);

  const filteredInvoices = useMemo(() => {
    const valid = invoices.filter((i) => i.dianStatus !== 'Borrador' && i.dianStatus !== 'Rechazada');
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const startOfYesterday = startOfToday - 86400000;

    return valid.filter((inv) => {
      const t = new Date(inv.date).getTime();
      if (period === 'hoy') return t >= startOfToday;
      if (period === 'ayer') return t >= startOfYesterday && t < startOfToday;
      if (period === 'semana') return t >= startOfToday - 86400000 * 7;
      if (period === 'mes') return t >= startOfToday - 86400000 * 30;
      if (period === 'rango') {
        const f = dateFrom ? new Date(dateFrom).getTime() : 0;
        const to = dateTo ? new Date(dateTo).getTime() + 86399999 : Number.MAX_SAFE_INTEGER;
        return t >= f && t <= to;
      }
      return true;
    });
  }, [invoices, period, dateFrom, dateTo]);

  const summary = useMemo(() => {
    const totalVendido = filteredInvoices.reduce((acc, i) => acc + i.total, 0);
    const numFacturas = filteredInvoices.length;
    const ticketPromedio = numFacturas > 0 ? Math.round(totalVendido / numFacturas) : 0;

    const byPayment: Record<PaymentMethod, number> = {
      Efectivo: 0,
      Tarjeta: 0,
      Nequi: 0,
      Daviplata: 0,
      Transferencia: 0,
    };
    const productCounts: Record<string, { name: string; qty: number; total: number }> = {};
    const hourlyMap: Record<number, number> = {};

    for (const inv of filteredInvoices) {
      byPayment[inv.paymentMethod] = (byPayment[inv.paymentMethod] || 0) + inv.total;
      const hr = new Date(inv.date).getHours();
      hourlyMap[hr] = (hourlyMap[hr] || 0) + inv.total;
      for (const it of inv.items) {
        if (!productCounts[it.productId]) {
          productCounts[it.productId] = { name: it.name, qty: 0, total: 0 };
        }
        productCounts[it.productId].qty += it.quantity;
        productCounts[it.productId].total += it.unitPrice * it.quantity;
      }
    }

    const topProducts = Object.values(productCounts)
      .sort((a, b) => b.qty - a.qty)
      .slice(0, 5);

    const baseCaja = 150000;
    const saldoCaja = baseCaja + byPayment.Efectivo;

    const hours = [8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18];
    const hourlySeries = hours.map((h) => ({ hour: `${h}:00`, total: hourlyMap[h] || 0 }));
    const maxHour = Math.max(1, ...hourlySeries.map((s) => s.total));

    return {
      totalVendido,
      numFacturas,
      ticketPromedio,
      byPayment,
      topProducts,
      saldoCaja,
      baseCaja,
      hourlySeries,
      maxHour,
    };
  }, [filteredInvoices]);

  return (
    <div className="p-4 sm:p-6 max-w-[1440px] mx-auto space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-[#5B6770]">CandyFe / Ventas del día</p>
          <h1 className="text-2xl font-bold tracking-tight text-[#0A2540]">
            Control de Ventas y Caja
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex bg-white border border-slate-200 rounded-xl p-1 text-xs font-semibold">
            {(
              [
                { id: 'hoy', label: 'Hoy' },
                { id: 'ayer', label: 'Ayer' },
                { id: 'semana', label: 'Semana' },
                { id: 'mes', label: 'Mes' },
                { id: 'rango', label: 'Rango' },
              ] as const
            ).map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setPeriod(p.id)}
                className={`px-3 py-1.5 rounded-lg transition-colors ${
                  period === p.id ? 'bg-[#1E5EFF] text-white' : 'text-[#5B6770] hover:text-[#0A2540]'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            disabled={!canCloseRegister || registerClosedToday}
            title={!canCloseRegister ? 'No tienes permisos para esta acción' : 'Cerrar caja del día'}
            onClick={() => setShowCloseModal(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0A2540] hover:bg-[#14395E] disabled:opacity-50 text-white text-xs font-semibold whitespace-nowrap"
          >
            <Lock size={14} />
            {registerClosedToday ? 'Caja cerrada hoy' : 'Cerrar caja del día'}
          </button>
        </div>
      </div>

      {period === 'rango' && (
        <div className="bg-white rounded-xl border border-slate-200 p-3 flex flex-wrap items-center gap-3 text-xs">
          <label className="flex items-center gap-2">
            <span>Desde:</span>
            <input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} className="border border-slate-200 rounded-lg px-2 py-1" />
          </label>
          <label className="flex items-center gap-2">
            <span>Hasta:</span>
            <input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} className="border border-slate-200 rounded-lg px-2 py-1" />
          </label>
        </div>
      )}

      {/* KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <p className="text-xs font-medium text-[#5B6770]">Total vendido (COP)</p>
          <p className="text-2xl font-extrabold text-[#1E5EFF] tabular-nums mt-1">
            {formatCOP(summary.totalVendido)}
          </p>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <p className="text-xs font-medium text-[#5B6770]">Número de facturas</p>
          <p className="text-2xl font-extrabold text-[#0A2540] tabular-nums mt-1">
            {summary.numFacturas}
          </p>
        </div>
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <p className="text-xs font-medium text-[#5B6770]">Ticket promedio</p>
          <p className="text-2xl font-extrabold text-[#0A2540] tabular-nums mt-1">
            {formatCOP(summary.ticketPromedio)}
          </p>
        </div>
        <div className="bg-[#EAF1FF]/60 rounded-xl border border-[#C7D9FF] p-4">
          <p className="text-xs font-medium text-[#0A2540]">Saldo en caja (Base + Efectivo)</p>
          <p className="text-2xl font-extrabold text-[#12B76A] tabular-nums mt-1">
            {formatCOP(summary.saldoCaja)}
          </p>
        </div>
      </div>

      {/* Charts + Payment Methods + Top Products */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Hourly Bar Chart */}
        <div className="lg:col-span-2 bg-white rounded-xl border border-slate-200 p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-bold text-[#0A2540] flex items-center gap-2">
              <TrendingUp size={16} className="text-[#1E5EFF]" />
              Ventas por hora del día
            </h2>
          </div>
          <div className="h-44 flex items-end gap-2 pt-4">
            {summary.hourlySeries.map((slot) => {
              const heightPct = Math.round((slot.total / summary.maxHour) * 100);
              return (
                <div key={slot.hour} className="flex-1 flex flex-col items-center gap-1.5 h-full justify-end">
                  <span className="text-[10px] font-semibold text-[#5B6770] tabular-nums">
                    {slot.total > 0 ? formatCOP(slot.total) : ''}
                  </span>
                  <div className="w-full max-w-[32px] bg-[#EAF1FF] rounded-t-lg overflow-hidden flex items-end h-28">
                    <div
                      className="w-full bg-[#1E5EFF] rounded-t-lg transition-all"
                      style={{ height: `${slot.total > 0 ? Math.max(10, heightPct) : 0}%` }}
                    />
                  </div>
                  <span className="text-[10px] text-[#5B6770] tabular-nums">{slot.hour}</span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Payment breakdown */}
        <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-3">
          <h2 className="text-sm font-bold text-[#0A2540] flex items-center gap-2">
            <DollarSign size={16} className="text-[#1E5EFF]" />
            Por método de pago
          </h2>
          <div className="space-y-2.5 text-xs">
            {(Object.entries(summary.byPayment) as Array<[PaymentMethod, number]>).map(
              ([method, amount]) => {
                const pct =
                  summary.totalVendido > 0 ? Math.round((amount / summary.totalVendido) * 100) : 0;
                return (
                  <div key={method} className="space-y-1">
                    <div className="flex justify-between font-medium tabular-nums">
                      <span>{method}</span>
                      <span className="font-bold text-[#0A2540]">
                        {formatCOP(amount)} ({pct}%)
                      </span>
                    </div>
                    <div className="h-1.5 bg-slate-100 rounded-full overflow-hidden">
                      <div className="h-full bg-[#1E5EFF] rounded-full" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              }
            )}
          </div>
        </div>
      </div>

      {/* Top products + Invoice list */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="bg-white rounded-xl border border-slate-200 p-5">
          <h2 className="text-sm font-bold text-[#0A2540] mb-3">Productos más vendidos</h2>
          <div className="space-y-2.5 text-xs">
            {summary.topProducts.length === 0 ? (
              <p className="text-[#5B6770]">Sin ventas registradas en este periodo.</p>
            ) : (
              summary.topProducts.map((tp, idx) => (
                <div key={idx} className="flex items-center justify-between py-1.5 border-b border-slate-100 last:border-0">
                  <span className="font-medium text-[#1B1F24] truncate pr-2">
                    {idx + 1}. {tp.name}
                  </span>
                  <span className="font-bold text-[#1E5EFF] tabular-nums whitespace-nowrap">
                    {tp.qty} uds
                  </span>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="lg:col-span-2 bg-white rounded-xl border border-slate-200 overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
            <h2 className="text-sm font-bold text-[#0A2540] flex items-center gap-2">
              <Receipt size={16} className="text-[#1E5EFF]" />
              Facturas del periodo ({filteredInvoices.length})
            </h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="bg-[#F7F9FC] border-b border-slate-200 text-[#5B6770]">
                  <th className="py-2.5 px-4">Factura</th>
                  <th className="py-2.5 px-4">Hora / Fecha</th>
                  <th className="py-2.5 px-4">Cliente</th>
                  <th className="py-2.5 px-4">Pago</th>
                  <th className="py-2.5 px-4 text-right">Total COP</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredInvoices.map((inv) => (
                  <tr key={inv.id} className="hover:bg-[#F7F9FC]">
                    <td className="py-2.5 px-4 font-mono font-bold text-[#1E5EFF]">{inv.number}</td>
                    <td className="py-2.5 px-4 text-[#5B6770] tabular-nums">{formatDateTimeCO(inv.date)}</td>
                    <td className="py-2.5 px-4 font-medium">{inv.customer.name}</td>
                    <td className="py-2.5 px-4">{inv.paymentMethod}</td>
                    <td className="py-2.5 px-4 text-right font-bold tabular-nums">{formatCOP(inv.total)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Close Cash Register Modal */}
      {showCloseModal && (
        <div className="fixed inset-0 z-50 bg-[#0A2540]/45 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <div className="bg-white rounded-xl border border-slate-200 shadow-2xl max-w-md w-full p-6 space-y-4 text-xs">
            <div className="flex items-center gap-2 text-[#0A2540]">
              <CheckCircle2 size={20} className="text-[#12B76A]" />
              <h3 className="text-base font-bold">Confirmar cierre de caja del día</h3>
            </div>
            <div className="bg-[#F7F9FC] rounded-xl p-4 border border-slate-200 space-y-1.5 tabular-nums">
              <div className="flex justify-between"><span>Base inicial:</span><strong>{formatCOP(summary.baseCaja)}</strong></div>
              <div className="flex justify-between"><span>Ventas en efectivo:</span><strong>{formatCOP(summary.byPayment.Efectivo)}</strong></div>
              <div className="flex justify-between"><span>Medios electrónicos:</span><strong>{formatCOP(summary.totalVendido - summary.byPayment.Efectivo)}</strong></div>
              <div className="flex justify-between pt-2 border-t border-slate-200 text-sm text-[#1E5EFF]">
                <span className="font-bold">Total arqueo en caja:</span>
                <span className="font-extrabold">{formatCOP(summary.saldoCaja)}</span>
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowCloseModal(false)}
                className="px-4 py-2 rounded-xl border border-slate-200 font-semibold text-[#5B6770]"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => {
                  setRegisterClosedToday(true);
                  setShowCloseModal(false);
                  onCloseRegisterAudit(summary.totalVendido, summary.numFacturas);
                  onToast('success', 'Cierre de caja registrado correctamente');
                }}
                className="px-4 py-2 rounded-xl bg-[#1E5EFF] text-white font-semibold"
              >
                Confirmar cierre de caja
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
