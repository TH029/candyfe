import React, { useEffect, useMemo, useState } from 'react';
import {
  BookmarkPlus,
  CheckCircle2,
  ExternalLink,
  Loader2,
  Mail,
  MessageCircle,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import {
  DeliveryChannel,
  DeliveryStatus,
  Invoice,
  MessageTemplate,
  StoreConfig,
} from '../types';
import {
  buildDefaultInvoiceMessage,
  buildWhatsAppWebUrl,
  formatDisplayName,
  normalizeColombianWhatsAppPhone,
  renderInvoiceMessageTemplate,
  validateColombianWhatsAppPhone,
  validateDeliveryEmail,
} from '../utils/businessLogic';
import { formatCOP } from '../utils/formatters';

export function WhatsAppIcon({ size = 15, className = '' }: { size?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z" />
      <path d="M9.5 9.5c.3 1.7 1.8 3.2 3.5 3.5l1.2-.8 1.8.8v1.3c0 .7-.6 1.2-1.3 1.2-3.2-.2-6-3-6.2-6.2 0-.7.5-1.3 1.2-1.3h1.3l.8 1.8-.8 1.2" />
    </svg>
  );
}

export function DeliveryStatusBadge({ status }: { status?: DeliveryStatus }) {
  const effective: DeliveryStatus = status || 'Pendiente';
  switch (effective) {
    case 'Enviado por ambos':
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#ECFDF3] border border-[#ABEFC6] text-[#027A48] text-[11px] font-semibold whitespace-nowrap">
          <CheckCircle2 size={12} />
          Enviado por ambos
        </span>
      );
    case 'Enviado por correo':
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#EAF1FF] border border-[#C7D9FF] text-[#1E5EFF] text-[11px] font-semibold whitespace-nowrap">
          <Mail size={12} />
          Enviado por correo
        </span>
      );
    case 'Enviado por WhatsApp':
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#ECFDF3] border border-[#A6F4C5] text-[#067647] text-[11px] font-semibold whitespace-nowrap">
          <WhatsAppIcon size={12} />
          Enviado por WhatsApp
        </span>
      );
    default:
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 border border-slate-200 text-[#5B6770] text-[11px] font-semibold whitespace-nowrap">
          Pendiente
        </span>
      );
  }
}

export interface SendInvoicePayload {
  channel: DeliveryChannel;
  email: string;
  phone: string;
  message: string;
  attachedPdf: boolean;
  attachedXml: boolean;
  whatsappUrl?: string;
}

interface SendInvoiceModalProps {
  invoice: Invoice;
  initialChannel?: DeliveryChannel;
  storeConfig: StoreConfig;
  templates: MessageTemplate[];
  onSaveTemplates: (next: MessageTemplate[]) => void;
  savedCustomerMessage?: string;
  onClose: () => void;
  onConfirmSend: (payload: SendInvoicePayload) => void;
  onToast: (type: 'success' | 'error' | 'warning' | 'info', message: string) => void;
}

const DYNAMIC_VARS = ['[Nombre]', '[N° Factura]', '[Total]', '[Fecha]', '[Papelería]'];

export function SendInvoiceModal({
  invoice,
  initialChannel = 'correo',
  storeConfig,
  templates,
  onSaveTemplates,
  savedCustomerMessage,
  onClose,
  onConfirmSend,
  onToast,
}: SendInvoiceModalProps) {
  const [channel, setChannel] = useState<DeliveryChannel>(initialChannel);
  const [email, setEmail] = useState(invoice.customer.email || '');
  const [phone, setPhone] = useState(() =>
    normalizeColombianWhatsAppPhone(invoice.customer.phone || '')
  );
  const [message, setMessage] = useState(() => {
    if (savedCustomerMessage && savedCustomerMessage.trim()) {
      return renderInvoiceMessageTemplate(savedCustomerMessage, invoice, storeConfig.businessName);
    }
    return buildDefaultInvoiceMessage(invoice, storeConfig.businessName);
  });
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>('');
  const [attachedPdf, setAttachedPdf] = useState(true);
  const [attachedXml, setAttachedXml] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [showWhatsAppWebPreview, setShowWhatsAppWebPreview] = useState(false);

  // Template creator state (max 3 templates)
  const [showNewTemplateForm, setShowNewTemplateForm] = useState(false);
  const [newTemplateName, setNewTemplateName] = useState('');

  useEffect(() => {
    setChannel(initialChannel);
  }, [initialChannel]);

  const needsEmail = channel === 'correo' || channel === 'ambos';
  const needsWhatsApp = channel === 'whatsapp' || channel === 'ambos';

  const emailError = useMemo(
    () => (needsEmail ? validateDeliveryEmail(email) : ''),
    [needsEmail, email]
  );
  const phoneError = useMemo(
    () => (needsWhatsApp ? validateColombianWhatsAppPhone(phone) : ''),
    [needsWhatsApp, phone]
  );
  const messageError = useMemo(
    () => (!message.trim() ? 'Escribe un mensaje para enviar con la factura.' : ''),
    [message]
  );

  const canSubmit = !isSending && !emailError && !phoneError && !messageError;

  const waUrl = useMemo(() => buildWhatsAppWebUrl(phone, message), [phone, message]);

  const handleApplyTemplate = (templateId: string) => {
    setSelectedTemplateId(templateId);
    const tpl = templates.find((t) => t.id === templateId);
    if (!tpl) return;
    setMessage(renderInvoiceMessageTemplate(tpl.content, invoice, storeConfig.businessName));
  };

  const handleInsertVariable = (token: string) => {
    setMessage((prev) => (prev ? `${prev} ${token}` : token));
  };

  const handleSaveNewTemplate = () => {
    if (templates.length >= 3) {
      onToast('warning', 'Solo puedes guardar hasta 3 plantillas de mensaje.');
      return;
    }
    const cleanTitle = newTemplateName.trim();
    if (cleanTitle.length < 2 || !message.trim()) {
      onToast('error', 'Ingresa un nombre para la plantilla y un texto de mensaje.');
      return;
    }
    const nextTpl: MessageTemplate = {
      id: `tpl-${Date.now()}`,
      name: cleanTitle,
      content: message.trim(),
    };
    const updated = [...templates, nextTpl];
    onSaveTemplates(updated);
    setSelectedTemplateId(nextTpl.id);
    setNewTemplateName('');
    setShowNewTemplateForm(false);
    onToast('success', `Plantilla "${cleanTitle}" guardada (${updated.length}/3)`);
  };

  const handleDeleteTemplate = (id: string) => {
    const next = templates.filter((t) => t.id !== id);
    onSaveTemplates(next);
    if (selectedTemplateId === id) setSelectedTemplateId('');
    onToast('info', 'Plantilla eliminada');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit) {
      onToast('error', emailError || phoneError || messageError || 'Revisa los datos de envío.');
      return;
    }
    setIsSending(true);
    setTimeout(() => {
      onConfirmSend({
        channel,
        email: email.trim(),
        phone: normalizeColombianWhatsAppPhone(phone).trim(),
        message: message.trim(),
        attachedPdf,
        attachedXml,
        whatsappUrl: needsWhatsApp ? waUrl : undefined,
      });
      setIsSending(false);
      onClose();
    }, 1000);
  };

  return (
    <div
      className="fixed inset-0 z-[60] bg-[#0A2540]/55 backdrop-blur-[1px] flex items-center justify-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="send-invoice-title"
    >
      <div className="bg-white w-full h-full sm:h-auto sm:max-h-[92vh] sm:max-w-xl sm:rounded-xl border border-slate-200 shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <h2
              id="send-invoice-title"
              className="text-base font-bold text-[#0A2540] truncate"
            >
              Enviar factura electrónica {invoice.number}
            </h2>
            <p className="text-xs text-[#5B6770] truncate">
              {formatDisplayName(invoice.customer.name, 'Cliente no registrado')} ·{' '}
              <strong className="text-[#0A2540]">{formatCOP(invoice.total)} COP</strong>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar modal de envío"
            className="p-1.5 rounded-lg hover:bg-slate-100 text-[#5B6770] focus-visible:outline-2 focus-visible:outline-[#1E5EFF]"
          >
            <X size={18} />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="flex-1 flex flex-col min-h-0 overflow-hidden text-xs">
          <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {/* Channel Selector */}
          <div>
            <span className="block font-semibold text-[#1B1F24] mb-1.5">
              Canal de envío
            </span>
            <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Canal de envío">
              <button
                type="button"
                role="radio"
                aria-checked={channel === 'correo'}
                onClick={() => setChannel('correo')}
                className={`py-2.5 px-3 rounded-xl border font-semibold inline-flex items-center justify-center gap-1.5 transition-all ${
                  channel === 'correo'
                    ? 'bg-[#1E5EFF] border-[#1E5EFF] text-white shadow-xs'
                    : 'bg-white border-slate-200 text-[#5B6770] hover:border-[#1E5EFF]'
                }`}
              >
                <Mail size={15} />
                <span>Correo</span>
              </button>

              <button
                type="button"
                role="radio"
                aria-checked={channel === 'whatsapp'}
                onClick={() => setChannel('whatsapp')}
                className={`py-2.5 px-3 rounded-xl border font-semibold inline-flex items-center justify-center gap-1.5 transition-all ${
                  channel === 'whatsapp'
                    ? 'bg-[#25D366] border-[#25D366] text-white shadow-xs'
                    : 'bg-white border-slate-200 text-[#5B6770] hover:border-[#25D366]'
                }`}
              >
                <WhatsAppIcon size={15} />
                <span>WhatsApp</span>
              </button>

              <button
                type="button"
                role="radio"
                aria-checked={channel === 'ambos'}
                onClick={() => setChannel('ambos')}
                className={`py-2.5 px-3 rounded-xl border font-semibold inline-flex items-center justify-center gap-1.5 transition-all ${
                  channel === 'ambos'
                    ? 'bg-[#0A2540] border-[#0A2540] text-white shadow-xs'
                    : 'bg-white border-slate-200 text-[#5B6770] hover:border-[#0A2540]'
                }`}
              >
                <Send size={14} />
                <span>Ambos</span>
              </button>
            </div>
          </div>

          {/* Recipient Inputs */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {needsEmail && (
              <div className={!needsWhatsApp ? 'sm:col-span-2' : ''}>
                <label
                  htmlFor="send-invoice-email"
                  className="block font-semibold text-[#1B1F24] mb-1"
                >
                  Correo del cliente *
                </label>
                <input
                  id="send-invoice-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="cliente@correo.co"
                  aria-invalid={Boolean(emailError)}
                  aria-describedby="send-email-error"
                  className={`w-full px-3 py-2 rounded-xl border bg-white text-[#1B1F24] focus:outline-none focus-visible:ring-2 ${
                    emailError
                      ? 'border-[#F04438] focus-visible:ring-[#F04438]/30'
                      : 'border-slate-200 focus:border-[#1E5EFF] focus-visible:ring-[#1E5EFF]/25'
                  }`}
                />
                {emailError && (
                  <p id="send-email-error" aria-live="polite" className="text-[11px] text-[#F04438] mt-1">
                    {emailError}
                  </p>
                )}
              </div>
            )}

            {needsWhatsApp && (
              <div className={!needsEmail ? 'sm:col-span-2' : ''}>
                <label
                  htmlFor="send-invoice-phone"
                  className="block font-semibold text-[#1B1F24] mb-1"
                >
                  Teléfono WhatsApp (+57) *
                </label>
                <input
                  id="send-invoice-phone"
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  onBlur={() => setPhone(normalizeColombianWhatsAppPhone(phone))}
                  placeholder="+57 3108845120"
                  aria-invalid={Boolean(phoneError)}
                  aria-describedby="send-phone-error"
                  className={`w-full px-3 py-2 rounded-xl border bg-white text-[#1B1F24] tabular-nums focus:outline-none focus-visible:ring-2 ${
                    phoneError
                      ? 'border-[#F04438] focus-visible:ring-[#F04438]/30'
                      : 'border-slate-200 focus:border-[#25D366] focus-visible:ring-[#25D366]/25'
                  }`}
                />
                {phoneError && (
                  <p id="send-phone-error" aria-live="polite" className="text-[11px] text-[#F04438] mt-1">
                    {phoneError}
                  </p>
                )}
              </div>
            )}
          </div>

          {/* Message Templates */}
          <div className="bg-[#F7F9FC] rounded-xl border border-slate-200 p-3 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label
                htmlFor="send-template-select"
                className="font-semibold text-[#0A2540]"
              >
                Plantillas de mensaje ({templates.length}/3)
              </label>
              <div className="flex items-center gap-1.5">
                {templates.length < 3 && (
                  <button
                    type="button"
                    onClick={() => setShowNewTemplateForm((prev) => !prev)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-slate-200 hover:border-[#1E5EFF] text-[#1E5EFF] font-semibold text-[11px]"
                  >
                    <BookmarkPlus size={12} />
                    <span>Guardar como plantilla</span>
                  </button>
                )}
                {selectedTemplateId && (
                  <button
                    type="button"
                    onClick={() => handleDeleteTemplate(selectedTemplateId)}
                    title="Eliminar plantilla seleccionada"
                    aria-label="Eliminar plantilla seleccionada"
                    className="p-1 rounded-lg bg-white border border-slate-200 text-[#F04438] hover:bg-[#FEF3F2]"
                  >
                    <Trash2 size={12} />
                  </button>
                )}
              </div>
            </div>

            <select
              id="send-template-select"
              value={selectedTemplateId}
              onChange={(e) => handleApplyTemplate(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-[#1B1F24] font-medium"
            >
              <option value="">Mensaje por defecto (personalizado)…</option>
              {templates.map((tpl) => (
                <option key={tpl.id} value={tpl.id}>
                  {tpl.name}
                </option>
              ))}
            </select>

            {showNewTemplateForm && (
              <div className="flex items-center gap-2 pt-1">
                <input
                  type="text"
                  value={newTemplateName}
                  onChange={(e) => setNewTemplateName(e.target.value)}
                  placeholder="Nombre de la plantilla (ej. Clientes VIP)"
                  aria-label="Nombre de la nueva plantilla"
                  className="flex-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white"
                />
                <button
                  type="button"
                  onClick={handleSaveNewTemplate}
                  className="px-3 py-1.5 rounded-lg bg-[#1E5EFF] text-white font-semibold"
                >
                  Guardar
                </button>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
              <span className="text-[11px] text-[#5B6770] mr-1">Variables:</span>
              {DYNAMIC_VARS.map((token) => (
                <button
                  key={token}
                  type="button"
                  onClick={() => handleInsertVariable(token)}
                  className="px-2 py-0.5 rounded-md bg-white border border-slate-200 hover:border-[#1E5EFF] text-[#1E5EFF] font-mono text-[10px] font-semibold"
                >
                  {token}
                </button>
              ))}
            </div>
          </div>

          {/* Message Textarea */}
          <div>
            <div className="flex items-center justify-between mb-1">
              <label
                htmlFor="send-invoice-message"
                className="font-semibold text-[#1B1F24]"
              >
                Mensaje *
              </label>
              <button
                type="button"
                onClick={() => {
                  setSelectedTemplateId('');
                  setMessage(buildDefaultInvoiceMessage(invoice, storeConfig.businessName));
                }}
                className="text-[11px] font-semibold text-[#1E5EFF] hover:underline"
              >
                Restaurar mensaje por defecto
              </button>
            </div>
            <textarea
              id="send-invoice-message"
              rows={4}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              aria-invalid={Boolean(messageError)}
              aria-describedby="send-message-error"
              className={`w-full px-3 py-2 rounded-xl border bg-white text-[#1B1F24] leading-relaxed focus:outline-none focus-visible:ring-2 ${
                messageError
                  ? 'border-[#F04438] focus-visible:ring-[#F04438]/30'
                  : 'border-slate-200 focus:border-[#1E5EFF] focus-visible:ring-[#1E5EFF]/25'
              }`}
            />
            {messageError && (
              <p id="send-message-error" aria-live="polite" className="text-[11px] text-[#F04438] mt-1">
                {messageError}
              </p>
            )}
          </div>

          {/* Attachments */}
          <div className="flex flex-wrap items-center gap-4 pt-1">
            <label className="inline-flex items-center gap-2 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={attachedPdf}
                onChange={(e) => setAttachedPdf(e.target.checked)}
                className="w-4 h-4 accent-[#1E5EFF] rounded"
              />
              <span className="font-medium text-[#1B1F24]">Adjuntar PDF de la factura</span>
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={attachedXml}
                onChange={(e) => setAttachedXml(e.target.checked)}
                className="w-4 h-4 accent-[#1E5EFF] rounded"
              />
              <span className="font-medium text-[#1B1F24]">Adjuntar XML</span>
            </label>
          </div>

          {/* WhatsApp Web Button & Simulated Preview */}
          {needsWhatsApp && (
            <div className="rounded-xl border border-[#A6F4C5] bg-[#ECFDF3]/60 p-3 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-[#067647] font-semibold">
                  <MessageCircle size={15} />
                  <span>Vista previa WhatsApp Web (+57)</span>
                </div>
                <button
                  type="button"
                  onClick={() => setShowWhatsAppWebPreview((prev) => !prev)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#25D366] hover:bg-[#1FB858] text-white font-semibold text-[11px] transition-colors"
                >
                  <WhatsAppIcon size={13} />
                  <span>Abrir WhatsApp Web</span>
                </button>
              </div>

              {showWhatsAppWebPreview && (
                <div className="bg-white rounded-xl border border-[#A6F4C5] p-3 space-y-2">
                  <p className="text-[11px] font-semibold text-[#0A2540]">
                    Enlace generado (simulación WhatsApp Web):
                  </p>
                  <p className="font-mono text-[10px] text-[#067647] bg-[#F7F9FC] p-2 rounded-lg break-all border border-slate-200">
                    {waUrl}
                  </p>
                  <div className="p-2.5 rounded-lg bg-[#DCF8C6] text-[#1B1F24] text-[11px] whitespace-pre-wrap">
                    {renderInvoiceMessageTemplate(message, invoice, storeConfig.businessName)}
                  </div>
                  <div className="flex justify-end">
                    <a
                      href={waUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#067647] hover:underline"
                    >
                      <ExternalLink size={12} />
                      <span>Ir a enlace wa.me en nueva pestaña</span>
                    </a>
                  </div>
                </div>
              )}
            </div>
          )}

          </div>

          {/* Actions Footer */}
          <div className="shrink-0 px-5 py-3.5 bg-white border-t border-slate-200 flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              disabled={isSending}
              className="w-full sm:w-auto px-5 py-3 sm:py-2.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-[#5B6770] transition-colors"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={!canSubmit}
              className="w-full sm:w-auto px-5 py-3 sm:py-2.5 rounded-xl bg-[#1E5EFF] hover:bg-[#164BE0] disabled:bg-slate-300 disabled:cursor-not-allowed text-white text-xs font-bold inline-flex items-center justify-center gap-2 transition-colors"
            >
              {isSending ? (
                <>
                  <Loader2 size={15} className="animate-spin" />
                  <span>Enviando factura…</span>
                </>
              ) : (
                <>
                  <Send size={14} />
                  <span>Enviar</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
