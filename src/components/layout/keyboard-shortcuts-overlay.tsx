import { X } from "lucide-react"
import { useUiStore } from "@/stores/ui-store"
import { SHORTCUT_DEFINITIONS, type ShortcutDef } from "@/hooks/use-keyboard-shortcuts"

const CATEGORIES = ["Navigation", "Panels", "Actions", "Selection"] as const

function ShortcutRow({ shortcut }: { shortcut: ShortcutDef }) {
  return (
    <div className="flex items-center justify-between py-2 px-1">
      <span className="font-mono text-[11px] text-white/60">
        {shortcut.description}
      </span>
      <kbd className="font-mono text-[10px] text-white/40 border border-white/10 rounded px-2 py-0.5 bg-white/5 min-w-[32px] text-center">
        {shortcut.label}
      </kbd>
    </div>
  )
}

export function KeyboardShortcutsOverlay() {
  const open = useUiStore((s) => s.shortcutOverlayOpen)
  const setOpen = useUiStore((s) => s.setShortcutOverlayOpen)

  if (!open) return null

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center">
      {/* Backdrop */}
      <div
        className="absolute inset-0 bg-black/60 backdrop-blur-sm"
        onClick={() => setOpen(false)}
      />

      {/* Modal */}
      <div
        className="relative w-full max-w-[480px] rounded-xl border border-white/[0.08] shadow-2xl overflow-hidden sentinel-cmd-palette-in"
        style={{
          background: "linear-gradient(180deg, #0e1320 0%, #0a0f1a 100%)",
        }}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/[0.06]">
          <div>
            <h2 className="font-mono text-sm text-white/90 font-semibold tracking-wide">
              KEYBOARD SHORTCUTS
            </h2>
            <p className="font-mono text-[10px] text-white/30 mt-0.5">
              Press <kbd className="text-white/50">?</kbd> to toggle this overlay
            </p>
          </div>
          <button
            onClick={() => setOpen(false)}
            className="p-1.5 text-white/30 hover:text-white/60 transition-colors rounded hover:bg-white/5"
          >
            <X size={16} />
          </button>
        </div>

        {/* Body */}
        <div className="px-6 py-4 max-h-[60vh] overflow-y-auto">
          {CATEGORIES.map((category) => {
            const shortcuts = SHORTCUT_DEFINITIONS.filter(
              (s) => s.category === category
            )
            // Deduplicate "1-9" — only show first
            const seen = new Set<string>()
            const filteredShortcuts = shortcuts.filter((s) => {
              if (seen.has(s.label)) return false
              seen.add(s.label)
              return true
            })

            if (filteredShortcuts.length === 0) return null

            return (
              <div key={category} className="mb-5 last:mb-0">
                <h3 className="font-mono text-[9px] text-white/25 tracking-[0.2em] uppercase mb-2">
                  {category}
                </h3>
                <div className="divide-y divide-white/[0.04]">
                  {filteredShortcuts.map((s) => (
                    <ShortcutRow key={s.key + s.label} shortcut={s} />
                  ))}
                </div>
              </div>
            )
          })}
        </div>

        {/* Footer */}
        <div className="border-t border-white/[0.06] px-6 py-3 flex items-center justify-center">
          <span className="font-mono text-[8px] text-white/15 tracking-wider">
            SENTINEL MARITIME INTELLIGENCE PLATFORM
          </span>
        </div>
      </div>
    </div>
  )
}
