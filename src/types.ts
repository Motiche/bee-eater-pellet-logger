export type Language = 'fa' | 'en';
export type TabKey = 'pellets' | 'export';

export const COLONY_SITES = ['Ancient Hill', 'Airport', 'Farming Pool'] as const;
export type ColonySite = (typeof COLONY_SITES)[number];

export const SITE_CODES: Record<ColonySite, string> = {
  'Ancient Hill': 'AH',
  Airport: 'AP',
  'Farming Pool': 'FP',
};

export const PELLET_CONDITIONS = [
  'Intact',
  'Fragmented',
  'Very fragmented',
] as const;
export type PelletCondition = (typeof PELLET_CONDITIONS)[number];

export interface DatePresetOption {
  id: string;
  value: string;
  isCustom?: boolean;
}

export interface SpeciesPresetOption {
  id: string;
  scientificName: string;
  label_fa?: string;
  label_en?: string;
  family?: string;
  order?: InsectOrder;  
  isCustom?: boolean;
}

export const INSECT_ORDERS = [
  'Hymenoptera',
  'Coleoptera',
  'Odonata',
  'Lepidoptera',
  'Diptera',
  'Heteroptera',
  'Orthoptera',
  'Dermaptera',
  'Neuroptera',
  'Auchenorrhyncha–Homoptera',
  'Other-Unidentified',
] as const;
export type InsectOrder = (typeof INSECT_ORDERS)[number];

export const BODY_PARTS = [
  'Head',
  'Mandibles',
  'Elytra',
  'Wing',
  'Leg',
  'Thorax',
  'Abdomen fragment',
  'Genitalia',
  'Other',
] as const;
export type BodyPart = (typeof BODY_PARTS)[number];

export const COMMON_FAMILIES_BY_ORDER: Partial<Record<InsectOrder, string[]>> = {
  Hymenoptera: ['Apidae', 'Vespidae', 'Sphecidae', 'Crabronidae', 'Formicidae', 'Halictidae'],
  Coleoptera: ['Scarabaeidae', 'Carabidae', 'Tenebrionidae', 'Buprestidae', 'Cerambycidae', 'Coccinellidae'],
  Odonata: ['Libellulidae', 'Aeshnidae', 'Gomphidae', 'Coenagrionidae'],
  Lepidoptera: ['Nymphalidae', 'Pieridae', 'Noctuidae', 'Sphingidae'],
  Diptera: ['Asilidae', 'Syrphidae', 'Tabanidae', 'Muscidae'],
  Heteroptera: ['Pentatomidae', 'Coreidae', 'Lygaeidae'],
  Orthoptera: ['Acrididae', 'Tettigoniidae', 'Gryllidae'],
  'Auchenorrhyncha–Homoptera': ['Cicadidae', 'Cercopidae', 'Cicadellidae'],
};

export const DEFAULT_SPECIES_OPTIONS: SpeciesPresetOption[] = [
  { id: 'sp_apis_mellifera', scientificName: 'Apis mellifera', label_fa: 'زنبور عسل', label_en: 'Western honeybee', family: 'Apidae', order: 'Hymenoptera' },
  { id: 'sp_vespa_orientalis', scientificName: 'Vespa orientalis', label_fa: 'زنبور قرمز خاوری', label_en: 'Oriental hornet', family: 'Vespidae', order: 'Hymenoptera' },
  { id: 'sp_vespa_crabro', scientificName: 'Vespa crabro', label_fa: 'زنبور سرخ', label_en: 'European hornet', family: 'Vespidae', order: 'Hymenoptera' },
  { id: 'sp_vespula_germanica', scientificName: 'Vespula germanica', label_fa: 'زنبور زرد', label_en: 'German wasp', family: 'Vespidae', order: 'Hymenoptera' },
  { id: 'sp_polistes_dominula', scientificName: 'Polistes dominula', label_fa: 'زنبور کاغذی', label_en: 'Paper wasp', family: 'Vespidae', order: 'Hymenoptera' },
  { id: 'sp_xylocopa_violacea', scientificName: 'Xylocopa violacea', label_fa: 'زنبور نجار بنفش', label_en: 'Violet carpenter bee', family: 'Apidae', order: 'Hymenoptera' },
  { id: 'sp_bombus_terrestris', scientificName: 'Bombus terrestris', label_fa: 'زنبور مخملی', label_en: 'Buff-tailed bumblebee', family: 'Apidae', order: 'Hymenoptera' },
  { id: 'sp_halictus_spp', scientificName: 'Halictus spp.', label_fa: 'زنبور عرق‌خوار', label_en: 'Sweat bee', family: 'Halictidae', order: 'Hymenoptera' },
  { id: 'sp_anax_imperator', scientificName: 'Anax imperator', label_fa: 'آسیابک امپراتور', label_en: 'Emperor dragonfly', family: 'Aeshnidae', order: 'Odonata' },
  { id: 'sp_sympetrum_striolatum', scientificName: 'Sympetrum striolatum', label_fa: 'سنجاقک قرمز', label_en: 'Common darter', family: 'Libellulidae', order: 'Odonata' },
  { id: 'sp_cetonia_aurata', scientificName: 'Cetonia aurata', label_fa: 'سوسک گل‌خوار سبز', label_en: 'Rose chafer', family: 'Scarabaeidae', order: 'Coleoptera' },
  { id: 'sp_calliptamus_italicus', scientificName: 'Calliptamus italicus', label_fa: 'ملخ ایتالیایی', label_en: 'Italian locust', family: 'Acrididae', order: 'Orthoptera' },
  { id: 'sp_cicada_orni', scientificName: 'Cicada orni', label_fa: 'زنجره', label_en: 'Manna cicada', family: 'Cicadidae', order: 'Auchenorrhyncha–Homoptera' },
];

export interface PelletLog {
  id: string;
  pellet_id: string;
  date_collected: string;
  colony_site: ColonySite;
  pellet_condition: PelletCondition | '';
  length_mm: number | null;
  diameter_mm: number | null;
  weight_g_dry: number;
  photo_base64: string;
  notes: string;
  created_at: string;
}

export interface IdentificationEntry {
  id: string;
  pellet_id: string;
  order: InsectOrder;
  family: string;
  species: string;
  body_parts_used: BodyPart[];
  mni: number | null;
  photo_base64: string;
  notes: string;
  created_at: string;
}

export interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'info';
  text: string;
}
