import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import type { NextFunction, Request, Response } from 'express';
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

  app.use(express.json({ limit: '2mb' }));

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
