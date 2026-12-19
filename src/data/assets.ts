import type { ProductCategory } from '../types';

export const BAKERY_ASSETS = {
  hero: '/src/assets/images/bakery_storefront_hero_1797673744619.jpg',
  chocoCookie: '/src/assets/images/cookie_choco_chunk_1797673744887.jpg',
  regalPudding: '/src/assets/images/pudding_regal_coklat_1797673745632.jpg',
  matchaCookie: '/src/assets/images/cookie_matcha_white_1797673745066.jpg',
  hampersBox: '/src/assets/images/hampers_gift_box_1797673745598.jpg',
} as const;

export function getDefaultImageByCategory(category: ProductCategory): string {
  switch (category) {
    case 'Puding':
      return BAKERY_ASSETS.regalPudding;
    case 'Hampers':
      return BAKERY_ASSETS.hampersBox;
    default:
      return BAKERY_ASSETS.chocoCookie;
  }
}

export const PRODUCT_IMAGE_PRESETS = [
  { label: 'Choco Chunk Cookies', url: BAKERY_ASSETS.chocoCookie },
  { label: 'Matcha White Cookies', url: BAKERY_ASSETS.matchaCookie },
  { label: 'Puding Regal Coklat', url: BAKERY_ASSETS.regalPudding },
  { label: 'Hampers Gift Box', url: BAKERY_ASSETS.hampersBox },
];
