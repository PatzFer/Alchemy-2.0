/** Haalt bestanden op die via "Delen → Alchemy" binnenkwamen (zie public/share-handler.js) en maakt de inbox leeg. */
export async function takeSharedFiles(): Promise<File[]> {
  if (typeof caches === 'undefined') return [];
  try {
    const cache = await caches.open('alchemy-share-inbox');
    const keys = await cache.keys();
    const files: File[] = [];
    for (const key of keys) {
      const res = await cache.match(key);
      if (res) {
        const blob = await res.blob();
        const name = decodeURIComponent(res.headers.get('x-file-name') || 'gedeeld');
        files.push(new File([blob], name, { type: res.headers.get('content-type') || blob.type }));
      }
      await cache.delete(key);
    }
    return files;
  } catch {
    return [];
  }
}

export function isCsvFile(file: File): boolean {
  return /\.csv$/i.test(file.name) || /csv|comma-separated|ms-excel/i.test(file.type) || file.type === 'text/plain';
}
