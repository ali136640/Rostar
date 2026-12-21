import React, { useEffect, useRef, useState } from 'react';
import { Crosshair, ExternalLink, LocateFixed, MapPin, Minus, Plus } from 'lucide-react';
import { toFa } from '../../utils/formatFa';

interface InteractiveMapCoordPickerProps {
  lat: number;
  lng: number;
  cityLabel?: string;
  onSelectCoords: (lat: number, lng: number) => void;
  onRequestCityCenter?: () => { lat: number; lng: number } | null;
}

const TILE_SIZE = 256;
const MIN_ZOOM = 5;
const MAX_ZOOM = 18;

function clampLat(lat: number): number {
  return Math.max(-85.0511, Math.min(85.0511, lat));
}

function wrapLng(lng: number): number {
  let x = lng;
  while (x > 180) x -= 360;
  while (x < -180) x += 360;
  return x;
}

function latLngToWorldPx(lat: number, lng: number, zoom: number): { x: number; y: number } {
  const n = Math.pow(2, zoom);
  const safeLat = clampLat(lat);
  const latRad = (safeLat * Math.PI) / 180;
  const tx = ((wrapLng(lng) + 180) / 360) * n;
  const ty =
    ((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * n;
  return { x: tx * TILE_SIZE, y: ty * TILE_SIZE };
}

function worldPxToLatLng(px: number, py: number, zoom: number): { lat: number; lng: number } {
  const n = Math.pow(2, zoom);
  const lng = wrapLng((px / (TILE_SIZE * n)) * 360 - 180);
  const mercN = Math.PI - (2 * Math.PI * py) / (TILE_SIZE * n);
  const lat = clampLat((180 / Math.PI) * Math.atan(Math.sinh(mercN)));
  return {
    lat: Number(lat.toFixed(5)),
    lng: Number(lng.toFixed(5)),
  };
}

function parseCoordsFromInput(raw: string): { lat: number; lng: number } | null {
  const txt = String(raw || '').trim();
  if (!txt) return null;
  // Support Google Maps @lat,lng or q=lat,lng or plain "lat, lng"
  const atMatch = txt.match(/@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/);
  const plainMatch = txt.match(/(-?\d+(?:\.\d+)?)\s*[,،\s]+\s*(-?\d+(?:\.\d+)?)/);
  const match = atMatch || plainMatch;
  if (!match) return null;
  const lat = Number(match[1]);
  const lng = Number(match[2]);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  if (lat < -85 || lat > 85 || lng < -180 || lng > 180) return null;
  return { lat: Number(lat.toFixed(5)), lng: Number(lng.toFixed(5)) };
}

export const InteractiveMapCoordPicker: React.FC<InteractiveMapCoordPickerProps> = ({
  lat,
  lng,
  cityLabel,
  onSelectCoords,
  onRequestCityCenter,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [viewportSize, setViewportSize] = useState<{ w: number; h: number }>({ w: 560, h: 288 });
  const [zoom, setZoom] = useState<number>(13);
  const [center, setCenter] = useState<{ lat: number; lng: number }>({
    lat: Number.isFinite(lat) ? lat : 36.5644,
    lng: Number.isFinite(lng) ? lng : 59.1705,
  });
  const [geoNotice, setGeoNotice] = useState<string>('');
  const [pasteInput, setPasteInput] = useState<string>('');
  const [isLocating, setIsLocating] = useState<boolean>(false);
  const [mapLayer, setMapLayer] = useState<'street' | 'satellite'>('street');

  const dragRef = useRef<{
    active: boolean;
    pointerId: number | null;
    startX: number;
    startY: number;
    startCenterPx: { x: number; y: number };
    moved: boolean;
  }>({
    active: false,
    pointerId: null,
    startX: 0,
    startY: 0,
    startCenterPx: { x: 0, y: 0 },
    moved: false,
  });

  // Sync map center when parent props jump (e.g. "دریافت خودکار مختصات شهر")
  const prevPropRef = useRef<{ lat: number; lng: number }>({ lat, lng });
  useEffect(() => {
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;
    const dLat = Math.abs(prevPropRef.current.lat - lat);
    const dLng = Math.abs(prevPropRef.current.lng - lng);
    if (dLat > 0.00001 || dLng > 0.00001) {
      prevPropRef.current = { lat, lng };
      setCenter({ lat, lng });
    }
  }, [lat, lng]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const updateSize = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setViewportSize({ w: rect.width, h: rect.height });
      }
    };
    updateSize();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(updateSize);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const centerPx = latLngToWorldPx(center.lat, center.lng, zoom);
  const originX = centerPx.x - viewportSize.w / 2;
  const originY = centerPx.y - viewportSize.h / 2;

  const tileCount = Math.pow(2, zoom);
  const minTx = Math.floor(originX / TILE_SIZE);
  const maxTx = Math.floor((originX + viewportSize.w) / TILE_SIZE);
  const minTy = Math.max(0, Math.floor(originY / TILE_SIZE));
  const maxTy = Math.min(tileCount - 1, Math.floor((originY + viewportSize.h) / TILE_SIZE));

  const tiles: {
    key: string;
    url: string;
    fallbackUrl: string;
    left: number;
    top: number;
  }[] = [];
  const subDomains = ['a', 'b', 'c', 'd'];
  for (let tx = minTx; tx <= maxTx; tx++) {
    const wrappedX = ((tx % tileCount) + tileCount) % tileCount;
    for (let ty = minTy; ty <= maxTy; ty++) {
      const sub = subDomains[Math.abs(wrappedX + ty) % subDomains.length];
      const primaryUrl =
        mapLayer === 'satellite'
          ? `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${zoom}/${ty}/${wrappedX}`
          : `https://${sub}.basemaps.cartocdn.com/rastertiles/voyager/${zoom}/${wrappedX}/${ty}.png`;
      const fallbackUrl =
        mapLayer === 'satellite'
          ? `https://${sub}.basemaps.cartocdn.com/rastertiles/voyager/${zoom}/${wrappedX}/${ty}.png`
          : `https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/${zoom}/${ty}/${wrappedX}`;
      tiles.push({
        key: `${mapLayer}-${zoom}-${tx}-${ty}`,
        url: primaryUrl,
        fallbackUrl,
        left: Math.round(tx * TILE_SIZE - originX),
        top: Math.round(ty * TILE_SIZE - originY),
      });
    }
  }

  const markerPx = latLngToWorldPx(
    Number.isFinite(lat) ? lat : 36.5644,
    Number.isFinite(lng) ? lng : 59.1705,
    zoom
  );
  const markerLeft = markerPx.x - originX;
  const markerTop = markerPx.y - originY;

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    const target = e.target as HTMLElement;
    if (target.closest('[data-map-control="true"]')) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = {
      active: true,
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      startCenterPx: latLngToWorldPx(center.lat, center.lng, zoom),
      moved: false,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current.active) return;
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    if (Math.hypot(dx, dy) > 5) {
      dragRef.current.moved = true;
    }
    if (dragRef.current.moved) {
      const nextCenter = worldPxToLatLng(
        dragRef.current.startCenterPx.x - dx,
        dragRef.current.startCenterPx.y - dy,
        zoom
      );
      setCenter(nextCenter);
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current.active) return;
    const wasMoved = dragRef.current.moved;
    dragRef.current.active = false;
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore capture errors
    }
    if (!wasMoved && containerRef.current) {
      const rect = containerRef.current.getBoundingClientRect();
      const clickX = e.clientX - rect.left;
      const clickY = e.clientY - rect.top;
      const picked = worldPxToLatLng(originX + clickX, originY + clickY, zoom);
      prevPropRef.current = picked;
      onSelectCoords(picked.lat, picked.lng);
      setGeoNotice(`نقطه روی نقشه انتخاب شد: ${picked.lat}, ${picked.lng}`);
    }
  };

  const handleUseBrowserGps = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGeoNotice('مرورگر شما از موقعیت‌یاب GPS پشتیبانی نمی‌کند.');
      return;
    }
    setIsLocating(true);
    setGeoNotice('');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const picked = {
          lat: Number(pos.coords.latitude.toFixed(5)),
          lng: Number(pos.coords.longitude.toFixed(5)),
        };
        prevPropRef.current = picked;
        setCenter(picked);
        setZoom(15);
        onSelectCoords(picked.lat, picked.lng);
        setGeoNotice('موقعیت فعلی شما با موفقیت ثبت شد ✓');
        setIsLocating(false);
      },
      () => {
        setGeoNotice('دسترسی به موقعیت‌یاب (GPS) داده نشد یا در دسترس نبود.');
        setIsLocating(false);
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const handleApplyPastedCoords = () => {
    const parsed = parseCoordsFromInput(pasteInput);
    if (!parsed) {
      setGeoNotice('مختصات معتبر نیست (مثال: 36.5644, 59.1705 یا لینک گوگل مپس).');
      return;
    }
    prevPropRef.current = parsed;
    setCenter(parsed);
    setZoom(15);
    onSelectCoords(parsed.lat, parsed.lng);
    setGeoNotice('مختصات واردشده روی نقشه اعمال شد ✓');
    setPasteInput('');
  };

  return (
    <div className="rounded-2xl border border-sky-200 dark:border-sky-800/70 bg-sky-50/50 dark:bg-stone-900/90 p-3 space-y-2.5 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 font-extrabold text-sky-900 dark:text-sky-200">
          <Crosshair className="w-4 h-4 text-sky-600 shrink-0" />
          <span>روی نقشه بکشید و برای انتخاب مختصات کلیک کنید</span>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {onRequestCityCenter && (
            <button
              type="button"
              onClick={() => {
                const cityCoords = onRequestCityCenter();
                if (cityCoords) {
                  prevPropRef.current = cityCoords;
                  setCenter(cityCoords);
                  setZoom(13);
                  onSelectCoords(cityCoords.lat, cityCoords.lng);
                  setGeoNotice(`مرکز شهر ${cityLabel || ''} تنظیم شد.`);
                }
              }}
              className="px-2.5 py-1 rounded-lg bg-white dark:bg-stone-800 border border-stone-200 dark:border-stone-700 text-[11px] font-bold text-stone-700 dark:text-stone-200 hover:border-sky-500 cursor-pointer"
            >
              مرکز {cityLabel || 'شهر'}
            </button>
          )}
          <button
            type="button"
            onClick={handleUseBrowserGps}
            disabled={isLocating}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-700 hover:bg-emerald-600 text-white text-[11px] font-bold cursor-pointer disabled:opacity-60"
          >
            <LocateFixed className="w-3.5 h-3.5" />
            <span>{isLocating ? 'در حال یافتن...' : 'موقعیت فعلی من (GPS)'}</span>
          </button>
        </div>
      </div>

      {/* Interactive Slippy Tile Map */}
      <div
        ref={containerRef}
        dir="ltr"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        className="relative w-full h-72 rounded-xl overflow-hidden border border-stone-300 dark:border-stone-700 bg-stone-200 dark:bg-stone-800 select-none touch-none cursor-crosshair"
      >
        {/* Subtle fallback coordinate grid */}
        <div className="absolute inset-0 bg-[radial-gradient(#cbd5e1_1px,transparent_1px)] dark:bg-[radial-gradient(#334155_1px,transparent_1px)] [background-size:20px_20px] opacity-60 pointer-events-none" />

        {/* Map Tiles (CartoDB Voyager / ArcGIS Satellite with Street Fallback) */}
        {tiles.map((tile) => (
          <img
            key={tile.key}
            src={tile.url}
            alt=""
            draggable={false}
            referrerPolicy="strict-origin-when-cross-origin"
            onError={(e) => {
              const img = e.currentTarget;
              if (img.dataset.fallbackApplied !== '1') {
                img.dataset.fallbackApplied = '1';
                img.src = tile.fallbackUrl;
              } else {
                img.style.display = 'none';
              }
            }}
            className="absolute w-64 h-64 max-w-none pointer-events-none select-none"
            style={{ left: `${tile.left}px`, top: `${tile.top}px`, width: '256px', height: '256px' }}
          />
        ))}

        {/* Layer Switcher (Street / Satellite) */}
        <div
          data-map-control="true"
          className="absolute top-2.5 left-2.5 z-20 flex items-center gap-1 bg-white/95 dark:bg-stone-900/95 border border-stone-300 dark:border-stone-700 rounded-xl p-1 shadow text-[10.5px] font-bold"
        >
          <button
            type="button"
            onClick={() => setMapLayer('street')}
            className={`px-2 py-1 rounded-lg cursor-pointer transition ${
              mapLayer === 'street'
                ? 'bg-sky-700 text-white'
                : 'text-stone-700 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800'
            }`}
          >
            نقشه خیابان
          </button>
          <button
            type="button"
            onClick={() => setMapLayer('satellite')}
            className={`px-2 py-1 rounded-lg cursor-pointer transition ${
              mapLayer === 'satellite'
                ? 'bg-emerald-700 text-white'
                : 'text-stone-700 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800'
            }`}
          >
            ماهواره‌ای
          </button>
        </div>

        {/* Active Workshop Pin */}
        <div
          className="absolute -translate-x-1/2 -translate-y-full pointer-events-none z-10 drop-shadow-md"
          style={{ left: `${markerLeft}px`, top: `${markerTop}px` }}
        >
          <div className="flex flex-col items-center">
            <span className="px-2 py-0.5 mb-0.5 rounded-md bg-emerald-900/90 text-white text-[10px] font-bold whitespace-nowrap shadow">
              محل کارگاه
            </span>
            <MapPin className="w-7 h-7 text-rose-600 fill-rose-500 stroke-white stroke-[2]" />
          </div>
        </div>

        {/* Zoom Controls */}
        <div
          data-map-control="true"
          className="absolute top-2.5 right-2.5 z-20 flex flex-col gap-1 bg-white/95 dark:bg-stone-900/95 border border-stone-300 dark:border-stone-700 rounded-xl p-1 shadow"
        >
          <button
            type="button"
            title="بزرگنمایی"
            onClick={() => setZoom((z) => Math.min(MAX_ZOOM, z + 1))}
            className="w-7 h-7 flex items-center justify-center rounded-lg hover:bg-stone-100 dark:hover:bg-stone-800 text-stone-800 dark:text-stone-100 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
          </button>
          <div className="text-[10px] font-mono text-center text-stone-500">{zoom}</div>
          <button
            type="button"
            title="کوچک‌نمایی"
            onClick={() => setZoom((z) => Math.max(MIN_ZOOM, z - 1))}
            className="w-7 h-7 flex items-center justify-center rounded-lg hover:bg-stone-100 dark:hover:bg-stone-800 text-stone-800 dark:text-stone-100 cursor-pointer"
          >
            <Minus className="w-4 h-4" />
          </button>
        </div>

        {/* Bottom Coords Readout */}
        <div
          data-map-control="true"
          className="absolute bottom-2 left-2 z-20 px-2.5 py-1 rounded-lg bg-stone-950/80 text-white text-[10.5px] font-mono flex items-center gap-2 backdrop-blur-xs"
        >
          <span>
            {Number(lat || 0).toFixed(5)}, {Number(lng || 0).toFixed(5)}
          </span>
          <a
            href={`https://www.openstreetmap.org/?mlat=${lat}&mlon=${lng}#map=${zoom}/${lat}/${lng}`}
            target="_blank"
            rel="noopener noreferrer"
            className="text-sky-300 hover:underline inline-flex items-center gap-0.5"
          >
            <span>OSM</span>
            <ExternalLink className="w-2.5 h-2.5" />
          </a>
        </div>
      </div>

      {/* Paste Link or Coordinates Helper */}
      <div className="flex flex-wrap items-center gap-2">
        <input
          type="text"
          dir="ltr"
          value={pasteInput}
          onChange={(e) => setPasteInput(e.target.value)}
          placeholder="مثال: 36.5644, 59.1705 یا لینک Google Maps"
          className="flex-1 min-w-[200px] px-2.5 py-1.5 rounded-xl bg-white dark:bg-stone-800 border border-stone-200 dark:border-stone-700 font-mono text-[11px] text-left"
        />
        <button
          type="button"
          onClick={handleApplyPastedCoords}
          className="px-3 py-1.5 rounded-xl bg-stone-800 hover:bg-stone-700 text-white text-[11px] font-bold cursor-pointer"
        >
          اعمال مختصات / لینک
        </button>
      </div>

      {geoNotice && (
        <div className="text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
          {toFa(geoNotice)}
        </div>
      )}
    </div>
  );
};
