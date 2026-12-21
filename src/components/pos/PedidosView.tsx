import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  Clock,
  Eye,
  FileImage,
  Loader2,
  PackageCheck,
  ScanText,
  Sparkles,
  Trash2,
  Truck,
  Upload,
  X,
} from 'lucide-react';
import {
  EstadoPedido,
  OrigenFechaPedido,
  PedidoLlegada,
  UsuarioInterno,
} from '../../types/pos';
import { compressPedidoImage, splitDataUrl } from '../../utils/imageUtils';
import { deletePedidoFoto, getPedidoFoto, savePedidoFoto } from '../../utils/indexedDb';
import { getNowColombiaInput, parsePedidoOcrText } from '../../utils/pedidoParser';
import { filterPedidos } from '../../utils/posLogic';

interface PedidosViewProps {
  pedidos: PedidoLlegada[];
  currentUser: UsuarioInterno;
  onSavePedido: (pedido: PedidoLlegada) => void;
  onUpdatePedido: (pedido: PedidoLlegada) => void;
  onDeletePedido: (id: string) => void;
  onNotify: (type: 'success' | 'error' | 'warning' | 'info', msg: string) => void;
}

function formatFechaHoraDisplay(value: string): string {
  if (!value) return '—';
  const [datePart, timePart] = value.split('T');
  if (!datePart) return value;
  const [y, m, d] = datePart.split('-');
  if (!y || !m || !d) return value;
  return `${d}/${m}/${y}${timePart ? ` · ${timePart.slice(0, 5)}` : ''}`;
}

export function PedidosView({
  pedidos,
  currentUser,
  onSavePedido,
  onUpdatePedido,
  onDeletePedido,
  onNotify,
}: PedidosViewProps) {
  // Upload & extraction state
  const [previewDataUrl, setPreviewDataUrl] = useState<string | null>(null);
  const [previewKb, setPreviewKb] = useState<number>(0);
  const [previewMime, setPreviewMime] = useState<string>('image/jpeg');
  const [isCompressing, setIsCompressing] = useState(false);
  const [isRunningOcr, setIsRunningOcr] = useState(false);
  const [ocrProgress, setOcrProgress] = useState<number>(0);
  const [isRunningAi, setIsRunningAi] = useState(false);
  const [readerNotice, setReaderNotice] = useState<string>('');
  const [metodoLectura, setMetodoLectura] = useState<'ocr' | 'ia' | 'manual'>('manual');

  // Editable form state
  const [proveedor, setProveedor] = useState('');
  const [productosNotas, setProductosNotas] = useState('');
  const [valorTotalStr, setValorTotalStr] = useState('');
  const [fechaHoraLlegada, setFechaHoraLlegada] = useState(() => getNowColombiaInput());
  const [origenFecha, setOrigenFecha] = useState<OrigenFechaPedido>('sistema');
  const [estadoInicial, setEstadoInicial] = useState<EstadoPedido>('Pendiente / En camino');

  // History filters & photo viewer
  const [filtroEstado, setFiltroEstado] = useState<'Todos' | EstadoPedido>('Todos');
  const [filtroFecha, setFiltroFecha] = useState('');
  const [busqueda, setBusqueda] = useState('');
  const [fotoUrls, setFotoUrls] = useState<Record<string, string>>({});
  const [zoomFotoUrl, setZoomFotoUrl] = useState<string | null>(null);
  const [zoomTitle, setZoomTitle] = useState('');

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);

  // Load thumbnails from IndexedDB for visible orders with fotoId
  useEffect(() => {
    let active = true;
    const missing = pedidos.filter((p) => p.fotoId && !fotoUrls[p.fotoId]);
    if (missing.length === 0) return;

    Promise.all(
      missing.map(async (p) => {
        if (!p.fotoId) return null;
        const url = await getPedidoFoto(p.fotoId);
        return url ? ([p.fotoId, url] as const) : null;
      })
    ).then((entries) => {
      if (!active) return;
      const valid = entries.filter((e): e is readonly [string, string] => e !== null);
      if (valid.length === 0) return;
      setFotoUrls((prev) => {
        const next = { ...prev };
        for (const [id, url] of valid) next[id] = url;
        return next;
      });
    });

    return () => {
      active = false;
    };
  }, [pedidos, fotoUrls]);

  const filteredPedidos = useMemo(
    () =>
      filterPedidos(pedidos, {
        estado: filtroEstado,
        fecha: filtroFecha,
        busqueda,
      }),
    [pedidos, filtroEstado, filtroFecha, busqueda]
  );

  const pendingCount = useMemo(
    () => pedidos.filter((p) => p.estado === 'Pendiente / En camino').length,
    [pedidos]
  );

  const resetForm = () => {
    setPreviewDataUrl(null);
    setPreviewKb(0);
    setReaderNotice('');
    setMetodoLectura('manual');
    setProveedor('');
    setProductosNotas('');
    setValorTotalStr('');
    setFechaHoraLlegada(getNowColombiaInput());
    setOrigenFecha('sistema');
    setEstadoInicial('Pendiente / En camino');
    setOcrProgress(0);
  };

  const runLocalOcr = async (dataUrl: string) => {
    setIsRunningOcr(true);
    setOcrProgress(0);
    setReaderNotice('');
    try {
      const mod = await import('tesseract.js');
      const recognizeFn = mod.recognize || mod.default?.recognize;
      if (typeof recognizeFn !== 'function') {
        throw new Error('Módulo OCR no disponible.');
      }

      const result = await recognizeFn(dataUrl, 'spa', {
        logger: (m: { status?: string; progress?: number }) => {
          if (m.status === 'recognizing text' && typeof m.progress === 'number') {
            setOcrProgress(Math.round(m.progress * 100));
          }
        },
        errorHandler: () => {
          // Evita errores no controlados si el worker no puede descargar idioma offline
        },
      });

      const text = result?.data?.text?.trim() || '';
      if (!text) {
        setReaderNotice(
          'OCR local no detectó texto claro. Puedes intentar "Leer con IA" (si tienes internet) o llenar los campos manualmente.'
        );
        return;
      }

      const parsed = parsePedidoOcrText(text);
      if (parsed.proveedor) setProveedor(parsed.proveedor);
      if (parsed.productosNotas) setProductosNotas(parsed.productosNotas);
      if (parsed.valorTotal) setValorTotalStr(String(parsed.valorTotal));
      setFechaHoraLlegada(parsed.fechaHoraInput);
      setOrigenFecha(parsed.origenFecha);
      setMetodoLectura('ocr');
      setReaderNotice(
        'Texto leído con OCR local. Revisa y corrige cualquier dato si la foto está borrosa o escrita a mano.'
      );
      onNotify('success', 'Lectura OCR local completada. Revisa los datos antes de guardar.');
    } catch {
      setReaderNotice(
        'No se pudo cargar el OCR local en español (puede faltar conexión la primera vez). Puedes completar o editar el formulario manualmente sin problemas.'
      );
      onNotify('warning', 'OCR local no disponible ahora. Completa los datos manualmente.');
    } finally {
      setIsRunningOcr(false);
    }
  };

  const handleSelectImage = async (file?: File | null) => {
    if (!file) return;
    setIsCompressing(true);
    setReaderNotice('');
    try {
      const compressed = await compressPedidoImage(file, 1200, 0.7);
      setPreviewDataUrl(compressed.dataUrl);
      setPreviewMime(compressed.mimeType);
      setPreviewKb(compressed.approxKb);
      setFechaHoraLlegada(getNowColombiaInput());
      setOrigenFecha('sistema');
      onNotify(
        'info',
        `Foto comprimida (${compressed.width}×${compressed.height} px · ~${compressed.approxKb} KB). Ejecutando OCR local...`
      );
      await runLocalOcr(compressed.dataUrl);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'No se pudo procesar la imagen.';
      onNotify('error', msg);
    } finally {
      setIsCompressing(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
      if (cameraInputRef.current) cameraInputRef.current.value = '';
    }
  };

  const handleReadWithAi = async () => {
    if (!previewDataUrl) {
      onNotify('warning', 'Sube primero una foto del pedido o remisión.');
      return;
    }

    const split = splitDataUrl(previewDataUrl);
    if (!split) {
      onNotify('error', 'Formato de imagen inválido.');
      return;
    }

    setIsRunningAi(true);
    setReaderNotice('');
    try {
      const resp = await fetch('/api/pedidos/leer-ia', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          base64: split.base64,
          mimeType: previewMime || split.mimeType,
        }),
      });

      if (resp.status === 404) {
        setReaderNotice(
          'Lectura con IA no disponible en modo escritorio local; usa OCR local o completa los datos manualmente.'
        );
        onNotify('warning', 'Lectura con IA no disponible en modo escritorio local.');
        return;
      }

      const payload = (await resp.json().catch(() => null)) as {
        ok?: boolean;
        error?: string;
        data?: {
          proveedor?: string;
          productosNotas?: string;
          valorTotal?: number | null;
          fechaYmd?: string;
          hora24?: string;
        };
      } | null;

      if (!resp.ok || !payload?.ok || !payload.data) {
        const msg =
          payload?.error ||
          'Lectura con IA no disponible en este momento; usa OCR local o completa los datos manualmente.';
        setReaderNotice(msg);
        onNotify('warning', msg);
        return;
      }

      const d = payload.data;
      if (d.proveedor) setProveedor(d.proveedor);
      if (d.productosNotas) setProductosNotas(d.productosNotas);
      if (d.valorTotal && d.valorTotal > 0) setValorTotalStr(String(Math.round(d.valorTotal)));

      const fallbackNow = getNowColombiaInput();
      const [fbDate, fbTime] = fallbackNow.split('T');
      const hasFotoDateTime = Boolean(d.fechaYmd || d.hora24);
      setFechaHoraLlegada(`${d.fechaYmd || fbDate}T${d.hora24 || fbTime}`);
      setOrigenFecha(hasFotoDateTime ? 'foto' : 'sistema');
      setMetodoLectura('ia');
      setReaderNotice(
        'Lectura con IA completada. Revisa siempre proveedor, productos, valor y fecha antes de guardar.'
      );
      onNotify('success', 'Datos extraídos con IA. Verifica antes de guardar.');
    } catch {
      setReaderNotice(
        'Lectura con IA no disponible en modo escritorio local o sin internet; usa OCR local o completa los datos manualmente.'
      );
      onNotify(
        'warning',
        'Lectura con IA no disponible; usa OCR local o completa manualmente.'
      );
    } finally {
      setIsRunningAi(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!proveedor.trim()) {
      onNotify('error', 'Ingresa el proveedor o remitente del pedido.');
      return;
    }

    const id = `ped-${Date.now()}`;
    let fotoId: string | undefined;
    if (previewDataUrl) {
      try {
        fotoId = `foto-${id}`;
        await savePedidoFoto(fotoId, previewDataUrl);
        setFotoUrls((prev) => ({ ...prev, [fotoId as string]: previewDataUrl }));
      } catch {
        fotoId = undefined;
        onNotify('warning', 'El registro se guardará sin foto (IndexedDB no disponible).');
      }
    }

    const parsedTotal = Number(valorTotalStr.replace(/[^\d]/g, ''));
    const nowCol = getNowColombiaInput();
    const nuevo: PedidoLlegada = {
      id,
      proveedor: proveedor.trim(),
      productosNotas: productosNotas.trim() || 'Sin detalle adicional',
      valorTotal: Number.isFinite(parsedTotal) && parsedTotal > 0 ? Math.round(parsedTotal) : undefined,
      fechaHoraLlegada: fechaHoraLlegada || nowCol,
      origenFecha,
      estado: estadoInicial,
      fotoId,
      fotoPesoKb: fotoId ? previewKb : undefined,
      metodoLectura,
      creadoPor: currentUser.nombre,
      creadoEn: new Date().toISOString(),
      ...(estadoInicial === 'Recibido'
        ? { recibidoPor: currentUser.nombre, recibidoEn: nowCol }
        : {}),
    };

    onSavePedido(nuevo);
    resetForm();
  };

  const handleMarkReceived = (pedido: PedidoLlegada) => {
    onUpdatePedido({
      ...pedido,
      estado: 'Recibido',
      recibidoPor: currentUser.nombre,
      recibidoEn: getNowColombiaInput(),
    });
  };

  const handleDelete = async (pedido: PedidoLlegada) => {
    if (pedido.fotoId) {
      await deletePedidoFoto(pedido.fotoId);
    }
    onDeletePedido(pedido.id);
  };

  const openZoom = async (pedido: PedidoLlegada) => {
    if (!pedido.fotoId) return;
    let url = fotoUrls[pedido.fotoId];
    if (!url) {
      const loaded = await getPedidoFoto(pedido.fotoId);
      if (loaded) {
        url = loaded;
        setFotoUrls((prev) => ({ ...prev, [pedido.fotoId as string]: loaded }));
      }
    }
    if (!url) {
      onNotify('warning', 'No se encontró la imagen guardada localmente.');
      return;
    }
    setZoomTitle(`${pedido.proveedor} · ${formatFechaHoraDisplay(pedido.fechaHoraLlegada)}`);
    setZoomFotoUrl(url);
  };

  return (
    <div className="w-full p-3 lg:p-4 space-y-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-xl font-bold text-[#0A2540]">Pedidos / Llegadas</h2>
          <p className="text-sm text-[#5B6770]">
            Registra mercancía en camino o recibida con foto comprimida en IndexedDB, OCR local sin internet e IA opcional.
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-[#FFFAEB] border border-[#FEC84B] text-[#B54708] text-xs font-bold tabular-nums">
          <Truck size={14} />
          {pendingCount} pendiente(s) / en camino
        </span>
      </div>

      {/* Registration Card */}
      <form
        onSubmit={handleSubmit}
        className="bg-white rounded-xl border border-slate-200 p-3.5 lg:p-4 shadow-xs grid grid-cols-1 lg:grid-cols-12 gap-4"
      >
        {/* Left: Photo upload + preview + hybrid reader buttons */}
        <div className="lg:col-span-5 space-y-2.5">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            className="hidden"
            onChange={(e) => handleSelectImage(e.target.files?.[0])}
          />
          <input
            ref={cameraInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            capture="environment"
            className="hidden"
            onChange={(e) => handleSelectImage(e.target.files?.[0])}
          />

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={isCompressing || isRunningOcr}
              onClick={() => fileInputRef.current?.click()}
              className="flex-1 min-h-[38px] px-3 py-1.5 rounded-xl bg-[#EAF1FF] hover:bg-[#DCE6FA] border border-[#DCE6FA] text-[#1E5EFF] text-xs font-bold inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
            >
              <Upload size={14} />
              <span>Subir foto</span>
            </button>
            <button
              type="button"
              disabled={isCompressing || isRunningOcr}
              onClick={() => cameraInputRef.current?.click()}
              className="flex-1 min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-[#0A2540] text-xs font-bold inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
            >
              <Camera size={14} />
              <span>Tomar foto</span>
            </button>
          </div>

          <div className="rounded-xl border border-dashed border-slate-300 bg-[#F7F9FC] min-h-[160px] flex flex-col items-center justify-center p-2.5 overflow-hidden relative">
            {previewDataUrl ? (
              <>
                <img
                  src={previewDataUrl}
                  alt="Vista previa del pedido"
                  className="max-h-48 w-auto object-contain rounded-lg border border-slate-200 bg-white"
                />
                <div className="mt-2 flex items-center justify-between w-full text-[11px] text-[#5B6770] px-1">
                  <span className="font-mono">Comprimida ~{previewKb} KB (IndexedDB)</span>
                  <button
                    type="button"
                    onClick={() => {
                      setPreviewDataUrl(null);
                      setPreviewKb(0);
                      setReaderNotice('');
                    }}
                    className="text-[#B42318] font-bold hover:underline"
                  >
                    Quitar foto
                  </button>
                </div>
              </>
            ) : (
              <div className="text-center p-4 space-y-1">
                <FileImage size={28} className="mx-auto text-slate-400" />
                <p className="text-xs font-semibold text-[#0A2540]">
                  Sube una remisión, recibo o nota (PNG, JPG, WEBP)
                </p>
                <p className="text-[11px] text-[#5B6770]">
                  Se redimensiona y comprime automáticamente antes de guardarse.
                </p>
              </div>
            )}
          </div>

          {previewDataUrl && (
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={isRunningOcr || isRunningAi}
                onClick={() => runLocalOcr(previewDataUrl)}
                className="flex-1 min-h-[36px] px-2.5 py-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-[#0A2540] text-xs font-bold inline-flex items-center justify-center gap-1.5 whitespace-nowrap disabled:opacity-60"
              >
                {isRunningOcr ? (
                  <Loader2 size={14} className="animate-spin text-[#1E5EFF]" />
                ) : (
                  <ScanText size={14} className="text-[#1E5EFF]" />
                )}
                <span>
                  {isRunningOcr
                    ? `OCR local ${ocrProgress}%`
                    : 'Reintentar OCR local'}
                </span>
              </button>
              <button
                type="button"
                disabled={isRunningAi || isRunningOcr}
                onClick={handleReadWithAi}
                className="flex-1 min-h-[36px] px-2.5 py-1.5 rounded-xl bg-[#0A2540] hover:bg-[#163A5F] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 whitespace-nowrap disabled:opacity-60"
              >
                {isRunningAi ? (
                  <Loader2 size={14} className="animate-spin" />
                ) : (
                  <Sparkles size={14} />
                )}
                <span>
                  {isRunningAi ? 'Leyendo...' : 'Leer con IA (mano/borrosa)'}
                </span>
              </button>
            </div>
          )}

          {readerNotice && (
            <p
              role="status"
              className="text-[11px] leading-snug rounded-xl border border-[#DCE6FA] bg-[#EAF1FF]/70 text-[#0A2540] px-3 py-2"
            >
              {readerNotice}
            </p>
          )}
        </div>

        {/* Right: Editable mandatory review form */}
        <div className="lg:col-span-7 space-y-2.5 text-sm">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-1 border-b border-slate-100">
            <h3 className="text-sm font-bold text-[#0A2540]">
              Revisión de datos del pedido
            </h3>
            <span
              className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                origenFecha === 'foto'
                  ? 'bg-[#ECFDF3] border border-[#ABEFC6] text-[#027A48]'
                  : 'bg-[#F2F4F7] border border-slate-300 text-[#344054]'
              }`}
            >
              <Clock size={12} />
              {origenFecha === 'foto'
                ? 'Detectada en la foto'
                : 'Generada por el sistema (hora de Colombia)'}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label htmlFor="ped-proveedor" className="block text-xs font-semibold text-slate-700 mb-1">
                Proveedor / remitente *
              </label>
              <input
                id="ped-proveedor"
                type="text"
                required
                value={proveedor}
                onChange={(e) => setProveedor(e.target.value)}
                placeholder="Ej: Distribuidora La Escolar"
                className="w-full h-9 px-3 rounded-lg border border-slate-300 text-sm focus:border-[#1E5EFF] focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="ped-valor" className="block text-xs font-semibold text-slate-700 mb-1">
                Valor total (COP, opcional)
              </label>
              <input
                id="ped-valor"
                type="number"
                min={0}
                value={valorTotalStr}
                onChange={(e) => setValorTotalStr(e.target.value)}
                placeholder="Ej: 185000"
                className="w-full h-9 px-3 rounded-lg border border-slate-300 text-sm tabular-nums focus:border-[#1E5EFF] focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label htmlFor="ped-fecha" className="block text-xs font-semibold text-slate-700 mb-1">
                Fecha y hora de llegada (Colombia)
              </label>
              <input
                id="ped-fecha"
                type="datetime-local"
                value={fechaHoraLlegada}
                onChange={(e) => {
                  setFechaHoraLlegada(e.target.value);
                  setOrigenFecha('sistema');
                }}
                className="w-full h-9 px-3 rounded-lg border border-slate-300 text-sm tabular-nums focus:border-[#1E5EFF] focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="ped-estado" className="block text-xs font-semibold text-slate-700 mb-1">
                Estado inicial
              </label>
              <select
                id="ped-estado"
                value={estadoInicial}
                onChange={(e) => setEstadoInicial(e.target.value as EstadoPedido)}
                className="w-full h-9 px-3 rounded-lg border border-slate-300 bg-white text-sm"
              >
                <option value="Pendiente / En camino">Pendiente / En camino</option>
                <option value="Recibido">Recibido</option>
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="ped-notas" className="block text-xs font-semibold text-slate-700 mb-1">
              Productos / notas
            </label>
            <textarea
              id="ped-notas"
              rows={3}
              value={productosNotas}
              onChange={(e) => setProductosNotas(e.target.value)}
              placeholder="Ej: 2 cajas esferos azules, 5 resmas carta..."
              className="w-full p-2.5 rounded-lg border border-slate-300 text-sm focus:border-[#1E5EFF] focus:outline-none"
            />
          </div>

          <p className="text-[11px] text-[#5B6770]">
            Revisa siempre los datos antes de guardar, especialmente si la nota está escrita a mano o la foto está borrosa.
          </p>

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={resetForm}
              className="px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-xs font-bold text-[#1B1F24]"
            >
              Limpiar
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-[#1E5EFF] hover:bg-[#164BE0] text-white text-xs font-bold inline-flex items-center gap-1.5"
            >
              <PackageCheck size={15} />
              <span>Guardar pedido</span>
            </button>
          </div>
        </div>
      </form>

      {/* Filters */}
      <div className="bg-white border border-slate-200 rounded-xl p-3 flex flex-wrap items-center gap-2">
        <input
          type="search"
          value={busqueda}
          onChange={(e) => setBusqueda(e.target.value)}
          placeholder="Buscar por proveedor, producto o persona..."
          className="flex-1 min-w-[200px] h-9 px-3 rounded-lg border border-slate-200 bg-[#F5F7FA] text-sm focus:bg-white focus:border-[#1E5EFF] focus:outline-none"
        />
        <select
          aria-label="Filtrar por estado"
          value={filtroEstado}
          onChange={(e) => setFiltroEstado(e.target.value as 'Todos' | EstadoPedido)}
          className="h-9 px-3 rounded-lg border border-slate-200 bg-white text-xs font-bold text-[#0A2540]"
        >
          <option value="Todos">Todos los estados</option>
          <option value="Pendiente / En camino">Pendiente / En camino</option>
          <option value="Recibido">Recibido</option>
        </select>
        <input
          type="date"
          aria-label="Filtrar por fecha"
          value={filtroFecha}
          onChange={(e) => setFiltroFecha(e.target.value)}
          className="h-9 px-2.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-[#0A2540]"
        />
        {filtroFecha && (
          <button
            type="button"
            onClick={() => setFiltroFecha('')}
            className="text-xs font-bold text-[#1E5EFF] hover:underline"
          >
            Quitar fecha
          </button>
        )}
      </div>

      {/* History Table */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-xs sm:text-sm text-left">
            <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-[#5B6770]">
              <tr>
                <th className="py-2 px-3">Foto</th>
                <th className="py-2 px-3">Proveedor / Detalle</th>
                <th className="py-2 px-3">Fecha y origen</th>
                <th className="py-2 px-3 text-right">Valor</th>
                <th className="py-2 px-3">Estado / Recepción</th>
                <th className="py-2 px-3 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {filteredPedidos.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-[#5B6770]">
                    No hay pedidos registrados con los filtros actuales.
                  </td>
                </tr>
              ) : (
                filteredPedidos.map((p) => {
                  const thumb = p.fotoId ? fotoUrls[p.fotoId] : undefined;
                  return (
                    <tr key={p.id} className="hover:bg-slate-50/70 align-top">
                      <td className="py-2 px-3">
                        {p.fotoId ? (
                          <button
                            type="button"
                            onClick={() => openZoom(p)}
                            aria-label={`Ampliar foto de ${p.proveedor}`}
                            className="w-11 h-11 rounded-lg border border-slate-200 overflow-hidden bg-slate-100 flex items-center justify-center hover:ring-2 hover:ring-[#1E5EFF]"
                          >
                            {thumb ? (
                              <img src={thumb} alt={p.proveedor} className="w-full h-full object-cover" />
                            ) : (
                              <Eye size={14} className="text-slate-500" />
                            )}
                          </button>
                        ) : (
                          <span className="inline-flex w-11 h-11 rounded-lg border border-dashed border-slate-200 items-center justify-center text-[10px] text-slate-400">
                            Sin foto
                          </span>
                        )}
                      </td>
                      <td className="py-2 px-3 max-w-[260px]">
                        <p className="font-bold text-[#0A2540]">{p.proveedor}</p>
                        <p className="text-xs text-[#5B6770] whitespace-pre-line line-clamp-2">
                          {p.productosNotas}
                        </p>
                      </td>
                      <td className="py-2 px-3 whitespace-nowrap">
                        <p className="font-semibold text-[#0A2540] tabular-nums">
                          {formatFechaHoraDisplay(p.fechaHoraLlegada)}
                        </p>
                        <span
                          className={`inline-block mt-0.5 px-1.5 py-0.5 rounded text-[10px] font-bold ${
                            p.origenFecha === 'foto'
                              ? 'bg-[#ECFDF3] text-[#027A48]'
                              : 'bg-slate-100 text-[#475467]'
                          }`}
                        >
                          {p.origenFecha === 'foto'
                            ? 'Detectada en la foto'
                            : 'Sistema (Colombia)'}
                        </span>
                      </td>
                      <td className="py-2 px-3 text-right tabular-nums font-bold text-[#0A2540] whitespace-nowrap">
                        {p.valorTotal ? `$${p.valorTotal.toLocaleString('es-CO')}` : '—'}
                      </td>
                      <td className="py-2 px-3 whitespace-nowrap">
                        {p.estado === 'Recibido' ? (
                          <div>
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-[#ECFDF3] border border-[#ABEFC6] text-[#027A48] text-xs font-bold">
                              <CheckCircle2 size={12} />
                              Recibido
                            </span>
                            {p.recibidoPor && (
                              <p className="text-[10px] text-[#5B6770] mt-0.5">
                                {p.recibidoPor} · {formatFechaHoraDisplay(p.recibidoEn || '')}
                              </p>
                            )}
                          </div>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-[#FFFAEB] border border-[#FEC84B] text-[#B54708] text-xs font-bold">
                            <Truck size={12} />
                            Pendiente / En camino
                          </span>
                        )}
                      </td>
                      <td className="py-2 px-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          {p.estado !== 'Recibido' && (
                            <button
                              type="button"
                              onClick={() => handleMarkReceived(p)}
                              className="px-2.5 py-1 rounded-lg bg-[#EAF1FF] hover:bg-[#DCE6FA] text-[#1E5EFF] text-xs font-bold"
                            >
                              Marcar recibido
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleDelete(p)}
                            aria-label={`Eliminar pedido de ${p.proveedor}`}
                            className="p-1.5 rounded-lg text-[#B42318] hover:bg-[#FEF3F2]"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Zoom Modal */}
      {zoomFotoUrl && (
        <div
          className="fixed inset-0 z-50 bg-[#0A2540]/75 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-[95vw] max-w-2xl max-h-[90vh] flex flex-col overflow-hidden">
            <div className="px-4 py-2.5 border-b border-slate-200 flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-[#0A2540] truncate">{zoomTitle}</h3>
              <button
                type="button"
                onClick={() => setZoomFotoUrl(null)}
                aria-label="Cerrar imagen ampliada"
                className="p-1.5 rounded-lg hover:bg-slate-100 text-[#5B6770]"
              >
                <X size={18} />
              </button>
            </div>
            <div className="flex-1 min-h-0 overflow-auto p-3 bg-slate-100 flex items-center justify-center">
              <img
                src={zoomFotoUrl}
                alt={zoomTitle}
                className="max-w-full max-h-[75vh] object-contain rounded-lg shadow-sm"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
