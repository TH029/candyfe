import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Code2,
  Download,
  Eye,
  FileText,
  History,
  Mail,
  Printer,
  RefreshCw,
  Search,
  WifiOff,
  X,
  XCircle,
} from 'lucide-react';
import {
  Customer,
  DeliveryChannel,
  DianStatus,
  Invoice,
  MessageTemplate,
  StoreConfig,
  User,
} from '../types';
import {
  canPerformAction,
  formatDisplayName,
  generateDianXml,
} from '../utils/businessLogic';
import { formatCOP, formatDateTimeCO } from '../utils/formatters';
import { QrCodeVisual } from './ui/SharedUI';
import {
  DeliveryStatusBadge,
  SendInvoiceModal,
  SendInvoicePayload,
  WhatsAppIcon,
} from './SendInvoiceModal';

interface FacturasEmitidasViewProps {
  currentUser: User;
  invoices: Invoice[];
  customers: Customer[];
  storeConfig: StoreConfig;
  messageTemplates: MessageTemplate[];
  onSaveTemplates: (next: MessageTemplate[]) => void;
  onSendInvoice: (invoice: Invoice, payload: SendInvoicePayload) => void;
  onUpdateInvoiceStatus: (id: string, status: DianStatus) => void;
  onLoadDraftToPos: (invoice: Invoice) => void;
  onToast: (type: 'success' | 'error' | 'warning' | 'info', message: string) => void;
}

export function FacturasEmitidasView({
  currentUser,
  invoices,
  customers,
  storeConfig,
  messageTemplates,
  onSaveTemplates,
  onSendInvoice,
  onUpdateInvoiceStatus,
  onLoadDraftToPos,
  onToast,
}: FacturasEmitidasViewProps) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('Todas');
  const [selectedInvoiceId, setSelectedInvoiceId] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<'pdf' | 'xml'>('pdf');
  const [sendChannel, setSendChannel] = useState<DeliveryChannel | null>(null);

  const canSendInvoice = canPerformAction(currentUser.role, 'enviar_factura');
  const selectedInvoice = useMemo(
    () => invoices.find((inv) => inv.id === selectedInvoiceId) || null,
    [invoices, selectedInvoiceId]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return invoices.filter((inv) => {
      if (statusFilter !== 'Todas' && inv.dianStatus !== statusFilter) return false;
      if (q) {
        const hit =
          inv.number.toLowerCase().includes(q) ||
          inv.customer.name.toLowerCase().includes(q) ||
          inv.customer.documentNumber.includes(q);
        if (!hit) return false;
      }
      return true;
    });
  }, [invoices, search, statusFilter]);

  const statusBadge = (status: DianStatus) => {
    switch (status) {
      case 'Aceptada':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#ECFDF3] border border-[#ABEFC6] text-[#027A48] text-[11px] font-semibold">
            <CheckCircle2 size={12} /> Aceptada
          </span>
        );
      case 'Rechazada':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#FEF3F2] border border-[#FECDCA] text-[#B42318] text-[11px] font-semibold">
            <XCircle size={12} /> Rechazada
          </span>
        );
      case 'En proceso':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#EAF1FF] border border-[#C7D9FF] text-[#1E5EFF] text-[11px] font-semibold">
            <Clock size={12} /> En proceso
          </span>
        );
      case 'Pendiente (Sin conexión)':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#FFFAEB] border border-[#FEDF89] text-[#B54708] text-[11px] font-semibold">
            <WifiOff size={12} /> En cola
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 border border-slate-200 text-slate-700 text-[11px] font-semibold">
            <FileText size={12} /> Borrador
          </span>
        );
    }
  };

  const downloadXml = (inv: Invoice) => {
    const xml = inv.xmlContent || generateDianXml(inv, storeConfig);
    const blob = new Blob([xml], { type: 'application/xml;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${inv.number}.xml`;
    a.click();
    URL.revokeObjectURL(url);
    onToast('success', `Archivo ${inv.number}.xml descargado`);
  };

  return (
    <div className="p-4 sm:p-6 max-w-[1440px] mx-auto space-y-5">
      <div>
        <p className="text-xs font-medium text-[#5B6770]">CandyFe / Facturas emitidas</p>
        <h1 className="text-2xl font-bold tracking-tight text-[#0A2540]">
          Facturación Electrónica DIAN
        </h1>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#5B6770]" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar por número FE, cliente o NIT/Cédula…"
            className="w-full pl-10 pr-4 py-2 text-xs rounded-xl border border-slate-200 bg-[#F7F9FC]"
          />
        </div>
        <div className="flex flex-wrap gap-1.5 text-xs">
          {['Todas', 'Aceptada', 'En proceso', 'Borrador', 'Rechazada', 'Pendiente (Sin conexión)'].map(
            (st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`px-3 py-1.5 rounded-lg font-semibold border ${
                  statusFilter === st
                    ? 'bg-[#1E5EFF] border-[#1E5EFF] text-white'
                    : 'bg-white border-slate-200 text-[#5B6770]'
                }`}
              >
                {st}
              </button>
            )
          )}
        </div>
      </div>

      {/* Table */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="bg-[#F7F9FC] border-b border-slate-200 text-[#5B6770]">
                <th className="py-3 px-4">Número</th>
                <th className="py-3 px-4">Fecha</th>
                <th className="py-3 px-4">Cliente</th>
                <th className="py-3 px-4">Método de pago</th>
                <th className="py-3 px-4 text-right">Total COP</th>
                <th className="py-3 px-4">Estado DIAN</th>
                <th className="py-3 px-4">Envío</th>
                <th className="py-3 px-4 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((inv) => (
                <tr key={inv.id} className="hover:bg-[#EAF1FF]/30">
                  <td className="py-3 px-4 font-mono font-bold text-[#1E5EFF] whitespace-nowrap">
                    {inv.number}
                  </td>
                  <td className="py-3 px-4 text-[#5B6770] tabular-nums whitespace-nowrap">
                    {formatDateTimeCO(inv.date)}
                  </td>
                  <td className="py-3 px-4">
                    <p className="font-semibold text-[#1B1F24]">{inv.customer.name}</p>
                    <p className="text-[11px] text-[#5B6770] tabular-nums">
                      {inv.customer.documentType} {inv.customer.documentNumber}
                    </p>
                  </td>
                  <td className="py-3 px-4">{inv.paymentMethod}</td>
                  <td className="py-3 px-4 text-right font-bold text-[#0A2540] tabular-nums whitespace-nowrap">
                    {formatCOP(inv.total)}
                  </td>
                  <td className="py-3 px-4 whitespace-nowrap">{statusBadge(inv.dianStatus)}</td>
                  <td className="py-3 px-4 whitespace-nowrap">
                    <DeliveryStatusBadge status={inv.deliveryStatus} />
                  </td>
                  <td className="py-3 px-4 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedInvoiceId(inv.id);
                          setViewMode('pdf');
                        }}
                        className="px-2.5 py-1.5 rounded-lg bg-[#EAF1FF] text-[#1E5EFF] font-semibold inline-flex items-center gap-1"
                      >
                        <Eye size={13} />
                        Ver PDF/XML
                      </button>
                      {inv.dianStatus === 'Borrador' && (
                        <button
                          type="button"
                          onClick={() => onLoadDraftToPos(inv)}
                          className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-[#0A2540] font-semibold"
                        >
                          Retomar en POS
                        </button>
                      )}
                      {(inv.dianStatus === 'En proceso' || inv.dianStatus === 'Rechazada') && (
                        <button
                          type="button"
                          onClick={() => {
                            onUpdateInvoiceStatus(inv.id, 'Aceptada');
                            onToast('success', `${inv.number} validada y aceptada por DIAN`);
                          }}
                          title="Reintentar envío DIAN"
                          className="p-1.5 rounded-lg border border-slate-200 text-[#12B76A] hover:bg-[#ECFDF3]"
                        >
                          <RefreshCw size={13} />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Invoice Detail Modal (PDF / XML / Resend) */}
      {selectedInvoice && (
        <div className="fixed inset-0 z-50 bg-[#0A2540]/50 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <div className="bg-white rounded-xl border border-slate-200 shadow-2xl max-w-3xl w-full max-h-[90vh] flex flex-col overflow-hidden text-xs">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2 min-w-0">
                <h3 className="text-sm font-bold text-[#0A2540] whitespace-nowrap">
                  Detalle {selectedInvoice.number}
                </h3>
                {statusBadge(selectedInvoice.dianStatus)}
                <DeliveryStatusBadge status={selectedInvoice.deliveryStatus} />
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <div className="inline-flex rounded-lg border border-slate-200 p-0.5 bg-slate-50">
                  <button
                    type="button"
                    onClick={() => setViewMode('pdf')}
                    className={`px-2.5 py-1 rounded-md font-semibold inline-flex items-center gap-1 ${
                      viewMode === 'pdf' ? 'bg-white text-[#1E5EFF] shadow-xs' : 'text-[#5B6770]'
                    }`}
                  >
                    <FileText size={13} /> Representación PDF
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode('xml')}
                    className={`px-2.5 py-1 rounded-md font-semibold inline-flex items-center gap-1 ${
                      viewMode === 'xml' ? 'bg-white text-[#1E5EFF] shadow-xs' : 'text-[#5B6770]'
                    }`}
                  >
                    <Code2 size={13} /> XML UBL 2.1
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedInvoiceId(null)}
                  aria-label="Cerrar detalle de factura"
                  className="p-1.5 rounded-lg hover:bg-slate-100"
                >
                  <X size={16} />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-5 bg-[#F7F9FC] space-y-4">
              {viewMode === 'pdf' ? (
                <div className="bg-white rounded-xl border border-slate-200 p-6 space-y-4">
                  <div className="flex justify-between items-start border-b border-slate-200 pb-4">
                    <div>
                      <p className="text-base font-extrabold text-[#1E5EFF]">
                        {formatDisplayName(storeConfig.businessName, 'Sin nombre')}
                      </p>
                      <p className="text-[#5B6770]">NIT {storeConfig.nit} · {storeConfig.address}</p>
                      <p className="text-[#5B6770]">Resolución DIAN {storeConfig.dianResolution}</p>
                    </div>
                    <QrCodeVisual value={selectedInvoice.cufe || selectedInvoice.number} size={64} />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <p className="text-[#5B6770]">Cliente:</p>
                      <p className="font-bold text-[#0A2540]">
                        {formatDisplayName(selectedInvoice.customer.name, 'Cliente no registrado')}
                      </p>
                      <p>{selectedInvoice.customer.documentType} {selectedInvoice.customer.documentNumber || '—'}</p>
                    </div>
                    <div className="text-right tabular-nums">
                      <p className="text-[#5B6770]">Fecha emisión:</p>
                      <p className="font-bold">{formatDateTimeCO(selectedInvoice.date)}</p>
                      <p>Método: {selectedInvoice.paymentMethod}</p>
                    </div>
                  </div>

                  <table className="w-full border-t border-b border-slate-200">
                    <thead>
                      <tr className="text-[#5B6770] border-b border-slate-200">
                        <th className="py-2 text-left">Descripción</th>
                        <th className="py-2 text-center">Cant</th>
                        <th className="py-2 text-right">Valor</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {selectedInvoice.items.map((it) => (
                        <tr key={it.productId}>
                          <td className="py-2 font-medium">
                            {formatDisplayName(it.name, 'Sin nombre')}
                          </td>
                          <td className="py-2 text-center tabular-nums">{it.quantity}</td>
                          <td className="py-2 text-right font-semibold tabular-nums">
                            {formatCOP(it.unitPrice * it.quantity)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>

                  <div className="flex justify-end">
                    <div className="w-60 space-y-1 tabular-nums">
                      <div className="flex justify-between"><span>Subtotal:</span><span>{formatCOP(selectedInvoice.subtotal)}</span></div>
                      <div className="flex justify-between"><span>IVA 19%:</span><span>{formatCOP(selectedInvoice.ivaTotal)}</span></div>
                      <div className="flex justify-between text-sm font-extrabold text-[#1E5EFF] pt-1 border-t border-slate-200">
                        <span>Total COP:</span><span>{formatCOP(selectedInvoice.total)}</span>
                      </div>
                    </div>
                  </div>
                </div>
              ) : (
                <pre className="bg-[#0A2540] text-blue-100 p-4 rounded-xl overflow-x-auto font-mono text-[11px] leading-relaxed">
                  {selectedInvoice.xmlContent || generateDianXml(selectedInvoice, storeConfig)}
                </pre>
              )}

              {/* Historial de envíos */}
              <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <History size={15} className="text-[#1E5EFF]" />
                    <h4 className="font-bold text-[#0A2540]">Historial de envíos</h4>
                  </div>
                  <span className="text-[11px] font-semibold text-[#5B6770] tabular-nums">
                    {(selectedInvoice.deliveryHistory || []).length} registro(s)
                  </span>
                </div>

                {(selectedInvoice.deliveryHistory || []).length === 0 ? (
                  <p className="text-[#5B6770] text-[11px] py-2">
                    Esta factura aún no ha sido enviada por correo ni WhatsApp.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {[...(selectedInvoice.deliveryHistory || [])]
                      .reverse()
                      .map((entry) => (
                        <div
                          key={entry.id}
                          className="p-2.5 rounded-xl bg-[#F7F9FC] border border-slate-200 space-y-1"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-semibold text-[#0A2540] inline-flex items-center gap-1.5">
                              {entry.channel === 'correo' ? (
                                <Mail size={13} className="text-[#1E5EFF]" />
                              ) : (
                                <WhatsAppIcon size={13} className="text-[#25D366]" />
                              )}
                              <span>
                                {entry.channel === 'correo'
                                  ? `Enviada por correo a ${entry.recipient} el ${formatDateTimeCO(entry.timestamp)}`
                                  : `Enviada por WhatsApp a ${entry.recipient} el ${formatDateTimeCO(entry.timestamp)}`}
                              </span>
                            </span>
                            <div className="flex items-center gap-1">
                              {entry.attachedPdf && (
                                <span className="px-1.5 py-0.5 rounded bg-white border border-slate-200 text-[10px] font-semibold text-[#0A2540]">
                                  PDF
                                </span>
                              )}
                              {entry.attachedXml && (
                                <span className="px-1.5 py-0.5 rounded bg-white border border-slate-200 text-[10px] font-semibold text-[#0A2540]">
                                  XML
                                </span>
                              )}
                            </div>
                          </div>
                          <p className="text-[11px] text-[#5B6770]">
                            Usuario: <strong>{entry.sentBy}</strong> ({entry.sentByRole})
                          </p>
                          <p className="text-[11px] text-[#1B1F24] bg-white border border-slate-100 rounded-lg p-2">
                            {entry.message}
                          </p>
                        </div>
                      ))}
                  </div>
                )}
              </div>
            </div>

            <div className="px-5 py-3 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => downloadXml(selectedInvoice)}
                className="px-3.5 py-2 rounded-xl border border-slate-200 font-semibold text-[#0A2540] inline-flex items-center gap-1.5"
              >
                <Download size={14} /> Descargar XML
              </button>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={!canSendInvoice}
                  title={
                    !canSendInvoice
                      ? 'Solo el cajero o administrador pueden enviar facturas'
                      : 'Enviar factura electrónica por correo'
                  }
                  onClick={() => setSendChannel('correo')}
                  className="px-3.5 py-2 rounded-xl bg-[#1E5EFF] hover:bg-[#164BE0] disabled:bg-slate-300 disabled:cursor-not-allowed text-white font-semibold inline-flex items-center gap-1.5 transition-colors"
                >
                  <Mail size={14} />
                  <span>Enviar por correo</span>
                </button>
                <button
                  type="button"
                  disabled={!canSendInvoice}
                  title={
                    !canSendInvoice
                      ? 'Solo el cajero o administrador pueden enviar facturas'
                      : 'Enviar factura electrónica por WhatsApp'
                  }
                  onClick={() => setSendChannel('whatsapp')}
                  className="px-3.5 py-2 rounded-xl bg-[#25D366] hover:bg-[#1FB858] disabled:bg-slate-300 disabled:cursor-not-allowed text-white font-semibold inline-flex items-center gap-1.5 transition-colors"
                >
                  <WhatsAppIcon size={14} />
                  <span>Enviar por WhatsApp</span>
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="px-3.5 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-[#0A2540] font-semibold inline-flex items-center gap-1.5 transition-colors"
                >
                  <Printer size={14} />
                  <span>Imprimir</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {selectedInvoice && sendChannel && (
        <SendInvoiceModal
          invoice={selectedInvoice}
          initialChannel={sendChannel}
          storeConfig={storeConfig}
          templates={messageTemplates}
          onSaveTemplates={onSaveTemplates}
          savedCustomerMessage={
            customers.find((c) =>
              selectedInvoice.customer.documentNumber
                ? c.documentNumber === selectedInvoice.customer.documentNumber
                : c.name === selectedInvoice.customer.name
            )?.lastCustomMessage
          }
          onClose={() => setSendChannel(null)}
          onConfirmSend={(payload) => onSendInvoice(selectedInvoice, payload)}
          onToast={onToast}
        />
      )}
    </div>
  );
}
