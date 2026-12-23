import React, { useRef, useState } from 'react';
import { resolvePublicAssetUrl } from '../utils/apiBase';

interface RostarPackaging3DProps {
  storeName?: string;
  compact?: boolean;
  onInspectProduct?: () => void;
}

const PACKAGING_IMAGE_PATH = 'assets/aistudio/Organic_vermicompost_fertilizer___4099245e_2K_03ca541b.jpg';

const ANALYSIS_ITEMS = [
  { label: 'ماده آلی', value: '۴۵٪' },
  { label: 'کربن آلی', value: '۳۰٪' },
  { label: 'نیتروژن (N)', value: '۲٪' },
  { label: 'فسفر (P₂O₅)', value: '۱.۵٪' },
  { label: 'پتاسیم (K₂O)', value: '۱.۸٪' },
  { label: 'کلسیم (Ca)', value: '۱.۸٪' },
  { label: 'رطوبت', value: '۲۵٪' },
  { label: 'اسیدیته (pH)', value: '۷.۲' },
];

const USAGE_ITEMS = [
  { target: 'گلدان‌های خانگی', dose: '۱۰۰ تا ۲۰۰ گرم / گلدان' },
  { target: 'باغچه و چمن‌کاری', dose: '۱ تا ۴ کیلو / متر مربع' },
  { target: 'درختان بارده', dose: '۲ تا ۵ کیلو / درخت' },
  { target: 'مزارع و صیفی‌جات', dose: '۳ تا ۵ تن / هکتار' },
];

export const RostarPackaging3D: React.FC<RostarPackaging3DProps> = ({
  storeName = 'رُستار',
  compact = false,
  onInspectProduct,
}) => {
  const [rotY, setRotY] = useState<number>(-18);
  const [rotX, setRotX] = useState<number>(6);
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [imageFailed, setImageFailed] = useState<boolean>(false);

  const dragStartRef = useRef<{ x: number; y: number; startY: number; startX: number } | null>(null);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    setIsDragging(true);
    dragStartRef.current = {
      x: e.clientX,
      y: e.clientY,
      startY: rotY,
      startX: rotX,
    };
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore if capture unsupported
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDragging || !dragStartRef.current) return;
    const dx = e.clientX - dragStartRef.current.x;
    const dy = e.clientY - dragStartRef.current.y;
    const nextY = dragStartRef.current.startY + dx * 0.55;
    const nextX = Math.max(-18, Math.min(20, dragStartRef.current.startX - dy * 0.25));
    setRotY(nextY);
    setRotX(nextX);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDragging) return;
    setIsDragging(false);
    dragStartRef.current = null;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  };

  // Dimensions sized for crisp 3D stand-up pouch proportions (~9:16 artwork)
  const pouchW = compact ? 186 : 228;
  const pouchH = compact ? 316 : 388;
  const pouchD = compact ? 42 : 52;
  const halfD = pouchD / 2;
  const halfW = pouchW / 2;
  const packagingSrc = resolvePublicAssetUrl(PACKAGING_IMAGE_PATH);

  // Subtle dynamic sheen position synced with horizontal rotation
  const sheenPercent = Math.max(5, Math.min(95, 50 + Math.sin((rotY * Math.PI) / 180) * 44));

  return (
    <div className="flex flex-col items-center justify-center select-none w-full">
      {/* 3D Interactive Stage */}
      <div
        className={`rostar-perspective-stage relative flex items-center justify-center w-full cursor-grab active:cursor-grabbing ${
          compact ? 'h-[350px]' : 'h-[420px] sm:h-[445px]'
        }`}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        style={{ touchAction: 'none' }}
        role="region"
        aria-label={`نمایش سه‌بعدی بسته‌بندی ورمیکمپوست ${storeName} — برای چرخش بکشید`}
      >
        {/* Subtle Gold Radial Floor Pedestal Ring */}
        <div
          aria-hidden="true"
          className="absolute bottom-4 left-1/2 -translate-x-1/2 pointer-events-none"
          style={{ width: pouchW * 1.48, height: 52 }}
        >
          <div className="w-full h-full rounded-[100%] border border-[#d4af37]/30 bg-gradient-to-t from-[#d4af37]/15 via-[#d4af37]/5 to-transparent" />
          <div className="absolute inset-x-4 top-2 bottom-2 rounded-[100%] border border-[#e7c86b]/20" />
        </div>

        {/* Contact Shadow Beneath Floating Pouch */}
        <div
          aria-hidden="true"
          className={`rostar-pouch-shadow absolute bottom-6 left-1/2 -translate-x-1/2 rounded-full pointer-events-none ${
            isDragging ? 'is-paused' : ''
          }`}
          style={{
            width: pouchW * 0.96,
            height: 22,
            background: 'radial-gradient(ellipse at center, rgba(2,18,12,0.85) 0%, rgba(2,18,12,0.28) 55%, transparent 80%)',
            filter: 'blur(4px)',
          }}
        />

        {/* Floating Wrapper */}
        <div className={`rostar-pouch-float ${isDragging ? 'is-paused' : ''}`}>
          {/* 3D Rotatable Stand-Up Pouch Box */}
          <div
            className="rostar-pouch-3d relative"
            style={{
              width: pouchW,
              height: pouchH,
              transform: `rotateX(${rotX}deg) rotateY(${rotY}deg)`,
              transition: isDragging ? 'none' : 'transform 480ms cubic-bezier(0.16, 1, 0.3, 1)',
            }}
          >
            {/* FRONT FACE — User's Actual 2K Emerald & Gold Packaging Artwork */}
            <div
              className="rostar-pouch-face absolute inset-0 rounded-[14px] overflow-hidden border border-[#d4af37]/55 bg-[#063b27]"
              style={{
                transform: `translateZ(${halfD}px)`,
                boxShadow: 'inset 0 0 24px rgba(0, 0, 0, 0.25)',
              }}
            >
              {/* Top Heat-Seal Crimp Detail */}
              <div
                aria-hidden="true"
                className="absolute top-0 inset-x-0 h-2.5 z-20 pointer-events-none"
                style={{
                  background:
                    'repeating-linear-gradient(90deg, rgba(212,175,55,0.22) 0px, rgba(212,175,55,0.22) 2px, rgba(3,35,23,0.4) 2px, rgba(3,35,23,0.4) 4px)',
                  borderBottom: '1px solid rgba(212,175,55,0.35)',
                }}
              />

              {!imageFailed ? (
                <img
                  src={packagingSrc}
                  alt={`بسته‌بندی کود ارگانیک ورمیکمپوست ${storeName}`}
                  referrerPolicy="no-referrer"
                  draggable={false}
                  onError={() => setImageFailed(true)}
                  className="w-full h-full object-cover object-center pointer-events-none"
                />
              ) : (
                <div className="w-full h-full bg-gradient-to-b from-[#08472f] via-[#063b27] to-[#032317] p-5 flex flex-col items-center justify-between text-center text-[#f0d788]">
                  <div className="text-[11px] font-bold tracking-wide">کود ارگانیک طبیعی</div>
                  <div>
                    <div className="text-2xl font-extrabold text-[#f5e7b2]">{storeName}</div>
                    <div className="text-sm font-bold text-white mt-2">ورمی‌کمپوست خالص</div>
                  </div>
                  <div className="text-[10px] text-[#e7c86b]">پروانه تولید ۰۰/۳۸۱</div>
                </div>
              )}

              {/* Subtle Matte Side Vignette to convey curved pouch edges */}
              <div
                aria-hidden="true"
                className="absolute inset-0 pointer-events-none z-10"
                style={{
                  background:
                    'linear-gradient(90deg, rgba(2,20,13,0.42) 0%, rgba(2,20,13,0) 14%, rgba(2,20,13,0) 86%, rgba(2,20,13,0.42) 100%)',
                }}
              />

              {/* Pointer-Synced Specular Gold Foil Highlight */}
              <div
                aria-hidden="true"
                className="absolute inset-0 pointer-events-none z-10"
                style={{
                  background: `radial-gradient(ellipse 62% 85% at ${sheenPercent}% 32%, rgba(248,230,164,0.22) 0%, rgba(248,230,164,0.05) 38%, transparent 72%)`,
                  mixBlendMode: 'screen',
                }}
              />

              {/* Animated Subtle Diagonal Foil Sweep */}
              <div
                aria-hidden="true"
                className="rostar-foil-sweep absolute inset-y-0 w-1/3 z-10"
                style={{
                  background:
                    'linear-gradient(90deg, transparent 0%, rgba(245,224,155,0.28) 50%, transparent 100%)',
                }}
              />

              {/* Bottom Stand-Up Fold Shading */}
              <div
                aria-hidden="true"
                className="absolute bottom-0 inset-x-0 h-5 pointer-events-none z-10"
                style={{
                  background: 'linear-gradient(to top, rgba(2,18,12,0.48), transparent)',
                }}
              />
            </div>

            {/* BACK FACE — Real Laboratory Analysis & Usage Instructions from Packaging */}
            <div
              className="rostar-pouch-face absolute inset-0 rounded-[14px] overflow-hidden border border-[#d4af37]/55 bg-gradient-to-b from-[#07422c] via-[#053322] to-[#032317] p-4 flex flex-col justify-between text-right"
              style={{
                transform: `rotateY(180deg) translateZ(${halfD}px)`,
                boxShadow: 'inset 0 0 0 4px rgba(4,41,27,0.6), inset 0 0 0 5px rgba(212,175,55,0.28)',
              }}
              dir="rtl"
            >
              {/* Top Header */}
              <div className="pt-1 text-center border-b border-[#d4af37]/30 pb-2.5">
                <div className="text-[11px] font-bold text-[#e7c86b]">
                  {storeName} · آنالیز تضمینی محصول
                </div>
                <div className="text-sm font-extrabold text-[#faf8f2] mt-0.5">
                  ورمی‌کمپوست خالص درجه‌یک
                </div>
              </div>

              {/* Chemistry Analysis Table */}
              <div className="space-y-1.5 my-2">
                <div className="text-[10px] font-bold text-[#e7c86b] text-center">
                  عناصر غذایی و شاخص‌های آزمایشگاهی
                </div>
                <div className="grid grid-cols-2 gap-x-2.5 gap-y-1 text-[10px] bg-[#032317]/65 border border-[#d4af37]/25 rounded-lg p-2">
                  {ANALYSIS_ITEMS.map((item) => (
                    <div
                      key={item.label}
                      className="flex items-center justify-between gap-1 border-b border-[#d4af37]/10 pb-0.5 last:border-b-0"
                    >
                      <span className="text-[#d9e5de]/85 truncate">{item.label}</span>
                      <span className="font-bold text-[#f0d788] tabular-nums shrink-0">{item.value}</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Usage Instructions */}
              <div className="space-y-1">
                <div className="text-[10px] font-bold text-[#e7c86b] text-center">
                  طریقه و میزان مصرف
                </div>
                <div className="space-y-1 text-[9.5px] text-[#eaf2ed]/90">
                  {USAGE_ITEMS.map((u) => (
                    <div key={u.target} className="flex items-center justify-between gap-1.5">
                      <span className="font-semibold text-[#faf8f2]">{u.target}</span>
                      <span className="text-[#e7c86b] tabular-nums shrink-0">{u.dose}</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Producer Seal Footer */}
              <div className="bg-[#f5f0e3] text-[#05271a] rounded-lg px-2.5 py-2 flex items-center justify-between gap-2 text-[9.5px] mt-2">
                <div className="leading-tight">
                  <div className="font-extrabold">پروانه واحد تولیدی</div>
                  <div className="text-[#3a2417] font-semibold tabular-nums">شماره عضویت: ۰۰/۳۸۱</div>
                </div>
                <div className="text-center font-extrabold text-[#063b27] leading-tight border-r border-[#b88b2e]/40 pr-2">
                  <div>۱۰۰٪</div>
                  <div>ارگانیک</div>
                </div>
              </div>
            </div>

            {/* RIGHT GUSSET */}
            <div
              aria-hidden="true"
              className="absolute inset-y-0 rounded-[8px] border-y border-[#d4af37]/40 overflow-hidden flex items-center justify-center"
              style={{
                width: pouchD,
                left: halfW - halfD,
                transform: `rotateY(90deg) translateZ(${halfW}px)`,
                background:
                  'linear-gradient(90deg, #032015 0%, #094a31 48%, #04281a 52%, #021a11 100%)',
              }}
            >
              <span
                className="text-[10px] font-extrabold tracking-[0.22em] text-[#e7c86b]/85 whitespace-nowrap"
                style={{ writingMode: 'vertical-rl' }}
              >
                ROSTAR · ۱۰۰٪ ارگانیک
              </span>
            </div>

            {/* LEFT GUSSET */}
            <div
              aria-hidden="true"
              className="absolute inset-y-0 rounded-[8px] border-y border-[#d4af37]/40 overflow-hidden flex items-center justify-center"
              style={{
                width: pouchD,
                left: halfW - halfD,
                transform: `rotateY(-90deg) translateZ(${halfW}px)`,
                background:
                  'linear-gradient(90deg, #021a11 0%, #04281a 48%, #094a31 52%, #032015 100%)',
              }}
            >
              <span
                className="text-[10px] font-extrabold tracking-[0.22em] text-[#e7c86b]/85 whitespace-nowrap"
                style={{ writingMode: 'vertical-rl', transform: 'rotate(180deg)' }}
              >
                VERMICOMPOST · ۰۰/۳۸۱
              </span>
            </div>

            {/* TOP HEAT SEAL CAP */}
            <div
              aria-hidden="true"
              className="absolute left-0 right-0 rounded-[6px]"
              style={{
                height: pouchD,
                top: -halfD,
                transform: `rotateX(90deg)`,
                background:
                  'linear-gradient(180deg, #04281a 0%, #0a5437 50%, #032116 100%)',
                border: '1px solid rgba(212,175,55,0.35)',
              }}
            />

            {/* BOTTOM BASE */}
            <div
              aria-hidden="true"
              className="absolute left-0 right-0 rounded-[10px]"
              style={{
                height: pouchD,
                bottom: -halfD,
                transform: `rotateX(-90deg)`,
                background: 'linear-gradient(180deg, #021810 0%, #042719 100%)',
                border: '1px solid rgba(212,175,55,0.2)',
              }}
            />
          </div>
        </div>
      </div>

      {onInspectProduct && (
        <div className="mt-1.5 flex items-center justify-center text-[10.5px] text-[#d9cba2]/80">
          <button
            type="button"
            onClick={onInspectProduct}
            className="text-[#f0d788] hover:text-white font-bold underline underline-offset-4 transition-colors cursor-pointer"
          >
            خرید این محصول
          </button>
        </div>
      )}
    </div>
  );
};
