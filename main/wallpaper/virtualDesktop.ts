export interface Rect {
  x: number
  y: number
  width: number
  height: number
}

export interface DisplayLike {
  id: number | string
  label?: string
  bounds: Rect
  scaleFactor: number
}

export interface DisplayGeometrySnapshot {
  id: string
  label: string
  scaleFactor: number
  dipBounds: Rect
  physicalBounds: Rect
}

export interface VirtualDesktopGeometry {
  displays: DisplayGeometrySnapshot[]
  /** Union of all displays in Electron DIP coordinates (may have negative x/y). */
  dipBounds: Rect
  /** Union of all displays in native physical pixels (per-display converted for mixed DPI). */
  physicalBounds: Rect
}

export function unionRects(rects: readonly Rect[]): Rect {
  if (!rects.length) {
    return { x: 0, y: 0, width: 0, height: 0 }
  }

  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity

  for (const r of rects) {
    if (r.x < minX) minX = r.x
    if (r.y < minY) minY = r.y
    if (r.x + r.width > maxX) maxX = r.x + r.width
    if (r.y + r.height > maxY) maxY = r.y + r.height
  }

  return {
    x: Math.round(minX),
    y: Math.round(minY),
    width: Math.max(0, Math.round(maxX - minX)),
    height: Math.max(0, Math.round(maxY - minY)),
  }
}

/**
 * Computes the virtual desktop union across all connected monitors in both
 * Electron DIP space and Windows physical pixel space.
 *
 * Each display is converted individually before computing the physical union so
 * mixed-DPI layouts (e.g. 100% + 125% + 150%) and negative monitor coordinates
 * (left/above primary) preserve exact physical coverage without gaps or clipping.
 */
export function computeVirtualDesktopGeometry(
  displays: readonly DisplayLike[],
  dipToPhysical?: (display: DisplayLike) => Rect,
): VirtualDesktopGeometry {
  const snapshots: DisplayGeometrySnapshot[] = displays.map((display, index) => {
    const dipBounds: Rect = {
      x: Math.round(display.bounds.x),
      y: Math.round(display.bounds.y),
      width: Math.max(0, Math.round(display.bounds.width)),
      height: Math.max(0, Math.round(display.bounds.height)),
    }

    const rawPhysical = dipToPhysical
      ? dipToPhysical(display)
      : {
          x: Math.round(dipBounds.x * display.scaleFactor),
          y: Math.round(dipBounds.y * display.scaleFactor),
          width: Math.round(dipBounds.width * display.scaleFactor),
          height: Math.round(dipBounds.height * display.scaleFactor),
        }

    const physicalBounds: Rect = {
      x: Math.round(rawPhysical.x),
      y: Math.round(rawPhysical.y),
      width: Math.max(0, Math.round(rawPhysical.width)),
      height: Math.max(0, Math.round(rawPhysical.height)),
    }

    return {
      id: String(display.id),
      label: display.label || `Display ${index + 1}`,
      scaleFactor: display.scaleFactor,
      dipBounds,
      physicalBounds,
    }
  })

  return {
    displays: snapshots,
    dipBounds: unionRects(snapshots.map((d) => d.dipBounds)),
    physicalBounds: unionRects(snapshots.map((d) => d.physicalBounds)),
  }
}

export function rectsEqual(a: Rect, b: Rect): boolean {
  return a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height
}
