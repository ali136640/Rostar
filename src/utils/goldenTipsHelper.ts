import {
  AGRICULTURAL_GOLDEN_TIPS,
  GoldenTipItem,
  TipCategory,
} from '../data/agriculturalGoldenTips';

const PREFIX_CATEGORY_MAP: Record<
  string,
  { category: TipCategory; label: string; icon: string; badge: string; season: string }
> = {
  orch: {
    category: 'orchard',
    label: 'باغداری و درختان میوه',
    icon: '🌳',
    badge: 'تغذیه باغی',
    season: 'پاییز و اواخر زمستان',
  },
  hp: {
    category: 'houseplants',
    label: 'گیاهان آپارتمانی و زینتی',
    icon: '🪴',
    badge: 'گیاه خانگی',
    season: 'تمام فصول',
  },
  gh: {
    category: 'greenhouse',
    label: 'گلخانه و صیفی‌جات',
    icon: '🍅',
    badge: 'گلخانه',
    season: 'ابتدا و طول دوره کشت',
  },
  soil: {
    category: 'soil_salinity',
    label: 'ترفندهای خاک‌شناسی و زیست‌فناوری',
    icon: '🪨',
    badge: 'اصلاح خاک',
    season: 'پاییز و بهار',
  },
  farm: {
    category: 'farming',
    label: 'زراعت، غلات و زعفران',
    icon: '🌾',
    badge: 'زراعت',
    season: 'پاییز و بهار',
  },
};

const SCRIPT_RE =
  /^نکته طلایی ([^:]+):\s*(.+?)\.\s+([\s\S]+?)\s+ترفند تخصصی [^:]+:\s*([\s\S]+?)\s+مراحل اجرا:\s*([\s\S]+?)\s+نکته احتیاطی مهم:\s*([\s\S]+)$/;

export function normalizeGoldenTipItem(raw: Partial<GoldenTipItem> & { id?: string }): GoldenTipItem | null {
  const id = String(raw?.id || '').trim();
  const title = String(raw?.title || '').trim();
  if (!id || !title) return null;
  const prefix = id.split('-')[0];
  const meta = PREFIX_CATEGORY_MAP[prefix] || PREFIX_CATEGORY_MAP.orch;
  const validCats = new Set<TipCategory>(['orchard', 'houseplants', 'greenhouse', 'soil_salinity', 'farming']);
  const category: TipCategory = validCats.has(raw.category as TipCategory)
    ? (raw.category as TipCategory)
    : meta.category;
  return {
    id,
    category,
    categoryLabel: String(raw.categoryLabel || meta.label).trim(),
    icon: String(raw.icon || meta.icon).trim() || meta.icon,
    badge: String(raw.badge || meta.badge).trim() || meta.badge,
    title,
    summary: String(raw.summary || '').trim(),
    goldenTrick: String(raw.goldenTrick || '').trim(),
    steps: Array.isArray(raw.steps) ? raw.steps.map((s) => String(s || '').trim()).filter(Boolean) : [],
    commonMistake: String(raw.commonMistake || '').trim(),
    bestSeason: String(raw.bestSeason || meta.season).trim(),
    recommendedProductId: String(raw.recommendedProductId || 'prod-vermicompost-grade-a').trim(),
    recommendedProductLabel: String(
      raw.recommendedProductLabel || 'ورمیکمپوست درجه ۱ صادراتی روستار'
    ).trim(),
  };
}

export function reconstructGoldenTipFromVoiceRecord(rec: {
  kind?: string;
  targetId?: string;
  scriptText?: string;
}): GoldenTipItem | null {
  if (!rec || rec.kind !== 'tip') return null;
  const targetId = String(rec.targetId || '').trim();
  const script = String(rec.scriptText || '').trim();
  if (!targetId || !script) return null;

  const prefix = targetId.split('-')[0];
  const meta = PREFIX_CATEGORY_MAP[prefix] || PREFIX_CATEGORY_MAP.orch;
  const m = script.match(SCRIPT_RE);
  if (!m) {
    return {
      id: targetId,
      category: meta.category,
      categoryLabel: meta.label,
      icon: meta.icon,
      badge: meta.badge,
      title: script.slice(0, 90),
      summary: script,
      goldenTrick: script,
      steps: [],
      commonMistake: 'مصرف بیش از اندازه یا عدم بررسی رطوبت خاک',
      bestSeason: meta.season,
      recommendedProductId: 'prod-vermicompost-grade-a',
      recommendedProductLabel: 'ورمیکمپوست درجه ۱ صادراتی روستار',
    };
  }

  return {
    id: targetId,
    category: meta.category,
    categoryLabel: m[1].trim() || meta.label,
    icon: meta.icon,
    badge: meta.badge,
    title: m[2].trim(),
    summary: m[3].trim(),
    goldenTrick: m[4].trim(),
    steps: m[5]
      .trim()
      .split(/\s+سپس\s+/)
      .map((s) => s.trim())
      .filter(Boolean),
    commonMistake: m[6].trim(),
    bestSeason: meta.season,
    recommendedProductId: 'prod-vermicompost-grade-a',
    recommendedProductLabel: 'ورمیکمپوست درجه ۱ صادراتی روستار',
  };
}

/**
 * Zero-Wipe Golden Tips Merger:
 * Combines canonical static tips, persisted Telegram DB tips, incoming tips,
 * and auto-recovers any missing tips directly from Telegram tip_* voice records.
 * Guarantees tips never disappear across app updates or DB restores.
 */
export function mergeGoldenTipsZeroWipe(params: {
  existingTips?: GoldenTipItem[];
  incomingTips?: GoldenTipItem[];
  voiceRecords?: Record<string, { kind?: string; targetId?: string; scriptText?: string }>;
}): GoldenTipItem[] {
  const map = new Map<string, GoldenTipItem>();

  // 1. Canonical 150 tips baseline
  for (const t of AGRICULTURAL_GOLDEN_TIPS) {
    map.set(t.id, t);
  }

  // 2. Stored/persisted tips (preserve custom edits or extra tips added previously)
  if (Array.isArray(params.existingTips)) {
    for (const raw of params.existingTips) {
      const norm = normalizeGoldenTipItem(raw);
      if (norm) map.set(norm.id, norm);
    }
  }

  // 3. Incoming updates (e.g. from Telegram DB or admin edit)
  if (Array.isArray(params.incomingTips)) {
    for (const raw of params.incomingTips) {
      const norm = normalizeGoldenTipItem(raw);
      if (norm) map.set(norm.id, norm);
    }
  }

  // 4. Auto-recover any tip_* stored in Telegram voiceClips if missing
  if (params.voiceRecords && typeof params.voiceRecords === 'object') {
    for (const rec of Object.values(params.voiceRecords)) {
      if (!rec || rec.kind !== 'tip') continue;
      const tid = String(rec.targetId || '').trim();
      if (!tid || map.has(tid)) continue;
      const reconstructed = reconstructGoldenTipFromVoiceRecord(rec);
      if (reconstructed) {
        map.set(reconstructed.id, reconstructed);
      }
    }
  }

  const orderWeight: Record<string, number> = { orch: 1, hp: 2, gh: 3, soil: 4, farm: 5 };
  return Array.from(map.values()).sort((a, b) => {
    const [pa, na] = a.id.split('-');
    const [pb, nb] = b.id.split('-');
    const wa = orderWeight[pa] || 99;
    const wb = orderWeight[pb] || 99;
    if (wa !== wb) return wa - wb;
    const diff = (Number(na) || 0) - (Number(nb) || 0);
    return diff !== 0 ? diff : a.id.localeCompare(b.id);
  });
}
