import { useState } from 'react';
import { Cookie } from 'lucide-react';
import { DEFAULT_STORE_LOGO } from '../data/assets';

interface StoreLogoProps {
  src?: string;
  alt?: string;
  className?: string;
}

export function StoreLogo({
  src,
  alt = 'Logo Toko',
  className = 'w-10 h-10 rounded-xl',
}: StoreLogoProps) {
  const [failed, setFailed] = useState(false);
  const effectiveSrc = !failed ? (src?.trim() || DEFAULT_STORE_LOGO) : '';
  const isDefault = !src?.trim();

  if (!effectiveSrc) {
    return (
      <div
        className={`bg-[#C26D1F] text-white flex items-center justify-center shrink-0 ${className}`}
      >
        <Cookie className="w-1/2 h-1/2" />
      </div>
    );
  }

  return (
    <div
      className={`overflow-hidden bg-[#FDFBF7] border border-[#EAE0D2] flex items-center justify-center shrink-0 ${className}`}
    >
      <img
        src={effectiveSrc}
        alt={alt}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className={`w-full h-full object-cover ${isDefault ? 'scale-[1.45]' : ''}`}
      />
    </div>
  );
}
