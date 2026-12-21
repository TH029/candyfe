/**
 * Almacenamiento local persistente en IndexedDB para imágenes comprimidas
 * (fotos de pedidos/llegadas y fotos de perfil de operadores) sin saturar localStorage.
 */

const DB_NAME = 'candyfe_pos_media_v1';
const DB_VERSION = 2;
const STORE_PEDIDOS = 'pedido_fotos';
const STORE_AVATARES = 'operador_avatares';
const STORE_PRODUCTOS = 'producto_fotos';

export type MediaStoreName = typeof STORE_PEDIDOS | typeof STORE_AVATARES | typeof STORE_PRODUCTOS;

function openMediaDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB no disponible en este entorno.'));
      return;
    }

    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_PEDIDOS)) {
        db.createObjectStore(STORE_PEDIDOS);
      }
      if (!db.objectStoreNames.contains(STORE_AVATARES)) {
        db.createObjectStore(STORE_AVATARES);
      }
      if (!db.objectStoreNames.contains(STORE_PRODUCTOS)) {
        db.createObjectStore(STORE_PRODUCTOS);
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('Error abriendo IndexedDB.'));
  });
}

async function putMedia(storeName: MediaStoreName, id: string, dataUrl: string): Promise<void> {
  const db = await openMediaDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    tx.objectStore(storeName).put(dataUrl, id);
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error || new Error('No se pudo guardar la imagen.'));
    };
  });
}

async function getMedia(storeName: MediaStoreName, id: string): Promise<string | null> {
  try {
    const db = await openMediaDb();
    return await new Promise((resolve) => {
      const tx = db.transaction(storeName, 'readonly');
      const req = tx.objectStore(storeName).get(id);
      req.onsuccess = () => {
        db.close();
        resolve(typeof req.result === 'string' ? req.result : null);
      };
      req.onerror = () => {
        db.close();
        resolve(null);
      };
    });
  } catch {
    return null;
  }
}

async function deleteMedia(storeName: MediaStoreName, id: string): Promise<void> {
  try {
    const db = await openMediaDb();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(storeName, 'readwrite');
      tx.objectStore(storeName).delete(id);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    });
  } catch {
    // Ignorar silenciosamente si IndexedDB no está disponible
  }
}

async function getAllMediaMap(storeName: MediaStoreName): Promise<Record<string, string>> {
  try {
    const db = await openMediaDb();
    return await new Promise((resolve) => {
      const tx = db.transaction(storeName, 'readonly');
      const store = tx.objectStore(storeName);
      const map: Record<string, string> = {};
      const req = store.openCursor();
      req.onsuccess = () => {
        const cursor = req.result;
        if (cursor) {
          if (typeof cursor.key === 'string' && typeof cursor.value === 'string') {
            map[cursor.key] = cursor.value;
          }
          cursor.continue();
        } else {
          db.close();
          resolve(map);
        }
      };
      req.onerror = () => {
        db.close();
        resolve({});
      };
    });
  } catch {
    return {};
  }
}

async function clearMediaStore(storeName: MediaStoreName): Promise<void> {
  try {
    const db = await openMediaDb();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(storeName, 'readwrite');
      tx.objectStore(storeName).clear();
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    });
  } catch {
    // Ignorar
  }
}

export const savePedidoFoto = (id: string, dataUrl: string) =>
  putMedia(STORE_PEDIDOS, id, dataUrl);
export const getPedidoFoto = (id: string) => getMedia(STORE_PEDIDOS, id);
export const deletePedidoFoto = (id: string) => deleteMedia(STORE_PEDIDOS, id);
export const getAllPedidoFotos = () => getAllMediaMap(STORE_PEDIDOS);
export const clearPedidoFotos = () => clearMediaStore(STORE_PEDIDOS);

export const saveOperadorAvatar = (id: string, dataUrl: string) =>
  putMedia(STORE_AVATARES, id, dataUrl);
export const getOperadorAvatar = (id: string) => getMedia(STORE_AVATARES, id);
export const deleteOperadorAvatar = (id: string) => deleteMedia(STORE_AVATARES, id);
export const getAllOperadorAvatares = () => getAllMediaMap(STORE_AVATARES);
export const clearOperadorAvatares = () => clearMediaStore(STORE_AVATARES);

export const saveProductoFoto = (id: string, dataUrl: string) =>
  putMedia(STORE_PRODUCTOS, id, dataUrl);
export const getProductoFoto = (id: string) => getMedia(STORE_PRODUCTOS, id);
export const deleteProductoFoto = (id: string) => deleteMedia(STORE_PRODUCTOS, id);
export const getAllProductoFotos = () => getAllMediaMap(STORE_PRODUCTOS);
export const clearProductoFotos = () => clearMediaStore(STORE_PRODUCTOS);

export async function restoreMediaMap(
  storeName: MediaStoreName,
  map: Record<string, string>
): Promise<number> {
  const entries = Object.entries(map).filter(
    ([key, val]) => typeof key === 'string' && key.length > 0 && typeof val === 'string' && val.startsWith('data:image/')
  );
  if (entries.length === 0) return 0;
  const db = await openMediaDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    const store = tx.objectStore(storeName);
    for (const [key, val] of entries) {
      store.put(val, key);
    }
    tx.oncomplete = () => {
      db.close();
      resolve(entries.length);
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error || new Error('No se pudieron restaurar las imágenes.'));
    };
  });
}
