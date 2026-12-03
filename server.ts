import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import { createServer as createViteServer } from 'vite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;

interface FacturarItemPayload {
  productId?: string;
  name?: string;
  sku?: string;
  quantity?: number;
  unitPrice?: number;
  ivaRate?: number;
}

interface FacturarRequestBody {
  numeroFactura?: string;
  establecimiento?: {
    nit?: string;
    nombre?: string;
  };
  cliente?: {
    name?: string;
    documentType?: string;
    documentNumber?: string;
  };
  productos?: FacturarItemPayload[];
  items?: FacturarItemPayload[];
  subtotal?: number;
  iva?: number;
  total?: number;
  metodoPago?: string;
}

function buildDianCufe(seed: string): string {
  return crypto
    .createHash('sha384')
    .update(`${seed}-${Date.now()}-${crypto.randomBytes(8).toString('hex')}`)
    .digest('hex');
}

async function startServer() {
  const app = express();

  app.use(express.json({ limit: '2mb' }));

  app.use('/api', (req: Request, res: Response, next: NextFunction) => {
    res.header('Access-Control-Allow-Origin', '*');
    res.header('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.header('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    if (req.method === 'OPTIONS') {
      res.sendStatus(204);
      return;
    }
    next();
  });

  app.post('/api/facturar', (req: Request, res: Response) => {
    const body = (req.body || {}) as FacturarRequestBody;
    const productos = Array.isArray(body.productos)
      ? body.productos
      : Array.isArray(body.items)
        ? body.items
        : [];

    if (productos.length === 0) {
      res.status(400).json({
        ok: false,
        error: 'Debes enviar al menos un producto para emitir la factura electrónica.',
      });
      return;
    }

    const numeroFactura = body.numeroFactura || `FE-${Math.floor(100000 + Math.random() * 900000)}`;
    const nit = body.establecimiento?.nit || '901.482.310-7';
    const total = typeof body.total === 'number' ? body.total : 0;
    const cufe = buildDianCufe(`${numeroFactura}|${nit}|${total}|${productos.length}`);

    res.status(200).json({
      ok: true,
      estado: 'Aceptada',
      numeroFactura,
      cufe,
      fechaEmision: new Date().toISOString(),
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
    console.log(`CandyFe server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start CandyFe server:', err);
  process.exit(1);
});
