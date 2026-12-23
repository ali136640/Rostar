import React, { useEffect, useRef, useState } from 'react';
import { Crosshair, ExternalLink, MapPin, Minus, Plus } from 'lucide-react';

interface LocationTileMapProps {
  lat: number;
  lng: number;
  title?: string;
  subtitle?: string;
  heightClassName?: string;
}

const TILE_SIZE = 256;
const MIN_ZOOM = 6;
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

/**
 * Interactive slippy tile map backed by CartoDB Voyager & ArcGIS tiles (with per-tile fallback),
 * replacing blocked openstreetmap.org iframes on the Contact page.
 */
export const LocationTileMap: React.FC<LocationTileMapProps> = ({
  lat,
  lng,
  title,
  subtitle,
  heightClassName = 'h-60',
}) => {
  const safeLat = Number.isFinite(lat) ? lat : 36.5644;
  const safeLng = Number.isFinite(lng) ? lng : 59.1705;
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [viewportSize, setViewportSize] = useState<{ w: number; h: number }>({ w: 480, h: 240 });
  const [zoom, setZoom] = useState<number>(13);
  const [mapLayer, setMapLayer] = useState<'street' | 'satellite'>('street');
  const [center, setCenter] = useState<{ lat: number; lng: number }>({
    lat: safeLat,
    lng: safeLng,
  });

  const dragRef = useRef<{
    active: boolean;
    pointerId: number | null;
    startX: number;
    startY: number;
    startCenterPx: { x: number; y: number };
  }>({
    active: false,
    pointerId: null,
    startX: 0,
    startY: 0,
    startCenterPx: { x: 0, y: 0 },
  });

  useEffect(() => {
    setCenter({ lat: safeLat, lng: safeLng });
  }, [safeLat, safeLng]);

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

  const subDomains = ['a', 'b', 'c', 'd'];
  const tiles: {
    key: string;
    url: string;
    fallbackUrl: string;
    left: number;
    top: number;
  }[] = [];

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

  const markerPx = latLngToWorldPx(safeLat, safeLng, zoom);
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
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current.active) return;
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    const next = worldPxToLatLng(
      dragRef.current.startCenterPx.x - dx,
      dragRef.current.startCenterPx.y - dy,
      zoom
    );
    setCenter(next);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current.active) return;
    dragRef.current.active = false;
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore pointer capture errors
    }
  };

  return (
    <div
      ref={containerRef}
      role="region"
      aria-label={title || 'نقشه موقعیت کارگاه'}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      className={`relative w-full ${heightClassName} overflow-hidden select-none touch-none cursor-grab active:cursor-grabbing bg-stone-200 dark:bg-stone-800`}
      dir="ltr"
    >
      {/* Map Tiles */}
      <div className="absolute inset-0 pointer-events-none">
        {tiles.map((t) => (
          <img
            key={t.key}
            src={t.url}
            alt=""
            draggable={false}
            loading="lazy"
            referrerPolicy="strict-origin-when-cross-origin"
            onError={(e) => {
              const img = e.currentTarget;
              if (!img.dataset.fallbackApplied) {
                img.dataset.fallbackApplied = '1';
                img.src = t.fallbackUrl;
              } else {
                img.style.opacity = '0';
              }
            }}
            style={{
              position: 'absolute',
              left: t.left,
              top: t.top,
              width: TILE_SIZE,
              height: TILE_SIZE,
            }}
          />
        ))}
      </div>

      {/* Location Marker Pin */}
      <div
        className="absolute pointer-events-none -translate-x-1/2 -translate-y-full z-10 flex flex-col items-center"
        style={{ left: markerLeft, top: markerTop }}
      >
        {(title || subtitle) && (
          <div
            dir="rtl"
            className="mb-1 px-2.5 py-1 rounded-lg bg-stone-900/90 text-white text-[10px] font-bold shadow-lg whitespace-nowrap border border-emerald-400/50"
          >
            {title}
            {subtitle ? <span className="text-emerald-300 font-normal mr-1">· {subtitle}</span> : null}
          </div>
        )}
        <div className="relative flex items-center justify-center">
          <span className="absolute w-7 h-7 rounded-full bg-emerald-500/35 animate-ping" />
          <div className="relative w-8 h-8 rounded-full bg-emerald-700 border-2 border-white shadow-xl flex items-center justify-center text-white">
            <MapPin className="w-4 h-4 fill-emerald-200/40" />
          </div>
        </div>
      </div>

      {/* Zoom & Recenter Controls */}
      <div
        data-map-control="true"
        className="absolute top-2.5 left-2.5 z-20 flex flex-col gap-1"
      >
        <button
          type="button"
          onClick={() => setZoom((z) => Math.min(MAX_ZOOM, z + 1))}
          title="بزرگ‌نمایی"
          className="w-7 h-7 rounded-lg bg-white/95 hover:bg-white text-stone-800 shadow-md border border-stone-200 flex items-center justify-center cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() => setZoom((z) => Math.max(MIN_ZOOM, z - 1))}
          title="کوچک‌نمایی"
          className="w-7 h-7 rounded-lg bg-white/95 hover:bg-white text-stone-800 shadow-md border border-stone-200 flex items-center justify-center cursor-pointer"
        >
          <Minus className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() => {
            setCenter({ lat: safeLat, lng: safeLng });
            setZoom(13);
          }}
          title="بازگشت به موقعیت کارگاه"
          className="w-7 h-7 rounded-lg bg-emerald-700 hover:bg-emerald-600 text-white shadow-md flex items-center justify-center cursor-pointer"
        >
          <Crosshair className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Layer Switcher & External Google Maps Link */}
      <div
        data-map-control="true"
        className="absolute top-2.5 right-2.5 z-20 flex items-center gap-1"
        dir="rtl"
      >
        <button
          type="button"
          onClick={() => setMapLayer((l) => (l === 'street' ? 'satellite' : 'street'))}
          className="px-2 py-1 rounded-lg bg-white/95 hover:bg-white text-stone-800 text-[10px] font-bold shadow-md border border-stone-200 cursor-pointer"
        >
          {mapLayer === 'street' ? '🛰 ماهواره‌ای' : '🗺 نقشه معابر'}
        </button>
        <a
          href={`https://www.google.com/maps/search/?api=1&query=${safeLat},${safeLng}`}
          target="_blank"
          rel="noopener noreferrer"
          className="px-2 py-1 rounded-lg bg-stone-900/90 hover:bg-stone-800 text-white text-[10px] font-bold shadow-md flex items-center gap-1"
        >
          <span>گوگل مپس</span>
          <ExternalLink className="w-2.5 h-2.5" />
        </a>
      </div>

      {/* Coordinates Badge & Attribution */}
      <div className="absolute bottom-1.5 right-2 z-20 px-2 py-0.5 rounded bg-white/90 text-stone-700 text-[9.5px] font-mono shadow-xs">
        {safeLat.toFixed(4)}, {safeLng.toFixed(4)}
      </div>
      <div className="absolute bottom-1.5 left-2 z-20 px-1.5 py-0.5 rounded bg-white/80 text-stone-600 text-[8.5px]">
        {mapLayer === 'satellite' ? '© Esri Imagery' : '© CARTO / © OSM'}
      </div>
    </div>
  );
};
