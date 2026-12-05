import type {
  BanquetMenuCategorySpec,
  BanquetMenuDishItem,
  BanquetMenuSpecification,
  DietaryTag,
  MenuPackageMaster,
  RateBillingType,
} from '../types';

export type CanonicalRateBillingType = 'F&B Fullstack' | 'Hall Rental';

export const CANONICAL_RATE_BILLING_TYPES: CanonicalRateBillingType[] = [
  'F&B Fullstack',
  'Hall Rental',
];

export const CANONICAL_MENU_CATEGORIES = ['Veg', 'Non-Veg', 'Mixed'] as const;

/**
 * Maps canonical and legacy billing labels to exact VenuQ billing modes:
 * 'Hall Rental' or 'F&B Fullstack'.
 */
export function normalizeRateBillingType(raw?: RateBillingType | string): CanonicalRateBillingType {
  const lower = String(raw || '').trim().toLowerCase();
  if (lower.includes('hall rent') || lower === 'hall rental') {
    return 'Hall Rental';
  }
  return 'F&B Fullstack';
}

export function isHallRentalBillingMode(raw?: RateBillingType | string): boolean {
  return normalizeRateBillingType(raw) === 'Hall Rental';
}

export interface MasterBanquetMenuPreset {
  id: string;
  name: string;
  tier: 'Silver' | 'Gold' | 'Platinum' | 'Custom';
  recommendedMenuCategory: 'Veg' | 'Non-Veg' | 'Mixed';
  categories: BanquetMenuCategorySpec[];
}

export const MASTER_BANQUET_MENU_PRESETS: MasterBanquetMenuPreset[] = [
  {
    id: 'preset-silver-banquet',
    name: 'Silver Banquet Package',
    tier: 'Silver',
    recommendedMenuCategory: 'Veg',
    categories: [
      {
        id: 'cat-sil-bev',
        categoryName: 'Welcome Beverages',
        items: [
          { id: 'sil-bev-1', name: 'Fresh Mint & Lime Cooler', dietary: 'Veg' },
          { id: 'sil-bev-2', name: 'Spiced Guava Mocktail', dietary: 'Veg' },
        ],
      },
      {
        id: 'cat-sil-str',
        categoryName: 'Starters',
        items: [
          { id: 'sil-str-1', name: 'Paneer Tikka Angara', dietary: 'Veg' },
          { id: 'sil-str-2', name: 'Crispy Corn Salt & Pepper', dietary: 'Veg' },
          { id: 'sil-str-3', name: 'Hara Bhara Kebab', dietary: 'Veg' },
        ],
      },
      {
        id: 'cat-sil-main',
        categoryName: 'Main Course',
        items: [
          { id: 'sil-main-1', name: 'Paneer Butter Masala', dietary: 'Veg' },
          { id: 'sil-main-2', name: 'Subz Diwani Handi', dietary: 'Veg' },
          { id: 'sil-main-3', name: 'Dal Tadka Lasooni', dietary: 'Veg' },
          { id: 'sil-main-4', name: 'Subz Dum Biryani', dietary: 'Veg' },
        ],
      },
      {
        id: 'cat-sil-acc',
        categoryName: 'Accompaniments',
        items: [
          { id: 'sil-acc-1', name: 'Assorted Indian Breads (Naan, Roti, Kulcha)', dietary: 'Veg' },
          { id: 'sil-acc-2', name: 'Burani Raita & Garden Green Salad', dietary: 'Veg' },
        ],
      },
      {
        id: 'cat-sil-des',
        categoryName: 'Desserts',
        items: [
          { id: 'sil-des-1', name: 'Warm Gulab Jamun', dietary: 'Veg' },
          { id: 'sil-des-2', name: 'Choice of Artisanal Ice Cream', dietary: 'Veg' },
        ],
      },
    ],
  },
  {
    id: 'preset-gold-banquet',
    name: 'Gold Banquet Package',
    tier: 'Gold',
    recommendedMenuCategory: 'Mixed',
    categories: [
      {
        id: 'cat-gold-bev',
        categoryName: 'Welcome Beverages',
        items: [
          { id: 'gold-bev-1', name: 'Tender Coconut & Basil Elixir', dietary: 'Veg' },
          { id: 'gold-bev-2', name: 'Watermelon & Rose Spritz', dietary: 'Veg' },
        ],
      },
      {
        id: 'cat-gold-str',
        categoryName: 'Starters',
        items: [
          { id: 'gold-str-1', name: 'Tandoori Malai Broccoli', dietary: 'Veg' },
          { id: 'gold-str-2', name: 'Achari Paneer Tikka', dietary: 'Veg' },
          { id: 'gold-str-3', name: 'Murgh Malai Kebab', dietary: 'Non-Veg' },
          { id: 'gold-str-4', name: 'Amritsari Fish Goujons', dietary: 'Non-Veg' },
        ],
      },
      {
        id: 'cat-gold-main',
        categoryName: 'Main Course',
        items: [
          { id: 'gold-main-1', name: 'Chettinad Chicken Masala', dietary: 'Non-Veg' },
          { id: 'gold-main-2', name: 'Malabar Fish Curry', dietary: 'Non-Veg' },
          { id: 'gold-main-3', name: 'Paneer Lababdar', dietary: 'Veg' },
          { id: 'gold-main-4', name: 'Slow-Simmered Dal Makhani', dietary: 'Veg' },
          { id: 'gold-main-5', name: 'Awadhi Mutton Dum Biryani', dietary: 'Non-Veg' },
        ],
      },
      {
        id: 'cat-gold-acc',
        categoryName: 'Accompaniments',
        items: [
          { id: 'gold-acc-1', name: 'Butter Naan, Garlic Naan & Malabar Parotta', dietary: 'Veg' },
          { id: 'gold-acc-2', name: 'Mirchi Ka Salan, Onion Raita & Roasted Papad', dietary: 'Veg' },
        ],
      },
      {
        id: 'cat-gold-des',
        categoryName: 'Desserts',
        items: [
          { id: 'gold-des-1', name: 'Elaneer Payasam', dietary: 'Veg' },
          { id: 'gold-des-2', name: 'Shahi Tukda with Pistachio Rabri', dietary: 'Veg' },
          { id: 'gold-des-3', name: 'Matka Kulfi', dietary: 'Veg' },
        ],
      },
    ],
  },
  {
    id: 'preset-platinum-banquet',
    name: 'Platinum Banquet Package',
    tier: 'Platinum',
    recommendedMenuCategory: 'Mixed',
    categories: [
      {
        id: 'cat-plat-bev',
        categoryName: 'Welcome Beverages',
        items: [
          { id: 'plat-bev-1', name: 'Signature Saffron Badam Thandai', dietary: 'Veg' },
          { id: 'plat-bev-2', name: 'Smoked Berry & Rosemary Mocktail', dietary: 'Veg' },
          { id: 'plat-bev-3', name: 'Freshly Pressed Pomegranate & Ginger Shot', dietary: 'Veg' },
        ],
      },
      {
        id: 'cat-plat-str',
        categoryName: 'Starters',
        items: [
          { id: 'plat-str-1', name: 'Truffle Wild Mushroom Galouti', dietary: 'Veg' },
          { id: 'plat-str-2', name: 'Stuffed Bharwan Tandoori Paneer', dietary: 'Veg' },
          { id: 'plat-str-3', name: 'Pepper Roast Mutton Chukka', dietary: 'Non-Veg' },
          { id: 'plat-str-4', name: 'Tawa Garlic Butter Tiger Prawns', dietary: 'Non-Veg' },
          { id: 'plat-str-5', name: 'Chargrilled Lamb Seekh Kebab', dietary: 'Non-Veg' },
        ],
      },
      {
        id: 'cat-plat-main',
        categoryName: 'Main Course',
        items: [
          { id: 'plat-main-1', name: 'Nalli Nihari Slow-Braised', dietary: 'Non-Veg' },
          { id: 'plat-main-2', name: 'Murgh Makhani Old Delhi Style', dietary: 'Non-Veg' },
          { id: 'plat-main-3', name: 'Meen Kuzhambu Claypot', dietary: 'Non-Veg' },
          { id: 'plat-main-4', name: 'Kaju Paneer Khoya Korma', dietary: 'Veg' },
          { id: 'plat-main-5', name: '24-Hour Dal Bukhara', dietary: 'Veg' },
          { id: 'plat-main-6', name: 'Thalassery Mutton Dum Biryani', dietary: 'Non-Veg' },
        ],
      },
      {
        id: 'cat-plat-acc',
        categoryName: 'Accompaniments',
        items: [
          { id: 'plat-acc-1', name: 'Live Assorted Tandoori Bread Basket & Appam', dietary: 'Veg' },
          { id: 'plat-acc-2', name: 'Mediterranean Mezze & Chaat Salad Bar', dietary: 'Veg' },
          { id: 'plat-acc-3', name: 'Artisanal Pickles, Chutneys & Curd Rice', dietary: 'Veg' },
        ],
      },
      {
        id: 'cat-plat-des',
        categoryName: 'Desserts',
        items: [
          { id: 'plat-des-1', name: 'Live Crispy Kesar Jalebi with Rabri', dietary: 'Veg' },
          { id: 'plat-des-2', name: 'Belgian Dark Chocolate Mousse Torte', dietary: 'Veg' },
          { id: 'plat-des-3', name: 'Rasmalai Tres Leches', dietary: 'Veg' },
          { id: 'plat-des-4', name: 'Seasonal Exotic Fruit Platter', dietary: 'Veg' },
        ],
      },
    ],
  },
];

let uidCounter = 1;
const makeId = (prefix: string) => `${prefix}-${Date.now().toString(36)}-${uidCounter++}`;

export function cloneBanquetMenuSpec(spec?: BanquetMenuSpecification): BanquetMenuSpecification {
  if (!spec) {
    return { categories: [] };
  }
  return {
    presetId: spec.presetId,
    presetName: spec.presetName,
    lockedAtPublish: spec.lockedAtPublish,
    publishedSnapshotAt: spec.publishedSnapshotAt,
    categories: (spec.categories || []).map(cat => ({
      id: cat.id || makeId('cat'),
      categoryName: cat.categoryName,
      items: (cat.items || []).map(item => ({
        id: item.id || makeId('dish'),
        name: item.name,
        dietary: item.dietary === 'Non-Veg' ? 'Non-Veg' : 'Veg',
      })),
    })),
  };
}

export function loadMasterMenuPreset(presetId: string, unitPackages: MenuPackageMaster[] = []): BanquetMenuSpecification | null {
  const builtin = MASTER_BANQUET_MENU_PRESETS.find(p => p.id === presetId);
  if (builtin) {
    return {
      presetId: builtin.id,
      presetName: builtin.name,
      categories: builtin.categories.map(cat => ({
        id: makeId('cat'),
        categoryName: cat.categoryName,
        items: cat.items.map(item => ({
          id: makeId('dish'),
          name: item.name,
          dietary: item.dietary,
        })),
      })),
    };
  }

  const pkg = unitPackages.find(p => p.id === presetId);
  if (!pkg) return null;

  const isNonVegPackage = String(pkg.category || '').toLowerCase().includes('non');
  const rawSegments = (pkg.courseDetails || '')
    .split(',')
    .map(s => s.trim().replace(/\.$/, ''))
    .filter(Boolean);

  const items: BanquetMenuDishItem[] = rawSegments.map(segment => {
    const lower = segment.toLowerCase();
    const isDishNonVeg =
      isNonVegPackage &&
      /(chicken|mutton|fish|prawn|lamb|egg|non-veg|meat|murgh|meen|seafood)/i.test(lower);
    return {
      id: makeId('dish'),
      name: segment,
      dietary: isDishNonVeg ? 'Non-Veg' : 'Veg',
    };
  });

  return {
    presetId: pkg.id,
    presetName: pkg.name,
    categories: [
      {
        id: makeId('cat'),
        categoryName: 'Curated Banquet Courses',
        items,
      },
    ],
  };
}

export function addMenuCategory(
  spec: BanquetMenuSpecification,
  categoryName: string
): BanquetMenuSpecification {
  const cleanName = categoryName.trim() || 'New Course Category';
  return {
    ...spec,
    categories: [
      ...(spec.categories || []),
      {
        id: makeId('cat'),
        categoryName: cleanName,
        items: [],
      },
    ],
  };
}

export function renameMenuCategory(
  spec: BanquetMenuSpecification,
  categoryId: string,
  newName: string
): BanquetMenuSpecification {
  return {
    ...spec,
    categories: (spec.categories || []).map(cat =>
      cat.id === categoryId ? { ...cat, categoryName: newName } : cat
    ),
  };
}

export function deleteMenuCategory(
  spec: BanquetMenuSpecification,
  categoryId: string
): BanquetMenuSpecification {
  return {
    ...spec,
    categories: (spec.categories || []).filter(cat => cat.id !== categoryId),
  };
}

export function addDishItem(
  spec: BanquetMenuSpecification,
  categoryId: string,
  name = '',
  dietary: DietaryTag = 'Veg'
): BanquetMenuSpecification {
  return {
    ...spec,
    categories: (spec.categories || []).map(cat =>
      cat.id === categoryId
        ? {
            ...cat,
            items: [
              ...cat.items,
              {
                id: makeId('dish'),
                name,
                dietary,
              },
            ],
          }
        : cat
    ),
  };
}

export function updateDishItemName(
  spec: BanquetMenuSpecification,
  categoryId: string,
  itemId: string,
  name: string
): BanquetMenuSpecification {
  return {
    ...spec,
    categories: (spec.categories || []).map(cat =>
      cat.id === categoryId
        ? {
            ...cat,
            items: cat.items.map(item => (item.id === itemId ? { ...item, name } : item)),
          }
        : cat
    ),
  };
}

export function toggleDishItemDietary(
  spec: BanquetMenuSpecification,
  categoryId: string,
  itemId: string,
  explicitDietary?: DietaryTag
): BanquetMenuSpecification {
  return {
    ...spec,
    categories: (spec.categories || []).map(cat =>
      cat.id === categoryId
        ? {
            ...cat,
            items: cat.items.map(item =>
              item.id === itemId
                ? {
                    ...item,
                    dietary: explicitDietary || (item.dietary === 'Veg' ? 'Non-Veg' : 'Veg'),
                  }
                : item
            ),
          }
        : cat
    ),
  };
}

export function moveDishItem(
  spec: BanquetMenuSpecification,
  categoryId: string,
  itemId: string,
  direction: 'up' | 'down'
): BanquetMenuSpecification {
  return {
    ...spec,
    categories: (spec.categories || []).map(cat => {
      if (cat.id !== categoryId) return cat;
      const idx = cat.items.findIndex(item => item.id === itemId);
      if (idx === -1) return cat;
      const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
      if (targetIdx < 0 || targetIdx >= cat.items.length) return cat;
      const nextItems = [...cat.items];
      const [moved] = nextItems.splice(idx, 1);
      nextItems.splice(targetIdx, 0, moved);
      return { ...cat, items: nextItems };
    }),
  };
}

export function deleteDishItem(
  spec: BanquetMenuSpecification,
  categoryId: string,
  itemId: string
): BanquetMenuSpecification {
  return {
    ...spec,
    categories: (spec.categories || []).map(cat =>
      cat.id === categoryId
        ? { ...cat, items: cat.items.filter(item => item.id !== itemId) }
        : cat
    ),
  };
}

export function countBanquetMenuDishes(spec?: BanquetMenuSpecification): {
  categoryCount: number;
  totalDishes: number;
  vegCount: number;
  nonVegCount: number;
} {
  const categories = spec?.categories || [];
  let totalDishes = 0;
  let vegCount = 0;
  let nonVegCount = 0;
  for (const cat of categories) {
    for (const item of cat.items || []) {
      if (!item.name.trim()) continue;
      totalDishes += 1;
      if (item.dietary === 'Non-Veg') nonVegCount += 1;
      else vegCount += 1;
    }
  }
  return {
    categoryCount: categories.length,
    totalDishes,
    vegCount,
    nonVegCount,
  };
}

export function lockMenuSpecForFP(
  spec: BanquetMenuSpecification | undefined,
  timestampIso: string
): BanquetMenuSpecification | undefined {
  if (!spec || !spec.categories || spec.categories.length === 0) return undefined;
  const cleanedCategories: BanquetMenuCategorySpec[] = spec.categories
    .map(cat => ({
      ...cat,
      categoryName: cat.categoryName.trim() || 'Banquet Course',
      items: (cat.items || [])
        .map(item => ({
          ...item,
          name: item.name.trim(),
          dietary: (item.dietary === 'Non-Veg' ? 'Non-Veg' : 'Veg') as DietaryTag,
        }))
        .filter(item => item.name.length > 0),
    }))
    .filter(cat => cat.items.length > 0 || cat.categoryName.length > 0);

  if (cleanedCategories.length === 0) return undefined;

  return {
    presetId: spec.presetId,
    presetName: spec.presetName,
    categories: cleanedCategories,
    lockedAtPublish: true,
    publishedSnapshotAt: timestampIso,
  };
}

export function flattenMenuSpecToStrings(spec?: BanquetMenuSpecification): string[] {
  if (!spec?.categories) return [];
  const lines: string[] = [];
  for (const cat of spec.categories) {
    for (const item of cat.items || []) {
      if (!item.name.trim()) continue;
      lines.push(`${cat.categoryName}: ${item.name.trim()} [${item.dietary}]`);
    }
  }
  return lines;
}
