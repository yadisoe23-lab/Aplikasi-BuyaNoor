import { useEffect, useState } from 'react';
import { Cookie } from 'lucide-react';
import type { ProductCategory } from '../types';
import { getDefaultImageByCategory } from '../data/assets';

interface ProductImageProps {
  src?: string;
  alt: string;
  category: ProductCategory;
  className?: string;
}

export function ProductImage({ src, alt, category, className = '' }: ProductImageProps) {
  const [failed, setFailed] = useState(false);
  const resolved = src && src.trim().length > 0 ? src : getDefaultImageByCategory(category);

  useEffect(() => {
    setFailed(false);
  }, [resolved]);

  if (failed) {
    return (
      <div
        className={`bg-[#F7F1E7] flex flex-col items-center justify-center text-[#9C5312] gap-2 p-4 ${className}`}
        role="img"
        aria-label={alt}
      >
        <Cookie className="w-8 h-8 opacity-75" />
        <span className="text-xs font-medium text-[#6B5B53] text-center line-clamp-2">{alt}</span>
      </div>
    );
  }

  return (
    <img
      src={resolved}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`object-cover bg-[#F7F1E7] ${className}`}
    />
  );
}
