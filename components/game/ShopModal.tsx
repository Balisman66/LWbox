'use client'

import { Check, ChevronLeft, ChevronRight, Crown, Lock, RotateCcw, Shield, ShoppingBag, Sparkles, X } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { EmoKit } from '@/lib/game/emo'
import {
  RARITY_COLORS,
  SHOP_CATALOG,
  SHOP_CATEGORIES,
  type EquippedGear,
  type ShopCategory,
  type ShopItem,
} from '@/lib/shop/catalog'
import { ShopPreview3D } from './ShopPreview3D'

type ModalTab = 'shop' | 'purchased' | 'admin'

function ItemArt({ item }: { item: ShopItem }) {
  const c1 = item.primaryColor
  const c2 = item.accentColor
  const c3 = item.secondaryColor ?? '#334155'

  if (item.id === 'cap-red-horns-666-v2') {
    return (
      <div className="relative flex h-full w-full items-center justify-center overflow-hidden bg-[radial-gradient(circle_at_50%_45%,rgba(255,23,68,0.34),rgba(15,23,42,0)_72%)]">
        <span className="pointer-events-none absolute top-1 text-center font-black tracking-widest text-[#ff2952] drop-shadow-[0_0_8px_rgba(255,23,68,0.95)] text-[13px]">
          666 V2
        </span>
        <img
          src="/assets/aistudio/redhorn_06899fd4.webp"
          alt="Red Horns 666 V2"
          className="mt-2 h-[78%] w-[88%] object-contain drop-shadow-[0_0_10px_rgba(255,40,70,0.65)]"
        />
      </div>
    )
  }

  if (item.id === 'cap-celestial-halo-777') {
    return (
      <div className="relative flex h-full w-full items-center justify-center overflow-hidden bg-[radial-gradient(circle_at_50%_45%,rgba(253,224,71,0.34),rgba(15,23,42,0)_72%)]">
        <span className="pointer-events-none absolute top-1.5 text-center text-[15px] font-black tracking-widest text-[#fde047] drop-shadow-[0_0_9px_rgba(250,204,21,0.95)]">
          777
        </span>
        <img
          src="/assets/aistudio/halo_b5ae41ec.webp"
          alt="Celestial Halo 777"
          className="mt-4 h-[52%] w-[88%] object-contain drop-shadow-[0_0_12px_rgba(253,224,71,0.8)]"
        />
      </div>
    )
  }

  if (item.category === 'shirts' && item.logoUrl) {
    const isCover = item.logoStyle === 'cover'
    return (
      <div
        className="relative flex h-full w-full items-center justify-center overflow-hidden"
        style={{
          background: `radial-gradient(circle at 50% 42%, ${c2}44, #0f172a00 72%)`,
        }}
      >
        <svg viewBox="0 0 120 100" className="h-full w-full" aria-hidden>
          <path
            d="M36 20 L48 14 L72 14 L84 20 L104 35 L91 50 L80 42 L80 88 L40 88 L40 42 L29 50 L16 35 Z"
            fill={c1}
            stroke={c2}
            strokeWidth="2.2"
          />
          <path
            d="M48 14 Q60 22 72 14"
            fill="none"
            stroke="rgba(0,0,0,0.38)"
            strokeWidth="2.5"
          />
        </svg>
        <div
          className={`pointer-events-none absolute left-1/2 top-[51%] flex -translate-x-1/2 -translate-y-1/2 items-center justify-center ${
            isCover ? 'h-[36%] w-[31%] overflow-hidden rounded-[2px] border border-white/25 bg-black/50 shadow-sm' : 'h-[34%] w-[32%]'
          }`}
        >
          <img
            src={item.logoUrl}
            alt={item.name}
            loading="lazy"
            decoding="async"
            className={`${isCover ? 'h-full w-full object-cover' : 'max-h-full max-w-full object-contain'} ${
              item.stripCheckerboard ? 'mix-blend-multiply' : ''
            }`}
          />
        </div>
      </div>
    )
  }

  return (
    <svg viewBox="0 0 120 100" className="h-full w-full" aria-hidden>
      <defs>
        <radialGradient id={`g-${item.id}`} cx="50%" cy="40%" r="65%">
          <stop offset="0%" stopColor={c2} stopOpacity="0.28" />
          <stop offset="100%" stopColor="#0f172a" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width="120" height="100" fill={`url(#g-${item.id})`} />

      {item.category === 'shirts' && (
        <g>
          <path d="M36 22 L48 16 L72 16 L84 22 L102 36 L90 50 L80 43 L80 86 L40 86 L40 43 L30 50 L18 36 Z" fill={c1} stroke={c2} strokeWidth="2.5" />
          {item.id === 'shirt-broken-heart' && (
            <path d="M60 66 C44 54 44 40 53 40 C57 40 60 44 60 44 C60 44 63 40 67 40 C76 40 76 54 60 66 Z" fill={c3} stroke={c2} strokeWidth="2" />
          )}
          {item.id === 'shirt-bleeding-skull' && (
            <>
              <circle cx="60" cy="49" r="13" fill={c3} />
              <circle cx="55" cy="48" r="3.5" fill={c2} />
              <circle cx="65" cy="48" r="3.5" fill={c2} />
              <rect x="53" y="59" width="14" height="6" rx="2" fill={c3} />
            </>
          )}
          {item.id === 'shirt-shadow-cross' && (
            <>
              <circle cx="60" cy="49" r="15" fill="none" stroke={c2} strokeWidth="2.5" opacity="0.7" />
              <rect x="56.5" y="34" width="7" height="32" fill={c2} />
              <rect x="46" y="43" width="28" height="6" fill={c2} />
            </>
          )}
          {item.id === 'shirt-fallen-angel' && (
            <>
              <ellipse cx="60" cy="34" rx="14" ry="4" fill="none" stroke={c3} strokeWidth="2.5" />
              <path d="M60 48 L36 40 L44 56 L60 54 L76 56 L84 40 Z" fill={c2} />
              <circle cx="60" cy="52" r="5" fill={c3} />
            </>
          )}
          {item.id === 'shirt-cyber-coffin' && (
            <>
              <polygon points="52,32 68,32 74,46 67,72 53,72 46,46" fill="#1e1b2e" stroke={c2} strokeWidth="2.5" />
              <rect x="58" y="39" width="4" height="24" fill={c3} />
              <rect x="51" y="46" width="18" height="4" fill={c3} />
            </>
          )}
        </g>
      )}

      {item.category === 'pants' && (
        <g>
          <path d="M36 16 H84 L88 86 H66 L60 46 L54 86 H32 Z" fill={c1} stroke={c3} strokeWidth="2" />
          <rect x="35" y="16" width="50" height="8" fill="#09090b" />
          <rect x="54" y="17" width="12" height="6" fill={c2} />
          <path d="M40 34 Q60 52 80 34" fill="none" stroke={c2} strokeWidth="3" />
          <rect x="39" y="58" width="14" height="6" fill={c2} opacity="0.65" />
        </g>
      )}

      {item.category === 'shoes' && (
        <g>
          <path d="M22 68 L36 32 L58 36 L68 54 L96 58 Q104 60 102 72 H22 Z" fill={c1} stroke={c3} strokeWidth="2" />
          <rect x="20" y="68" width="84" height="10" rx="3" fill={c2} />
          <line x1="56" y1="44" x2="66" y2="48" stroke={c2} strokeWidth="3" />
          <line x1="60" y1="50" x2="70" y2="54" stroke={c2} strokeWidth="3" />
        </g>
      )}

      {item.category === 'wings' && (
        <g>
          {item.id === 'wings-ethereal' ? (
            <>
              <path d="M55 56 Q34 14 8 28 Q20 46 14 62 Q34 52 38 74 Q50 62 55 64 Z" fill="#6b0f26" fillOpacity="0.88" stroke="#64748b" strokeWidth="2.4" />
              <path d="M65 56 Q86 14 112 28 Q100 46 106 62 Q86 52 82 74 Q70 62 65 64 Z" fill="#6b0f26" fillOpacity="0.88" stroke="#64748b" strokeWidth="2.4" />
              <line x1="55" y1="54" x2="14" y2="30" stroke="#94a3b8" strokeWidth="2" />
              <line x1="55" y1="54" x2="18" y2="56" stroke="#94a3b8" strokeWidth="1.6" />
              <line x1="65" y1="54" x2="106" y2="30" stroke="#94a3b8" strokeWidth="2" />
              <line x1="65" y1="54" x2="102" y2="56" stroke="#94a3b8" strokeWidth="1.6" />
              <circle cx="44" cy="54" r="6" fill="none" stroke={c2} strokeWidth="1.8" />
              <circle cx="76" cy="54" r="6" fill="none" stroke={c2} strokeWidth="1.8" />
              <circle cx="44" cy="54" r="3" fill={c2} />
              <circle cx="76" cy="54" r="3" fill={c2} />
              <rect x="55" y="46" width="10" height="18" rx="3" fill="#334155" stroke={c2} strokeWidth="1.2" />
              <circle cx="24" cy="20" r="2.2" fill="#ff5fd0" />
              <circle cx="96" cy="20" r="2.2" fill="#ff5fd0" />
              <circle cx="30" cy="70" r="2" fill="#ff5fd0" />
              <circle cx="90" cy="70" r="2" fill="#ff5fd0" />
            </>
          ) : (
            <>
              <path d="M58 56 Q34 18 14 26 Q24 44 18 58 Q36 52 34 72 Q52 60 58 64 Z" fill={c1} stroke={c2} strokeWidth="2.5" />
              <path d="M62 56 Q86 18 106 26 Q96 44 102 58 Q84 52 86 72 Q68 60 62 64 Z" fill={c1} stroke={c2} strokeWidth="2.5" />
              <rect x="55" y="48" width="10" height="18" rx="3" fill={c3} />
            </>
          )}
        </g>
      )}

      {item.category === 'caps' && (
        <g>
          {item.id === 'cap-blood-glyph' ? (
            <>
              <circle cx="60" cy="48" r="28" fill="none" stroke={c3} strokeWidth="2.5" strokeDasharray="10 5" />
              <text x="60" y="60" textAnchor="middle" fill={c2} stroke="#fca5a5" strokeWidth="1" fontSize="34" fontWeight="900" fontFamily="sans-serif">$</text>
              <circle cx="60" cy="48" r="4.5" fill="#ff3355" />
              <ellipse cx="30" cy="36" rx="2.8" ry="4.5" fill={c2} />
              <ellipse cx="91" cy="52" rx="2.8" ry="4.5" fill={c2} />
              <ellipse cx="42" cy="74" rx="2.5" ry="4" fill={c2} />
              <circle cx="84" cy="24" r="2.2" fill={c3} />
              <circle cx="34" cy="60" r="2" fill={c3} />
            </>
          ) : item.id === 'cap-red-horns-666' ? (
            <>
              {/* Cuernos rojos */}
              <path d="M46 72 Q30 62 18 32 Q32 48 48 56 Z" fill={c1} stroke={c2} strokeWidth="2" />
              <path d="M74 72 Q90 62 102 32 Q88 48 72 56 Z" fill={c1} stroke={c2} strokeWidth="2" />
              {/* 666 en rojo ardiente */}
              <text x="60" y="42" textAnchor="middle" fill={c2} stroke={c3} strokeWidth="0.9" fontSize="22" fontWeight="900" fontFamily="Arial Black, sans-serif">666</text>
              {/* Chispas de fuego */}
              <circle cx="40" cy="20" r="2.4" fill={c3} />
              <circle cx="62" cy="14" r="2.8" fill="#ffd24d" />
              <circle cx="80" cy="22" r="2.2" fill={c2} />
              <circle cx="52" cy="26" r="1.8" fill={c3} />
            </>
          ) : (
            <>
              <path d="M28 58 Q28 24 60 24 Q92 24 92 58 Z" fill={c1} stroke={c2} strokeWidth="2" />
              <path d="M24 58 H102 Q96 68 60 66 H24 Z" fill={c3} stroke={c2} strokeWidth="1.5" />
              <rect x="58" y="34" width="4" height="14" fill={c2} />
              <rect x="53" y="39" width="14" height="4" fill={c2} />
            </>
          )}
        </g>
      )}

      {item.category === 'backpacks' && (
        <g>
          <rect x="34" y="20" width="52" height="62" rx="12" fill={c1} stroke={c2} strokeWidth="2.5" />
          <rect x="42" y="48" width="36" height="24" rx="6" fill={c3} opacity="0.55" />
          <rect x="57" y="28" width="6" height="28" fill={c2} />
          <rect x="47" y="36" width="26" height="5" fill={c2} />
        </g>
      )}

      {item.category === 'heads' && (
        <g>
          <rect x="34" y="22" width="52" height="52" rx="10" fill={c1} stroke={c2} strokeWidth="2.5" />
          <rect x="44" y="42" width="12" height="8" rx="2" fill={c2} />
          <rect x="64" y="42" width="12" height="8" rx="2" fill={c2} />
          {item.id === 'head-dominus-shadow' && (
            <polygon points="38,22 46,10 54,22 60,6 66,22 74,10 82,22" fill={c2} />
          )}
        </g>
      )}

      {item.category === 'bracelets' && (
        <g>
          <ellipse cx="44" cy="52" rx="18" ry="12" fill="none" stroke={c1} strokeWidth="9" />
          <ellipse cx="76" cy="52" rx="18" ry="12" fill="none" stroke={c2} strokeWidth="9" />
          <circle cx="44" cy="40" r="3.5" fill={c2} />
          <circle cx="76" cy="40" r="3.5" fill={c3} />
        </g>
      )}

      {item.category === 'necklaces' && (
        <g>
          {item.id === 'necklace-enigma' ? (
            <>
              <path d="M22 18 Q60 54 98 18" fill="none" stroke="#475569" strokeWidth="5.5" strokeLinecap="round" />
              <circle cx="60" cy="60" r="24" fill="none" stroke={c2} strokeWidth="2.5" strokeDasharray="8 4" />
              <circle cx="60" cy="60" r="17" fill="#1e1b4b" stroke={c3} strokeWidth="2.5" />
              <text x="60" y="67" textAnchor="middle" fill="#e0f2fe" fontSize="18" fontWeight="900" fontFamily="sans-serif">$6</text>
              <circle cx="38" cy="48" r="2.8" fill={c2} />
              <circle cx="84" cy="54" r="2.4" fill={c2} />
              <circle cx="62" cy="86" r="2.6" fill={c3} />
            </>
          ) : item.id === 'necklace-enigma-puzzle' ? (
            <>
              <path d="M22 18 Q60 54 98 18" fill="none" stroke="#475569" strokeWidth="5.5" strokeLinecap="round" />
              <rect x="33" y="42" width="7" height="28" rx="2" fill={c3} transform="rotate(-14 36 56)" />
              <rect x="80" y="44" width="7" height="28" rx="2" fill={c3} transform="rotate(14 83 58)" />
              <circle cx="60" cy="62" r="14" fill="none" stroke={c3} strokeWidth="3.5" strokeDasharray="10 4" />
              <polygon points="60,51 69,62 60,73 51,62" fill={c2} stroke="#fca5a5" strokeWidth="1.5" />
              <text x="60" y="47" textAnchor="middle" fill="#f1f5f9" fontSize="14" fontWeight="900" fontFamily="sans-serif">$6</text>
            </>
          ) : (
            <>
              <path d="M26 20 Q60 66 94 20" fill="none" stroke={c1} strokeWidth="5" />
              <rect x="50" y="52" width="20" height="24" rx="4" fill={c2} stroke={c3} strokeWidth="2" />
              <circle cx="60" cy="64" r="3" fill="#0f172a" />
            </>
          )}
        </g>
      )}

      {item.category === 'masks' && (
        <g>
          {item.id === 'mask-black-balaclava' ? (
            <>
              <path d="M36 28 Q36 12 60 12 Q84 12 84 28 V76 Q60 88 36 76 Z" fill="#111216" stroke="#3f3f46" strokeWidth="2" />
              <rect x="43" y="34" width="34" height="14" rx="6" fill="#0b0c10" stroke="#52525b" strokeWidth="1.5" />
              <circle cx="52" cy="41" r="4" fill="#f8fafc" />
              <circle cx="68" cy="41" r="4" fill="#f8fafc" />
              <circle cx="52" cy="41" r="2" fill="#09090b" />
              <circle cx="68" cy="41" r="2" fill="#09090b" />
            </>
          ) : item.id === 'mask-badboy-cigarette' ? (
            <>
              {/* Humo saliendo en diagonal desde la punta encendida */}
              <path d="M84 54 Q92 42 84 30 Q78 20 90 10" fill="none" stroke="#e2e8f0" strokeWidth="4.5" strokeLinecap="round" opacity="0.58" />
              <path d="M88 52 Q100 40 96 26 Q92 16 104 12" fill="none" stroke="#cbd5e1" strokeWidth="3" strokeLinecap="round" opacity="0.4" />
              <circle cx="88" cy="24" r="5" fill="#e2e8f0" opacity="0.28" />
              <circle cx="96" cy="15" r="6" fill="#f1f5f9" opacity="0.22" />
              {/* Cigarro fino en diagonal: filtro naranja -> aro dorado -> papel blanco -> ceniza -> brasa */}
              <g transform="rotate(18 54 58)">
                <rect x="18" y="53" width="24" height="10" rx="2" fill={c2} />
                <rect x="41" y="53" width="3" height="10" fill="#e6b86a" />
                <rect x="44" y="53" width="40" height="10" fill={c1} stroke="#d6d3cb" strokeWidth="0.8" />
                <rect x="84" y="53.5" width="6" height="9" fill="#6b6663" />
                <ellipse cx="91" cy="58" rx="3.2" ry="4.5" fill={c3} />
                <ellipse cx="91.5" cy="58" rx="1.6" ry="2.6" fill="#ffd166" />
              </g>
            </>
          ) : (
            <>
              <path d="M34 32 H86 V62 Q60 84 34 62 Z" fill={c1} stroke={c2} strokeWidth="2.5" />
              <rect x="44" y="48" width="6" height="12" fill={c3} />
              <rect x="57" y="48" width="6" height="12" fill={c3} />
              <rect x="70" y="48" width="6" height="12" fill={c3} />
            </>
          )}
        </g>
      )}

      {item.category === 'helmets' && (
        <g>
          <path d="M24 62 Q24 18 60 18 Q96 18 96 62 L84 68 H36 Z" fill={c1} stroke={c3} strokeWidth="2" />
          <rect x="42" y="38" width="14" height="14" rx="3" fill="#09090b" stroke={c2} strokeWidth="2" />
          <rect x="64" y="38" width="14" height="14" rx="3" fill="#09090b" stroke={c2} strokeWidth="2" />
          <circle cx="49" cy="45" r="4" fill={c2} />
          <circle cx="71" cy="45" r="4" fill={c2} />
        </g>
      )}

      {item.category === 'weapons' && (
        <g>
          <rect x="20" y="38" width="76" height="16" rx="3" fill={c1} stroke={c2} strokeWidth="2" />
          <rect x="28" y="54" width="13" height="24" rx="2" transform="rotate(14 34 66)" fill={c3} />
          <rect x="54" y="54" width="10" height="18" rx="2" fill={c2} opacity="0.85" />
          <rect x="96" y="42" width="12" height="8" rx="2" fill={c2} />
        </g>
      )}
      {item.category === 'trails' && (
        <g>
          <path d="M12 68 C 34 40, 56 76, 84 44 C 95 32, 102 30, 110 28 C 102 48, 92 60, 74 68 C 52 78, 30 78, 12 68 Z" fill={c1} opacity="0.92" />
          <path d="M22 66 C 40 48, 58 68, 86 42 C 94 34, 100 32, 106 31 C 94 46, 82 54, 68 60 C 50 67, 34 69, 22 66 Z" fill={c2} opacity="0.85" />
          <ellipse cx="30" cy="82" rx="7" ry="10" transform="rotate(-18 30 82)" fill={c1} stroke={c2} strokeWidth="2" />
          <ellipse cx="52" cy="76" rx="7" ry="10" transform="rotate(-12 52 76)" fill={c1} stroke={c2} strokeWidth="2" />
          <ellipse cx="74" cy="68" rx="6.5" ry="9.5" transform="rotate(-16 74 68)" fill={c1} stroke={c2} strokeWidth="2" />
          <circle cx="96" cy="24" r="3" fill={c2} />
          <circle cx="76" cy="28" r="2.2" fill={c2} opacity="0.8" />
          <circle cx="48" cy="40" r="2.5" fill={c2} opacity="0.65" />
        </g>
      )}
      {item.category === 'auras' && (
        <g>
          <ellipse cx="60" cy="84" rx="34" ry="8" fill={c1} opacity="0.55" stroke={c2} strokeWidth="2" />
          <rect x="50" y="34" width="20" height="24" rx="4" fill="#1e293b" stroke={c2} strokeWidth="1.5" opacity="0.8" />
          <circle cx="60" cy="25" r="8" fill="#1e293b" stroke={c2} strokeWidth="1.5" opacity="0.85" />
          <ellipse cx="60" cy="64" rx="30" ry="9" transform="rotate(-12 60 64)" fill="none" stroke={c2} strokeWidth="3.5" opacity="0.92" />
          <ellipse cx="60" cy="46" rx="26" ry="8" transform="rotate(16 60 46)" fill="none" stroke={c1} strokeWidth="4" opacity="0.95" />
          <ellipse cx="60" cy="30" rx="20" ry="6" transform="rotate(-10 60 30)" fill="none" stroke={c2} strokeWidth="2.8" opacity="0.88" />
          <path d="M36 78 C 28 54, 42 36, 52 16" fill="none" stroke={c2} strokeWidth="2.5" strokeLinecap="round" opacity="0.75" />
          <path d="M84 78 C 92 54, 78 36, 68 16" fill="none" stroke={c1} strokeWidth="3" strokeLinecap="round" opacity="0.8" />
          <circle cx="34" cy="26" r="2.8" fill={c2} />
          <circle cx="88" cy="34" r="2.5" fill={c2} />
          <circle cx="60" cy="12" r="3" fill={c3} />
        </g>
      )}
    </svg>
  )
}

export function ShopModal({
  robux,
  purchasedItems,
  equipped,
  emoKit,
  isSignedIn,
  isAdmin,
  busyItemId,
  onClose,
  onBuy,
  onToggleEquip,
  onUnequipAll,
  onRequestSignIn,
  onAdminGrant,
}: {
  robux: number
  purchasedItems: string[]
  equipped: EquippedGear
  emoKit: EmoKit | null
  isSignedIn: boolean
  isAdmin: boolean
  busyItemId: string | null
  onClose: () => void
  onBuy: (item: ShopItem) => void
  onToggleEquip: (item: ShopItem) => void
  onUnequipAll: () => void
  onRequestSignIn: () => void
  onAdminGrant: (amount: number) => void
}) {
  const [tab, setTab] = useState<ModalTab>('shop')
  const [category, setCategory] = useState<ShopCategory | 'all'>('all')
  const [previewOverride, setPreviewOverride] = useState<EquippedGear | null>(null)
  const catScrollRef = useRef<HTMLDivElement>(null)
  const [canScrollLeft, setCanScrollLeft] = useState(false)
  const [canScrollRight, setCanScrollRight] = useState(false)

  const updateCatScroll = useCallback(() => {
    const el = catScrollRef.current
    if (!el) return
    const maxScroll = Math.max(0, el.scrollWidth - el.clientWidth)
    setCanScrollLeft(el.scrollLeft > 2)
    setCanScrollRight(maxScroll > 2 && el.scrollLeft < maxScroll - 2)
  }, [])

  useEffect(() => {
    updateCatScroll()
    const raf = window.requestAnimationFrame(updateCatScroll)
    const el = catScrollRef.current
    window.addEventListener('resize', updateCatScroll)
    let ro: ResizeObserver | null = null
    if (el) {
      ro = new ResizeObserver(updateCatScroll)
      ro.observe(el)
    }
    return () => {
      window.cancelAnimationFrame(raf)
      window.removeEventListener('resize', updateCatScroll)
      ro?.disconnect()
    }
  }, [updateCatScroll, tab])

  const scrollCategories = useCallback((delta: number) => {
    catScrollRef.current?.scrollBy({ left: delta, behavior: 'smooth' })
  }, [])

  const ownedSet = useMemo(() => new Set(purchasedItems), [purchasedItems])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const visibleItems = useMemo(() => {
    const source =
      tab === 'purchased'
        ? SHOP_CATALOG.filter((item) => ownedSet.has(item.id))
        : SHOP_CATALOG
    if (category === 'all') return source
    return source.filter((item) => item.category === category)
  }, [tab, category, ownedSet])

  const previewEquipped = previewOverride ?? equipped

  const handlePreview = (item: ShopItem | null) => {
    if (!item) {
      setPreviewOverride(null)
      return
    }
    setPreviewOverride({ ...equipped, [item.slot]: item.id })
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#090c14]/82 p-2 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Avatar Shop"
      onClick={onClose}
    >
      <section
        className="relative flex h-full max-h-[96vh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl border-2 border-white/15 bg-[#121622] text-white shadow-2xl sm:rounded-3xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <header className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-[#171c2b] px-3 py-2 sm:gap-3 sm:px-5 sm:py-2.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-amber-500/20 text-amber-400 sm:h-9 sm:w-9">
              <ShoppingBag className="h-4 w-4 sm:h-5 sm:w-5" aria-hidden />
            </div>
            <div>
              <h2 className="font-display text-base font-extrabold tracking-tight text-white sm:text-lg">
                Avatar Shop
              </h2>
              <p className="hidden text-[11px] font-semibold text-white/55 md:block">
                Custom emo outfits, gear, balaclava, helmets &amp; weapons
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            {/* Robux Wallet */}
            <div className="flex items-center gap-1.5 rounded-xl border border-amber-400/35 bg-amber-500/15 px-2.5 py-1 font-display text-xs font-extrabold text-amber-300 sm:px-3 sm:py-1.5 sm:text-sm">
              <img src="/roblox/robux.png" alt="" aria-hidden className="h-4 w-4" />
              <span>{robux.toLocaleString()}</span>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close Shop"
              className="flex h-8 w-8 items-center justify-center rounded-xl border border-white/15 bg-white/5 text-white/75 transition hover:bg-white/15 hover:text-white sm:h-9 sm:w-9"
            >
              <X className="h-4 w-4 sm:h-5 sm:w-5" aria-hidden />
            </button>
          </div>
        </header>

        {/* Top Tabs */}
        <div className="flex flex-wrap items-center gap-2 border-b border-white/10 bg-[#151a28] px-3 py-1.5 sm:px-5 sm:py-2">
          <button
            type="button"
            onClick={() => setTab('shop')}
            className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-extrabold uppercase tracking-wide transition ${
              tab === 'shop'
                ? 'bg-sky-500 text-slate-950 shadow'
                : 'bg-white/5 text-white/70 hover:bg-white/10 hover:text-white'
            }`}
          >
            <ShoppingBag className="h-3.5 w-3.5" aria-hidden />
            Shop ({SHOP_CATALOG.length})
          </button>

          <button
            type="button"
            onClick={() => setTab('purchased')}
            className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-extrabold uppercase tracking-wide transition ${
              tab === 'purchased'
                ? 'bg-emerald-500 text-slate-950 shadow'
                : 'bg-white/5 text-white/70 hover:bg-white/10 hover:text-white'
            }`}
          >
            <Check className="h-3.5 w-3.5" aria-hidden />
            Purchased Items ({purchasedItems.length})
          </button>

          {isAdmin && (
            <button
              type="button"
              onClick={() => setTab('admin')}
              className={`ml-auto inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-extrabold uppercase tracking-wide transition ${
                tab === 'admin'
                  ? 'bg-amber-400 text-slate-950 shadow'
                  : 'bg-amber-500/15 text-amber-300 hover:bg-amber-500/25'
              }`}
            >
              <Crown className="h-3.5 w-3.5" aria-hidden />
              Admin
            </button>
          )}
        </div>

        {/* Body */}
        <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-3 overflow-hidden p-2.5 sm:flex-row sm:gap-3.5 sm:p-4">
          {/* Live 3D Avatar Preview */}
          <div className="flex h-40 shrink-0 flex-col gap-1.5 sm:h-auto sm:w-48 md:w-60 lg:w-72">
            <div className="min-h-0 flex-1">
              <ShopPreview3D equipped={previewEquipped} emoKit={emoKit} />
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold text-white/55">
                {previewOverride ? 'Previewing item' : 'Current Outfit'}
              </span>
              <button
                type="button"
                onClick={() => {
                  setPreviewOverride(null)
                  onUnequipAll()
                }}
                disabled={!isSignedIn && Object.keys(equipped).length === 0}
                className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-white/75 transition hover:bg-white/15 hover:text-white disabled:opacity-40"
              >
                <RotateCcw className="h-3 w-3" aria-hidden />
                Clear
              </button>
            </div>
          </div>

          {/* Right Pane */}
          {tab === 'admin' && isAdmin ? (
            <div className="flex min-w-0 flex-1 flex-col justify-center gap-4 overflow-y-auto rounded-2xl border border-amber-400/25 bg-[#181e2e] p-5">
              <div className="flex items-center gap-2 text-amber-300">
                <Shield className="h-6 w-6" aria-hidden />
                <h3 className="font-display text-xl font-extrabold">Admin Economy Panel</h3>
              </div>
              <p className="max-w-md text-sm text-white/70">
                Only your verified admin account can grant Robux for shop and combat testing.
              </p>
              <div className="flex flex-wrap gap-2.5">
                {[250, 500, 1000, 2500].map((amt) => (
                  <button
                    key={amt}
                    type="button"
                    onClick={() => onAdminGrant(amt)}
                    disabled={busyItemId === 'admin-grant'}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400 px-4 py-2.5 font-display text-sm font-extrabold text-slate-950 transition hover:bg-amber-300 disabled:opacity-50"
                  >
                    <img src="/roblox/robux.png" alt="" aria-hidden className="h-4 w-4" />
                    +{amt} Robux
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-2.5 overflow-hidden">
              {/* Category Filter Strip with scroll arrows */}
              <div className="relative flex w-full min-w-0 shrink-0 items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => scrollCategories(-160)}
                  disabled={!canScrollLeft}
                  aria-label="Scroll categories left"
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-white/15 bg-white/10 text-white transition hover:bg-white/20 disabled:cursor-not-allowed disabled:opacity-30"
                >
                  <ChevronLeft className="h-4 w-4" aria-hidden />
                </button>
                <div
                  ref={catScrollRef}
                  onScroll={updateCatScroll}
                  className="flex w-0 min-w-0 flex-1 gap-1.5 overflow-x-auto overscroll-x-contain scroll-smooth pb-1 [-webkit-overflow-scrolling:touch] [scrollbar-width:thin] [scrollbar-color:rgba(255,255,255,0.35)_transparent]"
                >
                  {SHOP_CATEGORIES.map((cat) => (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setCategory(cat.id)}
                      className={`shrink-0 rounded-xl border px-3 py-1.5 text-[11px] font-extrabold uppercase tracking-wide transition ${
                        category === cat.id
                          ? 'border-white/40 bg-white text-slate-950'
                          : 'border-white/10 bg-white/5 text-white/70 hover:bg-white/10 hover:text-white'
                      }`}
                    >
                      {cat.label}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => scrollCategories(160)}
                  disabled={!canScrollRight}
                  aria-label="Scroll categories right"
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-white/15 bg-white/10 text-white transition hover:bg-white/20 disabled:cursor-not-allowed disabled:opacity-30"
                >
                  <ChevronRight className="h-4 w-4" aria-hidden />
                </button>
              </div>

              {/* Guest Banner */}
              {!isSignedIn && (
                <div className="flex w-full min-w-0 flex-wrap items-center justify-between gap-2 rounded-2xl border border-sky-400/30 bg-sky-500/15 px-3 py-2 text-xs font-bold text-sky-100">
                  <span className="inline-flex min-w-0 items-center gap-1.5">
                    <Lock className="h-4 w-4 shrink-0 text-sky-300" aria-hidden />
                    Sign in with Google to buy items, earn Robux &amp; save your outfit.
                  </span>
                  <button
                    type="button"
                    onClick={onRequestSignIn}
                    className="rounded-lg bg-sky-400 px-3 py-1.5 text-[11px] font-extrabold uppercase text-slate-950 transition hover:bg-sky-300"
                  >
                    Sign In
                  </button>
                </div>
              )}

              {/* Item Grid */}
              <div className="min-h-0 w-full min-w-0 flex-1 overflow-y-auto overflow-x-hidden overscroll-contain pr-1.5 [-webkit-overflow-scrolling:touch] [scrollbar-width:thin] [scrollbar-color:rgba(255,255,255,0.35)_transparent]">
                {visibleItems.length === 0 ? (
                  <div className="flex h-full min-h-[160px] flex-col items-center justify-center rounded-2xl border border-dashed border-white/15 bg-white/[0.02] p-6 text-center">
                    <Sparkles className="h-8 w-8 text-white/30" aria-hidden />
                    <p className="mt-2 font-display text-base font-extrabold text-white/80">
                      {tab === 'purchased' ? 'No Purchased Items Yet' : 'No Items Here'}
                    </p>
                    <p className="mt-1 max-w-xs text-xs text-white/50">
                      {tab === 'purchased'
                        ? 'Earn Robux by collecting coins in the obby or eliminating players, then buy items in the Shop tab.'
                        : 'Try selecting another category filter.'}
                    </p>
                  </div>
                ) : (
                  <div className="grid w-full min-w-0 grid-cols-2 gap-2.5 pb-2 md:grid-cols-3 lg:grid-cols-4">
                    {visibleItems.map((item) => {
                      const owned = ownedSet.has(item.id)
                      const isEquipped = equipped[item.slot] === item.id
                      const canAfford = robux >= item.price
                      const busy = busyItemId === item.id
                      const rarity = RARITY_COLORS[item.rarity]

                      return (
                        <article
                          key={item.id}
                          onMouseEnter={() => handlePreview(item)}
                          onMouseLeave={() => handlePreview(null)}
                          className={`group flex min-w-0 flex-col overflow-hidden rounded-2xl border bg-[#192032] transition hover:-translate-y-0.5 hover:border-white/35 ${
                            isEquipped ? 'border-emerald-400/70 ring-1 ring-emerald-400/35' : rarity.border
                          }`}
                        >
                          <div className="relative h-24 w-full bg-[#111624]">
                            <ItemArt item={item} />
                            <span
                              className={`absolute left-2 top-2 rounded-md px-1.5 py-0.5 text-[9px] font-extrabold uppercase tracking-wider ${rarity.badge}`}
                            >
                              {item.rarity}
                            </span>
                            {isEquipped && (
                              <span className="absolute right-2 top-2 inline-flex items-center gap-0.5 rounded-md bg-emerald-500 px-1.5 py-0.5 text-[9px] font-extrabold uppercase text-slate-950">
                                <Check className="h-2.5 w-2.5" aria-hidden />
                                On
                              </span>
                            )}
                          </div>

                          <div className="flex flex-1 flex-col p-2.5">
                            <h3 className="truncate font-display text-xs font-extrabold text-white">
                              {item.name}
                            </h3>
                            <p className="mt-0.5 line-clamp-2 min-h-[28px] text-[10px] leading-snug text-white/55">
                              {item.description}
                            </p>
                            {item.weapon && (
                              <p className="mt-1 text-[10px] font-bold text-rose-300">
                                DMG {item.weapon.damage} · {item.weapon.magSize} rnd
                              </p>
                            )}

                            <div className="mt-auto pt-2.5">
                              {owned ? (
                                <button
                                  type="button"
                                  onClick={() => onToggleEquip(item)}
                                  disabled={busy}
                                  className={`w-full rounded-xl py-1.5 text-[11px] font-extrabold uppercase tracking-wide transition ${
                                    isEquipped
                                      ? 'bg-emerald-500/20 text-emerald-300 hover:bg-rose-500/20 hover:text-rose-300'
                                      : 'bg-emerald-500 text-slate-950 hover:bg-emerald-400'
                                  }`}
                                >
                                  {isEquipped ? 'Unequip' : 'Equip'}
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => (isSignedIn ? onBuy(item) : onRequestSignIn())}
                                  disabled={busy || (isSignedIn && !canAfford)}
                                  className={`flex w-full items-center justify-center gap-1 rounded-xl py-1.5 text-[11px] font-extrabold transition ${
                                    !isSignedIn
                                      ? 'bg-sky-500 text-slate-950 hover:bg-sky-400'
                                      : canAfford
                                        ? 'bg-amber-400 text-slate-950 hover:bg-amber-300'
                                        : 'cursor-not-allowed bg-white/10 text-white/40'
                                  }`}
                                >
                                  <img src="/roblox/robux.png" alt="" aria-hidden className="h-3.5 w-3.5" />
                                  <span>{busy ? 'Buying…' : `${item.price}`}</span>
                                </button>
                              )}
                            </div>
                          </div>
                        </article>
                      )
                    })}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </section>
    </div>
  )
}
