import { naturalMidi, PRESETS } from '@vonhac/core'
import { useEffect } from 'react'
import { getEditor, redo, select, setTool, undo } from '@/entities/score'
import { deleteSelected, moveSelection, pitchBy } from '@/features/edit-note'
import { placeNext } from '@/features/place-note'
import { togglePlay } from '@/features/playback'
import { isTypingTarget, keyBelongsToTarget } from '@/shared/lib/keyboardTarget'

export { isTypingTarget, keyBelongsToTarget }

const BASES = [1, 2, 4, 8, 16]

export interface ShortcutHost {
  enabled: boolean
  pageBy: (d: 1 | -1) => void
  toggleStage?: () => void
  /** Escape: close the open flyout/stage; returns whether something was closed. */
  closePanel: () => boolean
}

/**
 * Teacher keys (ignored while typing or while a dialog is open): Space play/stop, Ctrl+Z / Ctrl+Y,
 * arrows move the selection / pitch, 1-7 write Đô..Si after the selection, Shift+digit
 * picks a value, 0 rest, "." dot, Delete, PageUp/PageDown, Escape.
 */
export function useShortcuts(host: ShortcutHost): void {
  useEffect(() => {
    if (!host.enabled) return
    // how the focused element got focus: right after a pointer press on that control, or otherwise
    let lastPointer = Number.NEGATIVE_INFINITY
    let lastPointerTarget: EventTarget | null = null
    let pointerFocused: EventTarget | null = null
    const onPointer = (e: PointerEvent) => {
      lastPointer = performance.now()
      lastPointerTarget = e.target
    }
    const onFocus = (e: FocusEvent) => {
      const target = e.target as Node | null
      const ptr = lastPointerTarget as Node | null
      const sameControl =
        target !== null && ptr !== null && (target === ptr || target.contains(ptr))
      pointerFocused = performance.now() - lastPointer < 800 && sameControl ? e.target : null
    }
    const onKey = (e: KeyboardEvent) => {
      if (document.querySelector('[data-art-page-active="true"]')) return
      if (isTypingTarget(e.target) || e.altKey) return
      if (keyBelongsToTarget(e.target, e.key, pointerFocused === e.target)) return
      const mod = e.ctrlKey || e.metaKey
      const k = e.key
      if (mod) {
        if (k === 'z' || k === 'Z') {
          e.preventDefault()
          if (e.shiftKey) redo()
          else undo()
        } else if (k === 'y' || k === 'Y') {
          e.preventDefault()
          redo()
        }
        return
      }
      const digit = /^Digit([0-9])$/.exec(e.code)?.[1]
      if (k === ' ' || e.code === 'Space') {
        e.preventDefault()
        ;(document.activeElement as HTMLElement | null)?.blur?.()
        togglePlay()
      } else if (k === 'ArrowLeft' || k === 'ArrowRight') {
        e.preventDefault()
        moveSelection(k === 'ArrowRight' ? 1 : -1)
      } else if (k === 'ArrowUp' || k === 'ArrowDown') {
        e.preventDefault()
        pitchBy(k === 'ArrowUp' ? 1 : -1)
      } else if (digit && e.shiftKey) {
        const preset = PRESETS[getEditor().score.preset]
        const bases = BASES.filter((b) => [...preset.noteValues, ...preset.restValues].includes(b))
        const b = bases[Number(digit) - 1]
        if (b) setTool({ base: b, dot: false })
      } else if (digit === '0' || k === 'r' || k === 'R') {
        setTool({ rest: !getEditor().tool.rest })
      } else if (digit && Number(digit) >= 1 && Number(digit) <= 7) {
        e.preventDefault()
        // fast entry: a new note right after the selected one (↑ ↓ change the selected pitch)
        placeNext(naturalMidi(Number(digit) - 1, 4))
      } else if (k === '.') {
        setTool({ dot: !getEditor().tool.dot })
      } else if (k === 'Delete' || k === 'Backspace') {
        e.preventDefault()
        deleteSelected()
      } else if (k === 'f' || k === 'F') {
        e.preventDefault()
        host.toggleStage?.()
      } else if (k === 'PageDown' || k === 'PageUp') {
        e.preventDefault()
        host.pageBy(k === 'PageDown' ? 1 : -1)
      } else if (k === 'Escape') {
        if (!host.closePanel()) select(null)
      }
    }
    window.addEventListener('keydown', onKey)
    window.addEventListener('pointerdown', onPointer, true)
    window.addEventListener('focusin', onFocus, true)
    return () => {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('pointerdown', onPointer, true)
      window.removeEventListener('focusin', onFocus, true)
    }
  }, [host])
}
