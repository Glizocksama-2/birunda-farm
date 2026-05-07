export const FARM_CATALOG = {
  agricultural: {
    label: 'Agricultural',
    items: {
      Hiring: ['Land', 'Equipment/Tools', 'Personnel'],
      Cultivation: ['Land', 'Equipment/Tools', 'Personnel'],
      Irrigation: ['Land', 'Equipment/Tools', 'Personnel'],
      Tilling: ['Land', 'Equipment/Tools', 'Personnel'],
      Harrowing: ['Land', 'Equipment/Tools', 'Personnel'],
      Planting: ['Land', 'Equipment/Tools', 'Personnel'],
      'Seedlings/Seeds': ['Land', 'Equipment/Tools', 'Personnel'],
      Maize: ['Land', 'Equipment/Tools', 'Personnel'],
      Millet: ['Land', 'Equipment/Tools', 'Personnel'],
      Sorghum: ['Land', 'Equipment/Tools', 'Personnel'],
      Beans: ['Land', 'Equipment/Tools', 'Personnel'],
      Sugarcane: ['Land', 'Equipment/Tools', 'Personnel'],
      'Napier Grass': ['Land', 'Equipment/Tools', 'Personnel'],
      'Boma Rhodes': ['Land', 'Equipment/Tools', 'Personnel'],
      'Top Dressing': ['Land', 'Equipment/Tools', 'Personnel'],
      Mulching: ['Land', 'Equipment/Tools', 'Personnel'],
      Fertilizer: ['DAP', 'UREA', 'CAN', 'NPK', 'Foliar'],
    },
  },
  transport: {
    label: 'Transport',
    items: {
      Fare: ['Ticket', 'Cash'],
      Taxi: ['Uber', 'Bolt', 'Farasi', 'Cash'],
    },
  },
  livestock: {
    label: 'Livestock',
    items: {
      Cattle: [
        'Boran',
        'Ayrshire',
        'Calf',
        'Heifer',
        'Bull',
        'Milk',
        'Holstein',
        'Jersey',
        'Girolando',
      ],
      Goats: ['Galla', 'Boer', 'Anglo-Nubian', 'Toggenburg', 'Alpine'],
      Sheep: ['Dorper', 'Suffolk', 'Merino', 'Ordinary'],
    },
  },
  poultry: {
    label: 'Poultry',
    items: {
      Chicken: [
        'Kuchi',
        'Indigenous',
        'Improved Kienyeji',
        'Layers',
        'KembRo',
        'Sasso',
        'Rainbow',
        'Broiler',
        'Kuroiler',
        'Sussex',
        'Rhode Island Red',
      ],
      Turkey: [
        'Bourbon Red',
        'Magpie',
        'Bronze',
        'Norfolk Black',
        'White Holland',
        'Ocellated',
        'Royal Palm',
      ],
      Geese: [
        'Pilgrim',
        'Egyptian',
        'African',
        'American',
        'Buff Back/Grey Back',
        'Chinese',
        'Toulouse',
      ],
      'Guinea Fowl': ['Vulturine', 'White Breasted', 'Crested', 'Black', 'Plumed'],
      Ducks: [
        'Domestic',
        'Mallard',
        'Marbled',
        'Alabio',
        'Magpie',
        'Abacot',
        'Aylesbury',
        'Campbell',
        'Cayuga',
      ],
    },
  },
}

export const CATEGORY_OPTIONS = Object.entries(FARM_CATALOG).map(([value, group]) => ({
  value,
  label: group.label,
}))

export const ACTIVITY_SUGGESTIONS = [
  'Purchase',
  'Sale',
  'Labour',
  'Maintenance',
  'Feeding',
  'Veterinary care',
  'Field work',
  'Harvesting',
  'Delivery',
  'Repairs',
  'Other',
]

export function getItemsForCategory(category) {
  return Object.keys(FARM_CATALOG[category]?.items ?? {})
}

export function getTypesForSelection(category, item) {
  return FARM_CATALOG[category]?.items?.[item] ?? []
}

export function getCategoryLabel(category) {
  return FARM_CATALOG[category]?.label ?? category
}

export function categoryKeyFromLabel(label) {
  const normalized = String(label).trim().toLowerCase()
  const match = CATEGORY_OPTIONS.find(
    (option) => option.value === normalized || option.label.toLowerCase() === normalized,
  )
  return match?.value ?? 'agricultural'
}
