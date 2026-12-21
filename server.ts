import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import { GoogleGenAI } from '@google/genai';
import { createServer as createViteServer } from 'vite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;

interface VentaItemPayload {
  productId?: string;
  descripcion?: string;
  cantidad?: number;
  valorUnitario?: number;
}

interface VentaRequestBody {
  numeroTicket?: number;
  clienteNombre?: string;
  metodoPago?: 'Efectivo' | 'Transferencia' | 'Fiado';
  items?: VentaItemPayload[];
  montoRecibido?: number;
}

async function startServer() {
  const app = express();

  app.use(express.json({ limit: '6mb' }));

  app.use('/api', (req: Request, res: Response, next: NextFunction) => {
    res.header('Access-Control-Allow-Origin', '*');
    res.header('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.header('Access-Control-Allow-Headers', 'Content-Type');
    if (req.method === 'OPTIONS') {
      res.sendStatus(204);
      return;
    }
    next();
  });

  app.get('/api/salud', (_req: Request, res: Response) => {
    res.json({
      ok: true,
      establecimiento: 'MISELANEA Y PAPELERIA CANDYFE',
      regimen: 'Código 49 - No responsable de IVA',
      fecha: new Date().toISOString(),
    });
  });

  // Registro interno de venta — SIN IVA y SIN integración DIAN
  app.post('/api/ventas', (req: Request, res: Response) => {
    const body = (req.body || {}) as VentaRequestBody;
    const items = Array.isArray(body.items) ? body.items : [];

    if (items.length === 0) {
      res.status(400).json({
        ok: false,
        error: 'Agrega al menos un producto para registrar la venta.',
      });
      return;
    }

    const total = items.reduce((sum, item) => {
      const qty = Math.max(0, Number(item.cantidad) || 0);
      const unit = Math.max(0, Math.round(Number(item.valorUnitario) || 0));
      return sum + Math.round(qty * unit);
    }, 0);

    const numeroTicket = Number(body.numeroTicket) || 126;
    const ticketFormateado = `Ticket #${String(numeroTicket).padStart(6, '0')}`;
    const metodoPago = body.metodoPago || 'Efectivo';
    const montoRecibido =
      metodoPago === 'Efectivo' ? Math.max(0, Math.round(Number(body.montoRecibido) || 0)) : total;
    const vueltas = metodoPago === 'Efectivo' ? Math.max(0, montoRecibido - total) : 0;

    res.status(200).json({
      ok: true,
      numeroTicket,
      ticketFormateado,
      metodoPago,
      total,
      montoRecibido,
      vueltas,
      fechaVenta: new Date().toISOString(),
      nota: 'Comprobante interno de control. No discrimina IVA ni constituye factura electrónica.',
    });
  });

  // Lectura opcional con IA para notas a mano o fotos borrosas de pedidos/llegadas
  app.post('/api/pedidos/leer-ia', async (req: Request, res: Response) => {
    const apiKey = process.env.GEMINI_API_KEY?.trim();
    if (!apiKey) {
      res.status(503).json({
        ok: false,
        error:
          'La lectura con IA no está configurada en este entorno. Usa OCR local o completa los datos manualmente.',
      });
      return;
    }

    const body = (req.body || {}) as { base64?: string; mimeType?: string };
    const base64 = typeof body.base64 === 'string' ? body.base64.trim() : '';
    const mimeType =
      typeof body.mimeType === 'string' && /^image\/(png|jpe?g|webp)$/i.test(body.mimeType)
        ? body.mimeType.toLowerCase() === 'image/jpg'
          ? 'image/jpeg'
          : body.mimeType.toLowerCase()
        : 'image/jpeg';

    if (!base64) {
      res.status(400).json({
        ok: false,
        error: 'Sube una imagen válida (PNG, JPG o WEBP) antes de leer con IA.',
      });
      return;
    }

    try {
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
      });

      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        store: false,
        system_instruction:
          'Eres un asistente para una miscelánea y papelería en Colombia. Lee la foto de una remisión, recibo o nota de pedido (impresa o a mano). Extrae proveedor/remitente, lista clara de productos o notas, valor total numérico en COP (sin puntos ni símbolos) si aparece, fecha en formato YYYY-MM-DD solo si es claramente legible y hora en formato HH:mm (24h) solo si es claramente legible. Si no ves fecha u hora con certeza, deja esos campos vacíos.',
        input: [
          {
            type: 'image',
            mime_type: mimeType,
            data: base64,
          },
          {
            type: 'text',
            text: 'Extrae los datos del pedido o llegada de mercancía en formato JSON.',
          },
        ],
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              proveedor: { type: 'string' },
              productosNotas: { type: 'string' },
              valorTotal: { type: 'number' },
              fechaYmd: { type: 'string' },
              hora24: { type: 'string' },
              textoCrudo: { type: 'string' },
            },
            required: ['proveedor', 'productosNotas', 'valorTotal', 'fechaYmd', 'hora24', 'textoCrudo'],
          },
        },
      });

      const raw = interaction.output_text?.trim();
      if (!raw) {
        res.status(502).json({
          ok: false,
          error: 'No se obtuvo texto legible de la imagen. Puedes completar los datos manualmente.',
        });
        return;
      }

      const parsed = JSON.parse(raw) as {
        proveedor?: string;
        productosNotas?: string;
        valorTotal?: number;
        fechaYmd?: string;
        hora24?: string;
        textoCrudo?: string;
      };

      res.status(200).json({
        ok: true,
        data: {
          proveedor: String(parsed.proveedor || '').trim(),
          productosNotas: String(parsed.productosNotas || '').trim(),
          valorTotal:
            typeof parsed.valorTotal === 'number' && parsed.valorTotal > 0
              ? Math.round(parsed.valorTotal)
              : null,
          fechaYmd: /^\d{4}-\d{2}-\d{2}$/.test(String(parsed.fechaYmd || ''))
            ? String(parsed.fechaYmd)
            : '',
          hora24: /^\d{2}:\d{2}$/.test(String(parsed.hora24 || '')) ? String(parsed.hora24) : '',
          textoCrudo: String(parsed.textoCrudo || '').trim(),
        },
      });
    } catch (err) {
      console.error('Error en /api/pedidos/leer-ia:', err);
      res.status(502).json({
        ok: false,
        error:
          'No se pudo procesar la imagen con IA en este momento. Usa OCR local o completa los datos manualmente.',
      });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.use((_req: Request, res: Response) => {
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build not found');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`CandyFe POS interno activo en http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Error iniciando el servidor de CandyFe:', err);
  process.exit(1);
});
