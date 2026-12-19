/**
 * Kompres foto produk di browser agar aman disimpan ke Firestore
 * (< 350 KB base64 JPEG) dan tetap tajam di katalog mobile maupun flyer.
 */
export function compressProductImage(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Gagal membaca file gambar produk.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Format gambar tidak didukung. Gunakan JPG, PNG, atau WebP.'));
      img.onload = () => {
        const renderAt = (maxDim: number, quality: number): string => {
          const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
          const w = Math.max(1, Math.round(img.width * scale));
          const h = Math.max(1, Math.round(img.height * scale));
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            throw new Error('Browser tidak mendukung pemrosesan gambar.');
          }
          ctx.fillStyle = '#FDFBF7';
          ctx.fillRect(0, 0, w, h);
          ctx.drawImage(img, 0, 0, w, h);
          return canvas.toDataURL('image/jpeg', quality);
        };

        try {
          let dataUrl = renderAt(820, 0.84);
          if (dataUrl.length > 340000) {
            dataUrl = renderAt(720, 0.74);
          }
          if (dataUrl.length > 350000) {
            dataUrl = renderAt(600, 0.65);
          }
          if (dataUrl.length > 365000) {
            reject(new Error('Ukuran foto terlalu besar setelah dikompres. Pilih foto dengan resolusi lebih kecil.'));
            return;
          }
          resolve(dataUrl);
        } catch (err) {
          reject(err instanceof Error ? err : new Error('Gagal memproses foto produk.'));
        }
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}
