import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
  type FormEvent,
  type PointerEvent as ReactPointerEvent,
  type WheelEvent as ReactWheelEvent,
} from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  GripHorizontal,
  LayoutGrid,
  RotateCw,
  SlidersHorizontal,
  Sparkles,
  X,
} from 'lucide-react';
import { FACE_ORDER, LAB_PRESETS } from '../config/menuFaces';
import type {
  CubeParams,
  FaceAnchorPoint,
  FaceId,
  FaceMenuItem,
  MenuFaceConfig,
  OpenWindowInstance,
} from '../types/cube';

export interface FloatingMiniWindowHandle {
  updateAnchors: (anchors: FaceAnchorPoint[]) => void;
}

interface FloatingMiniWindowProps {
  windows: OpenWindowInstance[];
  faces: MenuFaceConfig[];
  primaryFaceId: FaceId | null;
  isOrganizing: boolean;
  isCarouselMode: boolean;
  onExitCarouselMode: () => void;
  onMoveWindow: (faceId: FaceId, x: number, y: number) => void;
  onBringToFront: (faceId: FaceId) => void;
  onCloseWindow: (faceId: FaceId) => void;
  onApplyPreset: (partial: Partial<CubeParams>) => void;
  onOpenFaceConfig: (faceId: FaceId) => void;
}

interface SvgLineNodes {
  group: SVGGElement | null;
  glow: SVGPathElement | null;
  core: SVGPathElement | null;
  startOuter: SVGCircleElement | null;
  startInner: SVGCircleElement | null;
  endDot: SVGCircleElement | null;
}

interface CarouselCardLayout {
  x: number;
  y: number;
  width: number;
  maxHeight: number;
  zIndex: number;
  scale: number;
  opacity: number;
  rotateY: number;
  isFront: boolean;
}

interface DraggableMiniWindowCardProps {
  win: OpenWindowInstance;
  face: MenuFaceConfig;
  isPrimary: boolean;
  isOrganizing: boolean;
  carouselLayout: CarouselCardLayout | null;
  isCarouselDragging: boolean;
  onCarouselPointerDown?: (e: ReactPointerEvent<HTMLDivElement>, faceId: FaceId) => void;
  overlayRef: React.RefObject<HTMLDivElement | null>;
  registerElement: (faceId: FaceId, el: HTMLDivElement | null) => void;
  onMove: (faceId: FaceId, x: number, y: number) => void;
  onBringToFront: (faceId: FaceId) => void;
  onClose: (faceId: FaceId) => void;
  onApplyPreset: (partial: Partial<CubeParams>) => void;
  onOpenFaceConfig: (faceId: FaceId) => void;
}

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function DraggableMiniWindowCard({
  win,
  face,
  isPrimary,
  isOrganizing,
  carouselLayout,
  isCarouselDragging,
  onCarouselPointerDown,
  overlayRef,
  registerElement,
  onMove,
  onBringToFront,
  onClose,
  onApplyPreset,
  onOpenFaceConfig,
}: DraggableMiniWindowCardProps) {
  const cardRef = useRef<HTMLDivElement | null>(null);
  const dragStateRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
    didMove: boolean;
  } | null>(null);

  const [isDragging, setIsDragging] = useState(false);
  const [selectedItemId, setSelectedItemId] = useState<string | null>(null);
  const [appliedPresetId, setAppliedPresetId] = useState<string | null>(null);
  const [contactName, setContactName] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [contactMessage, setContactMessage] = useState('');
  const [contactSent, setContactSent] = useState(false);

  useEffect(() => {
    registerElement(win.faceId, cardRef.current);
    return () => registerElement(win.faceId, null);
  }, [registerElement, win.faceId]);

  const selectedItem: FaceMenuItem | null =
    face.menuItems.find((m) => m.id === selectedItemId) ?? null;

  const handleCardPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    // Keep inner menu buttons, edit controls, and form inputs fully interactive
    if ((e.target as HTMLElement).closest('button, input, textarea, select, form, a')) {
      return;
    }
    if (e.pointerType === 'mouse' && e.button !== 0) return;

    // In 3D Carousel Mode, holding & dragging rotates the entire carousel of mini-windows
    if (carouselLayout && onCarouselPointerDown) {
      onCarouselPointerDown(e, win.faceId);
      return;
    }

    e.stopPropagation();
    onBringToFront(win.faceId);

    dragStateRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      origX: win.x,
      origY: win.y,
      didMove: false,
    };
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore if pointer capture is unavailable
    }
  };

  const handleCardPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (carouselLayout) return;
    const drag = dragStateRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;

    const dx = e.clientX - drag.startX;
    const dy = e.clientY - drag.startY;

    if (!drag.didMove && Math.hypot(dx, dy) <= 6) {
      return;
    }

    if (!drag.didMove) {
      drag.didMove = true;
      setIsDragging(true);
    }

    const overlay = overlayRef.current;
    const card = cardRef.current;
    const maxW = overlay ? overlay.clientWidth : window.innerWidth;
    const maxH = overlay ? overlay.clientHeight : window.innerHeight;
    const cardW = card ? card.offsetWidth : 320;
    const cardH = card ? card.offsetHeight : 240;

    const nextX = clamp(drag.origX + dx, 10, Math.max(10, maxW - cardW - 10));
    const nextY = clamp(drag.origY + dy, 10, Math.max(10, maxH - Math.min(cardH, 140) - 10));

    onMove(win.faceId, nextX, nextY);
  };

  const handleCardPointerUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (carouselLayout) return;
    const drag = dragStateRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    const wasClick = !drag.didMove && e.type !== 'pointercancel';
    dragStateRef.current = null;
    setIsDragging(false);
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // Ignore if already released
    }

    if (wasClick) {
      onClose(win.faceId);
    }
  };

  const handleMenuItemClick = (item: FaceMenuItem) => {
    onBringToFront(win.faceId);
    if (item.presetKey && LAB_PRESETS[item.presetKey]) {
      onApplyPreset(LAB_PRESETS[item.presetKey]);
      setAppliedPresetId(item.id);
    }
    setSelectedItemId((prev) => (prev === item.id ? null : item.id));
  };

  const handleContactSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!contactName.trim() || !contactEmail.trim()) return;
    setContactSent(true);
  };

  const leftPx = carouselLayout ? carouselLayout.x : win.x;
  const topPx = carouselLayout ? carouselLayout.y : win.y;
  const zIdx = carouselLayout ? carouselLayout.zIndex : win.zIndex;
  const widthPx = carouselLayout ? carouselLayout.width : win.width;
  const maxHeightPx = carouselLayout ? carouselLayout.maxHeight : win.maxHeight;
  const transformStyle = carouselLayout
    ? `perspective(1200px) rotateY(${carouselLayout.rotateY.toFixed(1)}deg) scale(${carouselLayout.scale.toFixed(3)})`
    : undefined;
  const activeCursor = carouselLayout
    ? isCarouselDragging
      ? 'cursor-grabbing'
      : 'cursor-grab'
    : isDragging
      ? 'cursor-grabbing'
      : 'cursor-pointer';

  const shouldSmoothTransition =
    isOrganizing && !isDragging && !isCarouselDragging;

  return (
    <div
      style={{
        left: `${leftPx}px`,
        top: `${topPx}px`,
        zIndex: zIdx,
        width: widthPx ? `${widthPx}px` : undefined,
        transform: transformStyle,
        opacity: carouselLayout ? carouselLayout.opacity : 1,
        transformOrigin: 'center center',
      }}
      onPointerDown={() => {
        if (!carouselLayout) onBringToFront(win.faceId);
      }}
      className={`absolute ${
        widthPx ? '' : 'w-[min(324px,88vw)] md:w-[328px]'
      } flex flex-col gap-2.5 pointer-events-none ${
        shouldSmoothTransition
          ? 'transition-[left,top,width,transform,opacity] duration-700 ease-[cubic-bezier(0.16,1,0.3,1)]'
          : ''
      }`}
    >
      {/* Primary Floating Blue Neon Mini-Window */}
      <div
        ref={cardRef}
        role="dialog"
        aria-label={`Menu flutuante da face ${face.title}`}
        style={maxHeightPx ? { maxHeight: `${maxHeightPx}px` } : undefined}
        onPointerDown={handleCardPointerDown}
        onPointerMove={handleCardPointerMove}
        onPointerUp={handleCardPointerUp}
        onPointerCancel={handleCardPointerUp}
        title={
          carouselLayout
            ? 'Mantenha pressionado e arraste para girar o carrossel · Clique para fechar'
            : 'Clique para fechar ou arraste para mover'
        }
        className={`pointer-events-auto neon-window-frame relative rounded-xl p-3.5 text-[#e8f4ff] flex flex-col ${
          maxHeightPx ? '' : 'max-h-[56vh]'
        } overflow-hidden select-none touch-none ${
          isDragging || carouselLayout ? '' : 'spatial-float'
        } ${activeCursor} ${
          carouselLayout
            ? carouselLayout.isFront
              ? 'ring-2 ring-[#7dd3fc]/85'
              : 'ring-1 ring-[#38bdf8]/40'
            : isPrimary
              ? 'ring-1 ring-[#7dd3fc]/60'
              : 'opacity-95'
        }`}
      >
        {/* Solid neon corner accents */}
        <span
          className="pointer-events-none absolute top-0 left-0 w-3 h-3 border-t-2 border-l-2 border-[#7dd3fc] rounded-tl-xl"
          aria-hidden="true"
        />
        <span
          className="pointer-events-none absolute top-0 right-0 w-3 h-3 border-t-2 border-r-2 border-[#7dd3fc] rounded-tr-xl"
          aria-hidden="true"
        />
        <span
          className="pointer-events-none absolute bottom-0 left-0 w-3 h-3 border-b-2 border-l-2 border-[#7dd3fc] rounded-bl-xl"
          aria-hidden="true"
        />
        <span
          className="pointer-events-none absolute bottom-0 right-0 w-3 h-3 border-b-2 border-r-2 border-[#7dd3fc] rounded-br-xl"
          aria-hidden="true"
        />

        {/* Header Bar (syncs 1:1 with originating cube face config) */}
        <div
          className={`flex items-start justify-between gap-2.5 pb-2.5 border-b border-[#38bdf8]/30 shrink-0 ${activeCursor}`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            {face.customTextureUrl ? (
              <img
                src={face.customTextureUrl}
                alt={`Miniatura da face ${face.title}`}
                className="w-9 h-9 rounded-md object-cover border border-[#38bdf8]/60 shrink-0 pointer-events-none"
              />
            ) : (
              <div
                className="w-8 h-8 rounded-md border border-[#38bdf8]/50 bg-[#0b234a] flex items-center justify-center font-mono-tabular text-xs font-semibold shrink-0"
                style={{ color: face.accentColor }}
              >
                {face.indexLabel}
              </div>
            )}

            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-[10.5px] text-[#7dd3fc]">
                <GripHorizontal className="w-3.5 h-3.5 text-[#7dd3fc]/80 shrink-0" />
                <span className="truncate">{face.faceNamePt}</span>
              </div>
              <h2 className="text-sm font-bold text-white tracking-tight truncate">
                {face.title}
              </h2>
              <p className="text-[11px] text-[#a5c8eb] truncate">{face.subtitle}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onClose(win.faceId)}
            aria-label={`Fechar minitela ${face.title}`}
            className="w-8 h-8 flex items-center justify-center rounded-md border border-[#38bdf8]/40 text-[#93c5fd] hover:text-white hover:bg-[#38bdf8]/20 transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Menu Buttons List */}
        <div className="mt-2.5 space-y-1.5 overflow-y-auto studio-scroll pr-0.5 flex-1">
          {face.menuItems.length === 0 ? (
            <div className="py-4 px-3 rounded-lg border border-dashed border-[#38bdf8]/35 text-center">
              <p className="text-xs text-[#a5c8eb]">
                Nenhum botão configurado nesta face.
              </p>
              <button
                type="button"
                onClick={() => onOpenFaceConfig(face.id)}
                className="mt-2 px-3 py-1.5 rounded-md bg-[#38bdf8]/20 border border-[#38bdf8]/60 text-xs font-medium text-[#e0f2fe] hover:bg-[#38bdf8]/30 transition-colors"
              >
                Adicionar botões no painel
              </button>
            </div>
          ) : (
            face.menuItems.map((item, idx) => {
              const isSelected = selectedItemId === item.id;
              const wasApplied = appliedPresetId === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleMenuItemClick(item)}
                  className={`w-full min-h-[40px] px-3 py-1.5 rounded-lg border text-left flex items-center justify-between gap-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7dd3fc] ${
                    isSelected
                      ? 'bg-[#12386e]/90 border-[#7dd3fc] text-white'
                      : 'bg-[#0a2146]/75 border-[#38bdf8]/45 text-[#dceeff] hover:bg-[#103063]/85 hover:border-[#7dd3fc]'
                  }`}
                >
                  <div className="min-w-0 flex items-center gap-2">
                    <span className="font-mono-tabular text-[10px] text-[#7dd3fc] shrink-0">
                      {String(idx + 1).padStart(2, '0')}
                    </span>
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-white truncate">
                        {item.label || 'Botão sem título'}
                      </div>
                      {item.subtitle && (
                        <div className="text-[10.5px] text-[#9ec5ea] truncate">
                          {item.subtitle}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="shrink-0 flex items-center gap-1">
                    {wasApplied && item.presetKey && (
                      <Check className="w-3.5 h-3.5 text-[#7dd3fc]" />
                    )}
                    {item.presetKey && !wasApplied && (
                      <Sparkles className="w-3.5 h-3.5 text-[#7dd3fc]" />
                    )}
                    <ChevronRight
                      className={`w-3.5 h-3.5 text-[#7dd3fc] transition-transform duration-150 ${
                        isSelected ? 'rotate-90' : ''
                      }`}
                    />
                  </div>
                </button>
              );
            })
          )}
        </div>

        {/* Mini-Window Footer */}
        <div className="mt-2.5 pt-2 border-t border-[#38bdf8]/25 flex items-center justify-between gap-2 shrink-0">
          <span className="text-[10.5px] text-[#8ab8e6] truncate">
            {carouselLayout
              ? 'Segure e gire · Clique p/ fechar'
              : `${face.menuItems.length} ${face.menuItems.length === 1 ? 'item' : 'itens'} · Clique p/ fechar`}
          </span>
          <button
            type="button"
            onClick={() => onOpenFaceConfig(face.id)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-[#38bdf8]/50 bg-[#0d2a56]/80 text-[11px] font-medium text-[#e0f2fe] hover:bg-[#143a74] transition-colors whitespace-nowrap"
          >
            <SlidersHorizontal className="w-3 h-3 text-[#7dd3fc]" />
            <span>Editar</span>
          </button>
        </div>
      </div>

      {/* Linked Secondary Blue Neon Micro-Window */}
      {selectedItem && (
        <div className="pointer-events-auto relative">
          <div
            className="mx-auto w-[2px] h-2.5 bg-[#38bdf8] shadow-[0_0_8px_#38bdf8] -mt-2.5"
            aria-hidden="true"
          />
          <div className="neon-subwindow-frame rounded-xl p-3 text-[#e8f4ff]">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="text-xs font-semibold text-white truncate">
                  {selectedItem.label}
                </div>
                {selectedItem.subtitle && (
                  <div className="text-[10.5px] text-[#7dd3fc] truncate">
                    {selectedItem.subtitle}
                  </div>
                )}
              </div>
              <button
                type="button"
                onClick={() => setSelectedItemId(null)}
                aria-label="Fechar detalhes"
                className="w-6 h-6 flex items-center justify-center rounded border border-[#38bdf8]/35 text-[#93c5fd] hover:text-white hover:bg-[#38bdf8]/20 transition-colors shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            {selectedItem.isContactForm ? (
              contactSent ? (
                <div className="mt-2 p-2 rounded-lg bg-[#0d2d4a] border border-[#38bdf8]/40 text-xs text-[#d6f0ff]">
                  Mensagem enviada por <strong>{contactName}</strong>. Obrigado!
                </div>
              ) : (
                <form onSubmit={handleContactSubmit} className="mt-2 space-y-1.5">
                  <div className="grid grid-cols-2 gap-1.5">
                    <input
                      type="text"
                      required
                      value={contactName}
                      onChange={(e) => setContactName(e.target.value)}
                      placeholder="Nome"
                      className="px-2 py-1.5 rounded bg-[#071836] border border-[#38bdf8]/40 text-xs text-white placeholder:text-[#7ca7d1] focus:outline-none focus:border-[#7dd3fc]"
                    />
                    <input
                      type="email"
                      required
                      value={contactEmail}
                      onChange={(e) => setContactEmail(e.target.value)}
                      placeholder="E-mail"
                      className="px-2 py-1.5 rounded bg-[#071836] border border-[#38bdf8]/40 text-xs text-white placeholder:text-[#7ca7d1] focus:outline-none focus:border-[#7dd3fc]"
                    />
                  </div>
                  <input
                    type="text"
                    value={contactMessage}
                    onChange={(e) => setContactMessage(e.target.value)}
                    placeholder="Mensagem rápida..."
                    className="w-full px-2 py-1.5 rounded bg-[#071836] border border-[#38bdf8]/40 text-xs text-white placeholder:text-[#7ca7d1] focus:outline-none focus:border-[#7dd3fc]"
                  />
                  <button
                    type="submit"
                    className="w-full py-1.5 rounded-md bg-[#38bdf8] text-xs font-semibold text-[#06152c] hover:bg-[#7dd3fc] transition-colors"
                  >
                    Enviar mensagem
                  </button>
                </form>
              )
            ) : (
              <p className="mt-1.5 text-xs text-[#bddcf7] leading-relaxed">
                {selectedItem.detail ||
                  'Item configurado no menu espacial desta face do cubo.'}
              </p>
            )}

            {selectedItem.presetKey && (
              <div className="mt-1.5 text-[10.5px] text-[#7dd3fc]">
                Preset aplicado em tempo real ao cubo 3D.
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export const FloatingMiniWindow = forwardRef<
  FloatingMiniWindowHandle,
  FloatingMiniWindowProps
>(function FloatingMiniWindow(
  {
    windows,
    faces,
    primaryFaceId,
    isOrganizing,
    isCarouselMode,
    onExitCarouselMode,
    onMoveWindow,
    onBringToFront,
    onCloseWindow,
    onApplyPreset,
    onOpenFaceConfig,
  },
  ref,
) {
  const overlayRef = useRef<HTMLDivElement | null>(null);
  const windowElsRef = useRef(new Map<FaceId, HTMLDivElement | null>());
  const svgLinesRef = useRef(new Map<FaceId, SvgLineNodes>());
  const latestAnchorsRef = useRef<FaceAnchorPoint[]>([]);
  const primaryFaceRef = useRef<FaceId | null>(primaryFaceId);
  primaryFaceRef.current = primaryFaceId;

  // Interactive 3D Carousel state & inertial physics refs
  const [overlaySize, setOverlaySize] = useState({ width: 1000, height: 700 });
  const [carouselAngle, setCarouselAngle] = useState(0);
  const [isCarouselDragging, setIsCarouselDragging] = useState(false);

  const carouselAngleRef = useRef(0);
  const carouselVelRef = useRef(0);
  const holdSpinDirRef = useRef<-1 | 0 | 1>(0);
  const carouselDragRef = useRef<{
    pointerId: number;
    startX: number;
    lastX: number;
    lastTime: number;
    didDrag: boolean;
    clickedFaceId: FaceId | null;
    captureEl: HTMLElement | null;
  } | null>(null);

  // Track overlay dimensions for responsive 3D carousel geometry
  useEffect(() => {
    const el = overlayRef.current;
    if (!el) return;
    const syncSize = () => {
      setOverlaySize({
        width: Math.max(320, el.clientWidth),
        height: Math.max(320, el.clientHeight),
      });
    };
    syncSize();
    const ro = new ResizeObserver(syncSize);
    ro.observe(el);
    return () => ro.disconnect();
  }, [windows.length]);

  // Give a sleek initial orbital sweep whenever entering Carousel Mode
  useEffect(() => {
    if (isCarouselMode) {
      carouselVelRef.current = 2.45;
    } else {
      carouselVelRef.current = 0;
      holdSpinDirRef.current = 0;
      setIsCarouselDragging(false);
    }
  }, [isCarouselMode]);

  // Smooth inertial glide & hold-to-spin rAF loop for the 3D carousel
  useEffect(() => {
    if (!isCarouselMode || windows.length === 0) return;

    let rafId = 0;
    let lastTs = performance.now();

    const step = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
      lastTs = now;

      if (!carouselDragRef.current) {
        let changed = false;

        if (holdSpinDirRef.current !== 0) {
          carouselAngleRef.current += holdSpinDirRef.current * 1.65 * dt;
          carouselVelRef.current = holdSpinDirRef.current * 0.8;
          changed = true;
        } else if (Math.abs(carouselVelRef.current) > 0.004) {
          carouselAngleRef.current += carouselVelRef.current * dt;
          carouselVelRef.current *= Math.exp(-4.2 * dt);
          changed = true;
        } else {
          carouselVelRef.current = 0;
        }

        if (changed) {
          setCarouselAngle(carouselAngleRef.current);
        }
      }

      rafId = requestAnimationFrame(step);
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [isCarouselMode, windows.length]);

  const registerWindowElement = useCallback(
    (faceId: FaceId, el: HTMLDivElement | null) => {
      if (el) windowElsRef.current.set(faceId, el);
      else windowElsRef.current.delete(faceId);
    },
    [],
  );

  const getOrCreateLineSlot = (faceId: FaceId): SvgLineNodes => {
    let slot = svgLinesRef.current.get(faceId);
    if (!slot) {
      slot = {
        group: null,
        glow: null,
        core: null,
        startOuter: null,
        startInner: null,
        endDot: null,
      };
      svgLinesRef.current.set(faceId, slot);
    }
    return slot;
  };

  // Routes each open window's blue neon line to its nearest border edge in real time (zero React re-renders)
  const renderConnectorLines = useCallback((anchors: FaceAnchorPoint[]) => {
    const overlay = overlayRef.current;
    if (!overlay) return;
    const overlayRect = overlay.getBoundingClientRect();

    for (const anchor of anchors) {
      const slot = svgLinesRef.current.get(anchor.faceId);
      const winEl = windowElsRef.current.get(anchor.faceId);
      if (!slot || !slot.group) continue;

      if (!winEl || !anchor.visible) {
        slot.group.style.opacity = '0';
        continue;
      }

      const winRect = winEl.getBoundingClientRect();
      if (winRect.width === 0 || winRect.height === 0) {
        slot.group.style.opacity = '0';
        continue;
      }

      const ax = anchor.x;
      const ay = anchor.y;

      const left = winRect.left - overlayRect.left;
      const right = left + winRect.width;
      const top = winRect.top - overlayRect.top;
      const bottom = top + winRect.height;
      const cx = (left + right) * 0.5;
      const cy = (top + bottom) * 0.5;
      const hw = Math.max(1, winRect.width * 0.5);
      const hh = Math.max(1, winRect.height * 0.5);

      const dx = cx - ax;
      const dy = cy - ay;

      let tx: number;
      let ty: number;
      let d: string;

      if (Math.abs(dx) / hw >= Math.abs(dy) / hh) {
        ty = clamp(ay, top + 28, bottom - 28);
        if (dx >= 0) {
          tx = left;
          const span = Math.max(18, tx - ax);
          const elbowX = ax + span * 0.42;
          const leadX = Math.max(elbowX, tx - 22);
          d = `M ${ax.toFixed(1)} ${ay.toFixed(1)} L ${elbowX.toFixed(1)} ${ay.toFixed(1)} L ${leadX.toFixed(1)} ${ty.toFixed(1)} L ${tx.toFixed(1)} ${ty.toFixed(1)}`;
        } else {
          tx = right;
          const span = Math.max(18, ax - tx);
          const elbowX = ax - span * 0.42;
          const leadX = Math.min(elbowX, tx + 22);
          d = `M ${ax.toFixed(1)} ${ay.toFixed(1)} L ${elbowX.toFixed(1)} ${ay.toFixed(1)} L ${leadX.toFixed(1)} ${ty.toFixed(1)} L ${tx.toFixed(1)} ${ty.toFixed(1)}`;
        }
      } else {
        tx = clamp(ax, left + 34, right - 34);
        ty = dy >= 0 ? top : bottom;
        const midY = ay + (ty - ay) * 0.52;
        d = `M ${ax.toFixed(1)} ${ay.toFixed(1)} L ${ax.toFixed(1)} ${midY.toFixed(1)} L ${tx.toFixed(1)} ${midY.toFixed(1)} L ${tx.toFixed(1)} ${ty.toFixed(1)}`;
      }

      slot.glow?.setAttribute('d', d);
      slot.core?.setAttribute('d', d);
      slot.startOuter?.setAttribute('cx', ax.toFixed(1));
      slot.startOuter?.setAttribute('cy', ay.toFixed(1));
      slot.startInner?.setAttribute('cx', ax.toFixed(1));
      slot.startInner?.setAttribute('cy', ay.toFixed(1));
      slot.endDot?.setAttribute('cx', tx.toFixed(1));
      slot.endDot?.setAttribute('cy', ty.toFixed(1));

      const isPrimary = anchor.faceId === primaryFaceRef.current;
      slot.group.style.opacity = isPrimary ? '1' : '0.72';
    }
  }, []);

  useImperativeHandle(ref, () => ({
    updateAnchors(anchors: FaceAnchorPoint[]) {
      latestAnchorsRef.current = anchors;
      renderConnectorLines(anchors);
    },
  }));

  // Refresh blue neon tether lines live whenever windows move or the 3D carousel rotates
  useEffect(() => {
    if (latestAnchorsRef.current.length > 0) {
      renderConnectorLines(latestAnchorsRef.current);
    }
  }, [windows, isCarouselMode, carouselAngle, overlaySize, renderConnectorLines]);

  // Unified click-and-hold carousel rotation handlers (works on both stage & cards!)
  const startCarouselDrag = useCallback(
    (e: ReactPointerEvent<HTMLDivElement>, clickedFaceId: FaceId | null) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      if ((e.target as HTMLElement).closest('button, input, textarea, select, form, a')) {
        return;
      }
      e.stopPropagation();

      carouselVelRef.current = 0;
      holdSpinDirRef.current = 0;
      carouselDragRef.current = {
        pointerId: e.pointerId,
        startX: e.clientX,
        lastX: e.clientX,
        lastTime: performance.now(),
        didDrag: false,
        clickedFaceId,
        captureEl: e.currentTarget,
      };
      setIsCarouselDragging(true);
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Ignore if capture is unavailable
      }
    },
    [],
  );

  // Global window listeners while holding/dragging the carousel so rotation stays silky even if pointer leaves card bounds
  useEffect(() => {
    if (!isCarouselDragging) return;

    const handleMove = (e: PointerEvent) => {
      const drag = carouselDragRef.current;
      if (!drag || drag.pointerId !== e.pointerId) return;

      const totalDx = e.clientX - drag.startX;
      if (!drag.didDrag && Math.abs(totalDx) > 5) {
        drag.didDrag = true;
      }

      const dx = e.clientX - drag.lastX;
      const now = performance.now();
      const dtSec = Math.max(0.004, (now - drag.lastTime) / 1000);
      drag.lastX = e.clientX;
      drag.lastTime = now;

      const deltaAngle = dx * 0.0078;
      carouselAngleRef.current += deltaAngle;
      setCarouselAngle(carouselAngleRef.current);

      const instVel = clamp(deltaAngle / dtSec, -10, 10);
      carouselVelRef.current = carouselVelRef.current * 0.45 + instVel * 0.55;
    };

    const handleUp = (e: PointerEvent) => {
      const drag = carouselDragRef.current;
      if (!drag || drag.pointerId !== e.pointerId) return;

      const wasClickOnCard = !drag.didDrag && drag.clickedFaceId !== null && e.type !== 'pointercancel';
      const clickedFaceId = drag.clickedFaceId;
      const lastTime = drag.lastTime;
      const captureEl = drag.captureEl;

      carouselDragRef.current = null;
      setIsCarouselDragging(false);

      try {
        captureEl?.releasePointerCapture(e.pointerId);
      } catch {
        // Ignore if already released
      }

      // Stop momentum if user held still before releasing
      if (performance.now() - lastTime > 85) {
        carouselVelRef.current = 0;
      }

      if (wasClickOnCard && clickedFaceId) {
        onCloseWindow(clickedFaceId);
      }
    };

    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleUp);
    window.addEventListener('pointercancel', handleUp);
    return () => {
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
      window.removeEventListener('pointercancel', handleUp);
    };
  }, [isCarouselDragging, onCloseWindow]);

  const handleCarouselWheel = (e: ReactWheelEvent<HTMLDivElement>) => {
    if (!isCarouselMode) return;
    e.stopPropagation();
    const delta = (e.deltaY + e.deltaX) * 0.0032;
    carouselAngleRef.current += delta;
    carouselVelRef.current = clamp(delta * 10, -5, 5);
    setCarouselAngle(carouselAngleRef.current);
  };

  if (windows.length === 0) return null;

  const faceMap = new Map<FaceId, MenuFaceConfig>(faces.map((f) => [f.id, f]));

  // Compute 3D orbital carousel coordinates for every open window when Carousel Mode is active
  const vw = overlaySize.width;
  const vh = overlaySize.height;
  const isPortrait = vw / Math.max(1, vh) < 0.92;

  const stageLeft = isPortrait ? 8 : Math.round(vw * 0.28);
  const stageWidth = Math.max(220, vw - stageLeft - (isPortrait ? 8 : 14));
  const stageTop = isPortrait ? Math.round(vh * 0.33) : 64;
  const stageHeight = Math.max(220, vh - stageTop - (isPortrait ? 106 : 108));
  const stageCenterX = stageLeft + stageWidth * 0.5;
  const stageCenterY = stageTop + stageHeight * 0.48;

  const carouselCardW = isPortrait
    ? Math.min(264, Math.round(stageWidth * 0.68))
    : Math.min(296, Math.max(214, Math.round(stageWidth * 0.38)));
  const carouselMaxH = Math.max(190, Math.min(340, Math.round(stageHeight * 0.72)));
  const radiusX = isPortrait
    ? Math.max(46, Math.min(stageWidth * 0.44 - carouselCardW * 0.28, 138))
    : Math.max(85, Math.min(stageWidth * 0.5 - carouselCardW * 0.52, 265));
  const radiusY = isPortrait ? 22 : Math.min(44, Math.round(stageHeight * 0.11));

  const carouselLayoutMap = new Map<FaceId, CarouselCardLayout>();
  let frontFaceInCarousel: MenuFaceConfig | null = null;

  if (isCarouselMode) {
    const sorted = [...windows].sort(
      (a, b) => FACE_ORDER.indexOf(a.faceId) - FACE_ORDER.indexOf(b.faceId),
    );
    const n = sorted.length;
    let bestDepth = -Infinity;
    let bestFaceId: FaceId = sorted[0].faceId;

    const rawEntries = sorted.map((w, idx) => {
      const theta = carouselAngle + (idx / n) * Math.PI * 2;
      const sinT = Math.sin(theta);
      const cosT = Math.cos(theta);
      if (cosT > bestDepth) {
        bestDepth = cosT;
        bestFaceId = w.faceId;
      }
      return { w, sinT, cosT };
    });

    frontFaceInCarousel = faceMap.get(bestFaceId) ?? null;

    for (const { w, sinT, cosT } of rawEntries) {
      const depth01 = (cosT + 1) * 0.5;
      const scale = n === 1 ? 1 : 0.74 + depth01 * 0.26;
      const opacity = n === 1 ? 1 : 0.56 + depth01 * 0.44;
      const rotateY = n === 1 ? -sinT * 18 : -sinT * 30;
      const x = stageCenterX + sinT * radiusX - carouselCardW * 0.5;
      const y = stageCenterY - carouselMaxH * 0.48 + cosT * radiusY;
      const zIndex = Math.round(35 + depth01 * 30);

      carouselLayoutMap.set(w.faceId, {
        x: Math.round(x),
        y: Math.round(y),
        width: carouselCardW,
        maxHeight: carouselMaxH,
        zIndex,
        scale,
        opacity,
        rotateY,
        isFront: w.faceId === bestFaceId,
      });
    }
  }

  return (
    <div
      ref={overlayRef}
      className="absolute inset-0 z-20 pointer-events-none overflow-hidden"
    >
      {/* Interactive 3D Carousel Drag Stage & Neon Orbital Track (occupies ONLY the remaining space, leaving cube & robot 100% free!) */}
      {isCarouselMode && (
        <div
          style={{
            left: `${stageLeft}px`,
            top: `${stageTop}px`,
            width: `${stageWidth}px`,
            height: `${stageHeight}px`,
          }}
          onPointerDown={(e) => startCarouselDrag(e, null)}
          onWheel={handleCarouselWheel}
          className={`absolute z-10 pointer-events-auto select-none touch-none ${
            isCarouselDragging ? 'cursor-grabbing' : 'cursor-grab'
          }`}
          aria-label="Carrossel interativo de minitelas — clique e arraste para girar"
        >
          {/* Neon 3D elliptical orbital track */}
          <svg
            className="absolute inset-0 w-full h-full pointer-events-none"
            aria-hidden="true"
          >
            <ellipse
              cx={stageWidth * 0.5}
              cy={stageHeight * 0.56}
              rx={Math.max(70, radiusX + carouselCardW * 0.22)}
              ry={Math.max(26, radiusY + 26)}
              fill="none"
              stroke="#38bdf8"
              strokeOpacity="0.26"
              strokeWidth="2"
              strokeDasharray="8 6"
            />
            <ellipse
              cx={stageWidth * 0.5}
              cy={stageHeight * 0.56}
              rx={Math.max(50, radiusX * 0.72)}
              ry={Math.max(16, radiusY * 0.65)}
              fill="none"
              stroke="#7dd3fc"
              strokeOpacity="0.16"
              strokeWidth="1.2"
            />
          </svg>

          {/* Compact Carousel Navigation & Mode Bar */}
          <div
            className="absolute bottom-2 left-1/2 -translate-x-1/2 z-40 pointer-events-auto flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#081938] border border-[#38bdf8]/70 shadow-[0_0_18px_rgba(56,189,248,0.28)]"
            onPointerDown={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onPointerDown={(e) => {
                e.stopPropagation();
                holdSpinDirRef.current = 1;
              }}
              onPointerUp={() => {
                holdSpinDirRef.current = 0;
              }}
              onPointerLeave={() => {
                holdSpinDirRef.current = 0;
              }}
              onPointerCancel={() => {
                holdSpinDirRef.current = 0;
              }}
              title="Mantenha pressionado para girar à esquerda"
              aria-label="Girar carrossel à esquerda"
              className="w-8 h-8 flex items-center justify-center rounded-md border border-[#38bdf8]/50 bg-[#0d2854] text-[#e0f2fe] hover:bg-[#143a74] active:bg-[#38bdf8] active:text-[#06152c] transition-colors"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>

            <div className="px-2 text-center min-w-[132px] max-w-[200px]">
              <div className="flex items-center justify-center gap-1.5 text-[11px] font-semibold text-white truncate">
                <RotateCw className="w-3 h-3 text-[#7dd3fc] shrink-0" />
                <span className="truncate">
                  {frontFaceInCarousel
                    ? `${frontFaceInCarousel.indexLabel} · ${frontFaceInCarousel.title}`
                    : 'Carrossel 3D'}
                </span>
              </div>
              <div className="text-[10px] text-[#8ab8e6] truncate">
                Segure e arraste para girar
              </div>
            </div>

            <button
              type="button"
              onPointerDown={(e) => {
                e.stopPropagation();
                holdSpinDirRef.current = -1;
              }}
              onPointerUp={() => {
                holdSpinDirRef.current = 0;
              }}
              onPointerLeave={() => {
                holdSpinDirRef.current = 0;
              }}
              onPointerCancel={() => {
                holdSpinDirRef.current = 0;
              }}
              title="Mantenha pressionado para girar à direita"
              aria-label="Girar carrossel à direita"
              className="w-8 h-8 flex items-center justify-center rounded-md border border-[#38bdf8]/50 bg-[#0d2854] text-[#e0f2fe] hover:bg-[#143a74] active:bg-[#38bdf8] active:text-[#06152c] transition-colors"
            >
              <ChevronRight className="w-4 h-4" />
            </button>

            <span className="w-px h-5 bg-[#38bdf8]/30 mx-0.5" aria-hidden="true" />

            <button
              type="button"
              onClick={onExitCarouselMode}
              title="Voltar ao posicionamento livre das janelas"
              className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-md border border-[#38bdf8]/50 bg-[#0d2854] text-[11px] font-medium text-[#e0f2fe] hover:bg-[#143a74] transition-colors whitespace-nowrap"
            >
              <LayoutGrid className="w-3.5 h-3.5 text-[#7dd3fc]" />
              <span className="hidden sm:inline">Modo livre</span>
            </button>
          </div>
        </div>
      )}

      {/* Multi-Window Live Blue Neon SVG Connecting Lines */}
      <svg
        className="absolute inset-0 w-full h-full pointer-events-none z-20"
        aria-hidden="true"
      >
        {windows.map((win) => {
          const isPrimary = win.faceId === primaryFaceId;
          return (
            <g
              key={win.faceId}
              ref={(el) => {
                getOrCreateLineSlot(win.faceId).group = el;
              }}
              style={{ opacity: 0, transition: 'opacity 140ms ease-out' }}
            >
              <path
                ref={(el) => {
                  getOrCreateLineSlot(win.faceId).glow = el;
                }}
                fill="none"
                stroke="#38bdf8"
                strokeOpacity={isPrimary ? '0.36' : '0.24'}
                strokeWidth={isPrimary ? '7' : '5'}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <path
                ref={(el) => {
                  getOrCreateLineSlot(win.faceId).core = el;
                }}
                fill="none"
                stroke="#7dd3fc"
                strokeWidth={isPrimary ? '2.1' : '1.6'}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <circle
                ref={(el) => {
                  getOrCreateLineSlot(win.faceId).startOuter = el;
                }}
                r={isPrimary ? '7' : '5.5'}
                fill="rgba(56, 189, 248, 0.22)"
                stroke="#38bdf8"
                strokeWidth="1.5"
              />
              <circle
                ref={(el) => {
                  getOrCreateLineSlot(win.faceId).startInner = el;
                }}
                r="2.8"
                fill="#e0f2fe"
              />
              <circle
                ref={(el) => {
                  getOrCreateLineSlot(win.faceId).endDot = el;
                }}
                r="4.2"
                fill="#38bdf8"
                stroke="#e0f2fe"
                strokeWidth="1.5"
              />
            </g>
          );
        })}
      </svg>

      {/* Independent Movable / 3D Carousel Floating Micro-Windows */}
      {windows.map((win) => {
        const face = faceMap.get(win.faceId);
        if (!face) return null;
        return (
          <DraggableMiniWindowCard
            key={win.faceId}
            win={win}
            face={face}
            isPrimary={win.faceId === primaryFaceId}
            isOrganizing={isOrganizing}
            carouselLayout={isCarouselMode ? (carouselLayoutMap.get(win.faceId) ?? null) : null}
            isCarouselDragging={isCarouselDragging}
            onCarouselPointerDown={isCarouselMode ? startCarouselDrag : undefined}
            overlayRef={overlayRef}
            registerElement={registerWindowElement}
            onMove={onMoveWindow}
            onBringToFront={onBringToFront}
            onClose={onCloseWindow}
            onApplyPreset={onApplyPreset}
            onOpenFaceConfig={onOpenFaceConfig}
          />
        );
      })}
    </div>
  );
});
