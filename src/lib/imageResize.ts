/** Verkleint een foto in de browser voor upload of als klein voorbeeldje. */
/** allowTall: een lange screenshot (bv. weegschaal-app) houdt zijn breedte, anders worden de cijfers onleesbaar. */
export function resizeImageFile(file: File, maxSide: number, quality = 0.85, allowTall = false): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('De foto kon niet gelezen worden.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Dit bestand is geen foto die ik kan openen.'));
      img.onload = () => {
        const tall = allowTall && img.height > img.width * 2;
        const scale = tall
          ? Math.min(1, 1000 / img.width, 8000 / img.height)
          : Math.min(1, maxSide / Math.max(img.width, img.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) return reject(new Error('De foto kon niet verwerkt worden.'));
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}
