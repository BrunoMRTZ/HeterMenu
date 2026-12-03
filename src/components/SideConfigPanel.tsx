import { useEffect, useRef, type ChangeEvent } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Eye,
  Layers,
  Plus,
  RotateCcw,
  Sliders,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { mountDatGui, type DatGuiBridge } from '../gui/setupDatGui';
import type {
  CubeParams,
  FaceId,
  FaceMenuItem,
  MenuFaceConfig,
  TextureStylePreset,
} from '../types/cube';

interface SideConfigPanelProps {
  isOpen: boolean;
  onClose: () => void;
  params: CubeParams;
  faces: MenuFaceConfig[];
  activeFace: FaceId;
  activeTab: 'gui' | 'textures';
  onTabChange: (tab: 'gui' | 'textures') => void;
  selectedEditFace: FaceId;
  onSelectedEditFaceChange: (faceId: FaceId) => void;
  onParamsChange: (partial: Partial<CubeParams>) => void;
  onFaceChange: (faceId: FaceId, patch: Partial<MenuFaceConfig>) => void;
  onFocusFace: (faceId: FaceId) => void;
  onOpenMiniWindow: (faceId: FaceId) => void;
  onNextFace: () => void;
  onResetCamera: () => void;
  onResetDefaults: () => void;
}

const TEXTURE_STYLE_OPTIONS: Array<{ value: TextureStylePreset; label: string }> = [
  { value: 'editorial', label: 'Editorial' },
  { value: 'grid', label: 'Grade' },
  { value: 'metallic', label: 'Metálico' },
  { value: 'geometric', label: 'Geométrico' },
];

export function SideConfigPanel({
  isOpen,
  onClose,
  params,
  faces,
  activeFace,
  activeTab,
  onTabChange,
  selectedEditFace,
  onSelectedEditFaceChange,
  onParamsChange,
  onFaceChange,
  onFocusFace,
  onOpenMiniWindow,
  onNextFace,
  onResetCamera,
  onResetDefaults,
}: SideConfigPanelProps) {
  const guiHostRef = useRef<HTMLDivElement | null>(null);
  const guiBridgeRef = useRef<DatGuiBridge | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handlersRef = useRef({
    onParamsChange,
    onNextFace,
    onResetCamera,
    onResetDefaults,
  });
  handlersRef.current = {
    onParamsChange,
    onNextFace,
    onResetCamera,
    onResetDefaults,
  };

  useEffect(() => {
    const host = guiHostRef.current;
    if (!host) return;

    const bridge = mountDatGui(host, params, {
      onParamsChange: (partial) => handlersRef.current.onParamsChange(partial),
      onNextFace: () => handlersRef.current.onNextFace(),
      onResetCamera: () => handlersRef.current.onResetCamera(),
      onResetDefaults: () => handlersRef.current.onResetDefaults(),
    });
    guiBridgeRef.current = bridge;

    return () => {
      bridge.destroy();
      guiBridgeRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    guiBridgeRef.current?.syncFromParams(params);
  }, [params]);

  const currentFace = faces.find((f) => f.id === selectedEditFace) ?? faces[0];

  const handleFileUpload = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onFaceChange(currentFace.id, {
          customTextureUrl: reader.result,
          customTextureName: file.name,
        });
        onFocusFace(currentFace.id);
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleRemoveCustomTexture = (faceId: FaceId) => {
    onFaceChange(faceId, {
      customTextureUrl: null,
      customTextureName: null,
    });
  };

  // --- Menu Item Manipulation (always synced between cube face and its floating mini-window) ---
  const handleAddMenuItem = () => {
    const nextIndex = currentFace.menuItems.length + 1;
    const newItem: FaceMenuItem = {
      id: `${currentFace.id}-${Date.now()}`,
      label: `Nova Opção ${nextIndex}`,
      subtitle: 'Ação personalizada',
      detail: `Conteúdo personalizado vinculado à face ${currentFace.title}.`,
    };
    onFaceChange(currentFace.id, {
      menuItems: [...currentFace.menuItems, newItem],
    });
  };

  const handleUpdateMenuItem = (
    itemId: string,
    patch: Partial<FaceMenuItem>,
  ) => {
    onFaceChange(currentFace.id, {
      menuItems: currentFace.menuItems.map((item) =>
        item.id === itemId ? { ...item, ...patch } : item,
      ),
    });
  };

  const handleDeleteMenuItem = (itemId: string) => {
    onFaceChange(currentFace.id, {
      menuItems: currentFace.menuItems.filter((item) => item.id !== itemId),
    });
  };

  const handleMoveMenuItem = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= currentFace.menuItems.length) return;
    const next = [...currentFace.menuItems];
    const [moved] = next.splice(index, 1);
    next.splice(target, 0, moved);
    onFaceChange(currentFace.id, { menuItems: next });
  };

  return (
    <>
      {/* Mobile backdrop scrim when drawer is open (solid rgba, zero backdrop-filter over WebGL) */}
      {isOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/55 md:hidden"
          onClick={onClose}
          aria-hidden="true"
        />
      )}

      <aside
        aria-label="Painel lateral de configuração"
        className={`fixed top-0 right-0 z-40 h-full w-[min(328px,90vw)] bg-[#10141c] border-l border-white/10 flex flex-col transition-transform duration-200 ease-out ${
          isOpen ? 'translate-x-0' : 'translate-x-full'
        }`}
      >
        {/* Panel Header */}
        <div className="flex items-center justify-between px-4 py-3.5 border-b border-white/10 shrink-0">
          <div>
            <h2 className="text-sm font-semibold text-[#f3f5f8] tracking-tight">
              Painel de Controle
            </h2>
            <p className="text-[11px] text-[#8f9bad]">
              dat.GUI · Faces, Texturas e Minitela
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar painel lateral"
            className="w-9 h-9 md:w-8 md:h-8 flex items-center justify-center rounded-md text-[#9aa5b5] hover:text-[#f3f5f8] hover:bg-white/8 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#e59838]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Segmented Tab Switcher */}
        <div className="px-4 py-3 border-b border-white/8 shrink-0">
          <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-[#171c26]">
            <button
              type="button"
              onClick={() => onTabChange('gui')}
              className={`flex items-center justify-center gap-1.5 py-2 px-3 rounded-md text-xs font-medium whitespace-nowrap transition-colors ${
                activeTab === 'gui'
                  ? 'bg-[#252d3d] text-[#f3f5f8]'
                  : 'text-[#8f9bad] hover:text-[#d5dce6]'
              }`}
            >
              <Sliders className="w-3.5 h-3.5 shrink-0" />
              <span>dat.GUI</span>
            </button>
            <button
              type="button"
              onClick={() => onTabChange('textures')}
              className={`flex items-center justify-center gap-1.5 py-2 px-3 rounded-md text-xs font-medium whitespace-nowrap transition-colors ${
                activeTab === 'textures'
                  ? 'bg-[#252d3d] text-[#f3f5f8]'
                  : 'text-[#8f9bad] hover:text-[#d5dce6]'
              }`}
            >
              <Layers className="w-3.5 h-3.5 shrink-0" />
              <span>Faces & Menu</span>
            </button>
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto studio-scroll">
          {/* Tab 1: Real dat.GUI host (kept mounted to preserve folder state) */}
          <div className={activeTab === 'gui' ? 'block pb-4' : 'hidden'}>
            <div ref={guiHostRef} className="dat-gui-host w-full" />
          </div>

          {/* Tab 2: Unified Face Texture + Mini-Window Menu Editor */}
          {activeTab === 'textures' && (
            <div className="p-4 space-y-4">
              {/* Face selector grid */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-medium text-[#c8d1de]">
                    Face & Minitela sincronizada
                  </span>
                  <button
                    type="button"
                    onClick={() => onSelectedEditFaceChange(activeFace)}
                    className="text-[11px] text-[#38bdf8] hover:underline whitespace-nowrap"
                  >
                    Usar face ativa
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-1.5">
                  {faces.map((face) => {
                    const isSelected = face.id === currentFace.id;
                    const isFacing = face.id === activeFace;
                    return (
                      <button
                        key={face.id}
                        type="button"
                        onClick={() => {
                          onSelectedEditFaceChange(face.id);
                          onFocusFace(face.id);
                        }}
                        className={`flex items-center justify-between px-2.5 py-2 rounded-md border text-left transition-colors ${
                          isSelected
                            ? 'bg-[#172233] border-[#38bdf8]/75 text-[#f3f5f8]'
                            : 'bg-[#141922] border-white/8 text-[#9aa5b5] hover:border-white/20 hover:text-[#e5eaf2]'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span
                              className="font-mono-tabular text-[10px]"
                              style={{ color: face.accentColor }}
                            >
                              {face.indexLabel}
                            </span>
                            <span className="text-xs font-medium truncate">
                              {face.title}
                            </span>
                          </div>
                          <div className="text-[10px] text-[#788496] truncate">
                            {face.menuItems.length} itens ·{' '}
                            {face.customTextureUrl ? 'Img' : face.faceNamePt}
                          </div>
                        </div>
                        {isFacing && (
                          <Eye
                            className="w-3.5 h-3.5 text-[#38bdf8] shrink-0 ml-1"
                            aria-label="Face ativa"
                          />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="h-px bg-white/8" />

              {/* Face Header + Preview Mini-Window Action */}
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-xs font-semibold text-[#f3f5f8]">
                    Face {currentFace.indexLabel} — {currentFace.faceNamePt}
                  </h3>
                  <p className="text-[11px] text-[#8490a3]">
                    Mesma configuração para face e minitela
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onOpenMiniWindow(currentFace.id)}
                  className="px-2.5 py-1.5 text-[11px] font-medium rounded-md border border-[#38bdf8]/50 bg-[#0d274a] text-[#e0f2fe] hover:bg-[#143766] transition-colors whitespace-nowrap"
                >
                  Abrir minitela
                </button>
              </div>

              {/* Face Title, Subtitle & Accent */}
              <div className="space-y-2.5">
                <div>
                  <label
                    htmlFor="face-title-input"
                    className="block text-[11px] font-medium text-[#9aa5b5] mb-1"
                  >
                    Título (face e minitela)
                  </label>
                  <input
                    id="face-title-input"
                    type="text"
                    maxLength={22}
                    value={currentFace.title}
                    onChange={(e) =>
                      onFaceChange(currentFace.id, { title: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-md bg-[#161b25] border border-white/10 text-xs text-[#f3f5f8] focus:outline-none focus:border-[#38bdf8]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="face-subtitle-input"
                    className="block text-[11px] font-medium text-[#9aa5b5] mb-1"
                  >
                    Subtítulo (face e minitela)
                  </label>
                  <input
                    id="face-subtitle-input"
                    type="text"
                    maxLength={32}
                    value={currentFace.subtitle}
                    onChange={(e) =>
                      onFaceChange(currentFace.id, { subtitle: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-md bg-[#161b25] border border-white/10 text-xs text-[#f3f5f8] focus:outline-none focus:border-[#38bdf8]"
                  />
                </div>

                <div className="flex items-center justify-between pt-0.5">
                  <label
                    htmlFor="face-accent-input"
                    className="text-[11px] font-medium text-[#9aa5b5]"
                  >
                    Cor de destaque da face
                  </label>
                  <div className="flex items-center gap-2">
                    <span className="font-mono-tabular text-[11px] text-[#aeb8c7]">
                      {currentFace.accentColor.toUpperCase()}
                    </span>
                    <input
                      id="face-accent-input"
                      type="color"
                      value={currentFace.accentColor}
                      onChange={(e) =>
                        onFaceChange(currentFace.id, { accentColor: e.target.value })
                      }
                      className="w-7 h-7 rounded cursor-pointer bg-transparent border border-white/15"
                    />
                  </div>
                </div>
              </div>

              <div className="h-px bg-white/8" />

              {/* Menu Items Manipulation Section */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <div>
                    <h4 className="text-xs font-semibold text-[#f3f5f8]">
                      Itens do Menu da Minitela
                    </h4>
                    <p className="text-[11px] text-[#8490a3]">
                      Adicione, edite, reordene ou remova botões
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleAddMenuItem}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-[#38bdf8]/20 border border-[#38bdf8]/55 text-[11px] font-semibold text-[#e0f2fe] hover:bg-[#38bdf8]/30 transition-colors whitespace-nowrap"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Botão</span>
                  </button>
                </div>

                <div className="space-y-2">
                  {currentFace.menuItems.map((item, idx) => (
                    <div
                      key={item.id}
                      className="rounded-lg border border-white/10 bg-[#141923] p-2.5 space-y-2"
                    >
                      <div className="flex items-center justify-between gap-1.5">
                        <span className="font-mono-tabular text-[10px] text-[#7dd3fc]">
                          Botão {String(idx + 1).padStart(2, '0')}
                        </span>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => handleMoveMenuItem(idx, -1)}
                            disabled={idx === 0}
                            aria-label="Mover botão para cima"
                            className="p-1 rounded text-[#9aa5b5] hover:text-white hover:bg-white/10 disabled:opacity-30 transition-colors"
                          >
                            <ArrowUp className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleMoveMenuItem(idx, 1)}
                            disabled={idx === currentFace.menuItems.length - 1}
                            aria-label="Mover botão para baixo"
                            className="p-1 rounded text-[#9aa5b5] hover:text-white hover:bg-white/10 disabled:opacity-30 transition-colors"
                          >
                            <ArrowDown className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteMenuItem(item.id)}
                            aria-label="Remover botão"
                            className="p-1 rounded text-[#f28b82] hover:bg-[#3a2229] transition-colors"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      </div>

                      <input
                        type="text"
                        value={item.label}
                        maxLength={32}
                        placeholder="Rótulo do botão"
                        onChange={(e) =>
                          handleUpdateMenuItem(item.id, { label: e.target.value })
                        }
                        className="w-full px-2.5 py-1.5 rounded bg-[#10141c] border border-white/10 text-xs text-[#f3f5f8] focus:outline-none focus:border-[#38bdf8]"
                      />
                      <input
                        type="text"
                        value={item.subtitle}
                        maxLength={44}
                        placeholder="Subtítulo curto"
                        onChange={(e) =>
                          handleUpdateMenuItem(item.id, { subtitle: e.target.value })
                        }
                        className="w-full px-2.5 py-1.5 rounded bg-[#10141c] border border-white/8 text-[11px] text-[#b4bfd0] focus:outline-none focus:border-[#38bdf8]"
                      />
                      <textarea
                        rows={2}
                        value={item.detail}
                        placeholder="Descrição exibida ao clicar neste botão..."
                        onChange={(e) =>
                          handleUpdateMenuItem(item.id, { detail: e.target.value })
                        }
                        className="w-full px-2.5 py-1.5 rounded bg-[#10141c] border border-white/8 text-[11px] text-[#9aa5b5] focus:outline-none focus:border-[#38bdf8] resize-none"
                      />
                    </div>
                  ))}
                </div>
              </div>

              <div className="h-px bg-white/8" />

              {/* Custom Image Uploader & Procedural Style */}
              <div className="space-y-2.5">
                <h4 className="text-xs font-semibold text-[#f3f5f8]">
                  Textura da Face
                </h4>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif"
                  onChange={handleFileUpload}
                  className="hidden"
                />

                {currentFace.customTextureUrl ? (
                  <div className="rounded-lg border border-white/10 bg-[#151a24] p-2.5 space-y-2">
                    <div className="relative aspect-video w-full overflow-hidden rounded-md bg-[#0b0e14]">
                      <img
                        src={currentFace.customTextureUrl}
                        alt={`Textura personalizada da face ${currentFace.title}`}
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] text-[#aeb8c7] truncate">
                        {currentFace.customTextureName || 'textura-personalizada'}
                      </span>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => fileInputRef.current?.click()}
                          className="px-2.5 py-1.5 rounded text-[11px] font-medium bg-[#222b3a] text-[#f3f5f8] hover:bg-[#2c374b] transition-colors"
                        >
                          Trocar
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRemoveCustomTexture(currentFace.id)}
                          aria-label="Remover textura personalizada"
                          className="p-1.5 rounded bg-[#2a1a1f] text-[#f28b82] hover:bg-[#3a2229] transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="w-full py-4 px-3 rounded-lg border border-dashed border-white/18 bg-[#141923] hover:bg-[#19202d] hover:border-[#38bdf8]/60 transition-colors flex flex-col items-center justify-center gap-1 text-center"
                  >
                    <Upload className="w-4 h-4 text-[#38bdf8]" />
                    <span className="text-xs font-medium text-[#e5eaf2]">
                      Carregar textura personalizada
                    </span>
                    <span className="text-[11px] text-[#7f8ba0]">
                      PNG, JPG ou WebP aplicado nesta face
                    </span>
                  </button>
                )}

                <div className="grid grid-cols-2 gap-1.5">
                  {TEXTURE_STYLE_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => {
                        onFaceChange(currentFace.id, {
                          textureStyle: opt.value,
                          customTextureUrl: null,
                          customTextureName: null,
                        });
                      }}
                      className={`py-2 px-2.5 rounded-md text-xs font-medium border transition-colors ${
                        !currentFace.customTextureUrl &&
                        currentFace.textureStyle === opt.value
                          ? 'bg-[#1a2638] border-[#38bdf8]/70 text-[#f3f5f8]'
                          : 'bg-[#141922] border-white/8 text-[#9aa5b5] hover:text-[#e5eaf2]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Panel Footer */}
        <div className="px-4 py-3 border-t border-white/10 shrink-0 flex items-center justify-between gap-2 bg-[#0d1118]">
          <button
            type="button"
            onClick={onResetCamera}
            className="flex-1 py-2 px-3 rounded-md text-xs font-medium text-[#c8d1de] bg-[#171d28] hover:bg-[#1f2736] transition-colors whitespace-nowrap"
          >
            Centralizar
          </button>
          <button
            type="button"
            onClick={onResetDefaults}
            className="flex items-center justify-center gap-1.5 py-2 px-3 rounded-md text-xs font-medium text-[#e59838] bg-[#1e1b17] border border-[#e59838]/30 hover:bg-[#2a241c] transition-colors whitespace-nowrap"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Resetar</span>
          </button>
        </div>
      </aside>
    </>
  );
}
