import {
  doc,
  serverTimestamp,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import { BAKERY_ASSETS } from '../data/assets';

export async function seedInitialStoreData(): Promise<void> {
  try {
    const batch = writeBatch(db);

    const products = [
      {
        id: 'prod_choco_chunk',
        name: 'Soft Cookies Choco Chunk',
        category: 'Cookies',
        price: 15000,
        hpp: 8500,
        margin: 76,
        stock: 24,
        sold: 18,
        lowStockThreshold: 6,
        isPublished: true,
        description: 'Cookies lembut dengan lelehan dark chocolate chunk dan taburan sea salt.',
        imageUrl: BAKERY_ASSETS.chocoCookie,
      },
      {
        id: 'prod_puding_regal',
        name: 'Puding Regal Coklat Lumer',
        category: 'Puding',
        price: 18000,
        hpp: 10000,
        margin: 80,
        stock: 10,
        sold: 14,
        lowStockThreshold: 5,
        isPublished: true,
        description: 'Lapisan puding cokelat lembut, vla butter vanila, dan biskuit regal renyah.',
        imageUrl: BAKERY_ASSETS.regalPudding,
      },
      {
        id: 'prod_matcha_white',
        name: 'Matcha White Choco Cookies',
        category: 'Cookies',
        price: 17000,
        hpp: 9500,
        margin: 79,
        stock: 4,
        sold: 11,
        lowStockThreshold: 5,
        isPublished: true,
        description: 'Perpaduan matcha wangi Jepang dengan potongan cokelat putih creamy.',
        imageUrl: BAKERY_ASSETS.matchaCookie,
      },
      {
        id: 'prod_hampers_duo',
        name: 'Hampers ManisKala Gift Box',
        category: 'Hampers',
        price: 85000,
        hpp: 52000,
        margin: 63,
        stock: 6,
        sold: 5,
        lowStockThreshold: 3,
        isPublished: true,
        description: 'Paket spesial isi aneka soft cookies & mini puding jar berpita rose.',
        imageUrl: BAKERY_ASSETS.hampersBox,
      },
    ];

    for (const p of products) {
      batch.set(doc(db, 'publicProducts', p.id), {
        name: p.name,
        category: p.category,
        price: p.price,
        stock: p.stock,
        sold: p.sold,
        lowStockThreshold: p.lowStockThreshold,
        isPublished: p.isPublished,
        description: p.description,
        imageUrl: p.imageUrl,
        updatedAt: serverTimestamp(),
      });
      batch.set(doc(db, 'productCosts', p.id), {
        productId: p.id,
        hpp: p.hpp,
        targetMargin: p.margin,
        lastBatchYield: 20,
        updatedAt: serverTimestamp(),
      });
    }

    const bmhpItems = [
      { id: 'bmhp_tepung', name: 'Tepung Terigu Protein Sedang', type: 'bahan', unit: 'gr', stock: 2500, minStock: 1000, unitCost: 15, supplier: 'Toko Bahan Kue Prima' },
      { id: 'bmhp_butter', name: 'Butter / Margarin Premium', type: 'bahan', unit: 'gr', stock: 450, minStock: 500, unitCost: 140, supplier: 'TBK Manis Jaya' },
      { id: 'bmhp_choco', name: 'Dark Choco Chunks', type: 'bahan', unit: 'gr', stock: 800, minStock: 400, unitCost: 130, supplier: 'TBK Manis Jaya' },
      { id: 'bmhp_gula', name: 'Gula Aren & Gula Pasir', type: 'bahan', unit: 'gr', stock: 1200, minStock: 500, unitCost: 30, supplier: 'Pasar Grosir' },
      { id: 'bmhp_box', name: 'Box Window Cookies', type: 'kemasan', unit: 'pcs', stock: 12, minStock: 15, unitCost: 2500, supplier: 'KemasanKita.id' },
      { id: 'bmhp_stiker', name: 'Stiker Logo Custom', type: 'kemasan', unit: 'pcs', stock: 120, minStock: 40, unitCost: 200, supplier: 'Percetakan Lokal' },
    ];

    for (const b of bmhpItems) {
      batch.set(doc(db, 'bmhpItems', b.id), {
        name: b.name,
        type: b.type,
        unit: b.unit,
        stock: b.stock,
        minStock: b.minStock,
        unitCost: b.unitCost,
        supplier: b.supplier,
        updatedAt: serverTimestamp(),
      });
    }

    const txs = [
      {
        id: 'tx_demo_1',
        orderNumber: 'MK-POS-1001',
        source: 'pos',
        customerName: 'Kak Nadia',
        items: [
          { productId: 'prod_choco_chunk', name: 'Soft Cookies Choco Chunk', category: 'Cookies', price: 15000, qty: 4 },
          { productId: 'prod_puding_regal', name: 'Puding Regal Coklat Lumer', category: 'Puding', price: 18000, qty: 2 },
        ],
        total: 96000,
        estimatedProfit: 42000,
        paymentMethod: 'qris',
      },
      {
        id: 'tx_demo_2',
        orderNumber: 'MK-ONL-1002',
        source: 'online',
        customerName: 'Bapak Dimas',
        items: [
          { productId: 'prod_hampers_duo', name: 'Hampers ManisKala Gift Box', category: 'Hampers', price: 85000, qty: 1 },
          { productId: 'prod_matcha_white', name: 'Matcha White Choco Cookies', category: 'Cookies', price: 17000, qty: 2 },
        ],
        total: 119000,
        estimatedProfit: 48000,
        paymentMethod: 'qris',
      },
    ];

    for (const t of txs) {
      const { id, ...txData } = t;
      batch.set(doc(db, 'transactions', id), {
        ...txData,
        createdAt: serverTimestamp(),
      });
    }

    batch.set(doc(db, 'notifications', 'notif_stock_matcha'), {
      type: 'product_low',
      title: 'Stok Produk Menipis',
      message: 'Matcha White Choco Cookies tersisa 4 pcs (batas minimum 5 pcs).',
      targetTab: 'stock-products',
      targetId: 'prod_matcha_white',
      isRead: false,
      createdAt: serverTimestamp(),
    });

    batch.set(doc(db, 'notifications', 'notif_bmhp_butter'), {
      type: 'bmhp_low',
      title: 'Stok BMHP Perlu Restock',
      message: 'Butter / Margarin Premium tersisa 450 gr (batas minimum 500 gr).',
      targetTab: 'stock-bmhp',
      targetId: 'bmhp_butter',
      isRead: false,
      createdAt: serverTimestamp(),
    });

    batch.set(doc(db, 'notifications', 'notif_bmhp_box'), {
      type: 'bmhp_low',
      title: 'Stok Kemasan Menipis',
      message: 'Box Window Cookies tersisa 12 pcs (batas minimum 15 pcs).',
      targetTab: 'stock-bmhp',
      targetId: 'bmhp_box',
      isRead: false,
      createdAt: serverTimestamp(),
    });

    batch.set(doc(db, 'publicStoreConfig', 'default'), {
      storeName: 'ManisKala.id',
      whatsappNumber: '6281234567890',
      instagramHandle: '@maniskala.id',
      promoText: 'Fresh from oven setiap hari • Ready Stock & Open PO',
      deliveryNote: 'Ambil di toko atau kirim instan/kurir lokal area kota.',
      isStoreOpen: true,
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'privateSettings', 'default'), {
      defaultLowStock: 5,
      soundEnabled: true,
      seededDemo: true,
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'seed_initial_store_data');
  }
}
