import type { ColorFilterId, WallpaperConfig } from '../types/wallpaper'

/**
 * Offline solar elevation (NOAA solar-geometry equations). No network calls —
 * only needs latitude/longitude and the current instant. Same math as a
 * standard sunrise/sunset calculator; accurate to roughly a minute, which is
 * plenty for a wallpaper tint transition.
 */
export function solarElevationDegrees(utc: Date, latitude: number, longitudeDeg: number): number {
  const jd = utc.getTime() / 86400000 + 2440587.5 // Unix epoch -> Julian day
  const t = (jd - 2451545.0) / 36525.0

  const toRad = (deg: number) => (deg * Math.PI) / 180
  const toDeg = (rad: number) => (rad * 180) / Math.PI
  const norm = (deg: number) => ((deg % 360) + 360) % 360

  const L0 = norm(280.46646 + t * (36000.76983 + t * 0.0003032))
  const M = norm(357.52911 + t * (35999.05029 - 0.0001537 * t))
  const e = 0.016708634 - t * (0.000042037 + 0.0000001267 * t)

  const C =
    Math.sin(toRad(M)) * (1.914602 - t * (0.004817 + 0.000014 * t)) +
    Math.sin(toRad(2 * M)) * (0.019993 - 0.000101 * t) +
    Math.sin(toRad(3 * M)) * 0.000289

  const trueLong = L0 + C
  const omega = 125.04 - 1934.136 * t
  const apparentLong = trueLong - 0.00569 - 0.00478 * Math.sin(toRad(omega))

  const eps0 = 23.0 + (26.0 + (21.448 - t * (46.815 + t * (0.00059 - t * 0.001813))) / 60.0) / 60.0
  const eps = eps0 + 0.00256 * Math.cos(toRad(omega))

  const declination = toDeg(Math.asin(Math.sin(toRad(eps)) * Math.sin(toRad(apparentLong))))

  const y = Math.tan(toRad(eps) / 2) ** 2
  const eqTime =
    4 *
    toDeg(
      y * Math.sin(2 * toRad(L0)) -
        2 * e * Math.sin(toRad(M)) +
        4 * e * y * Math.sin(toRad(M)) * Math.cos(2 * toRad(L0)) -
        0.5 * y * y * Math.sin(4 * toRad(L0)) -
        1.25 * e * e * Math.sin(2 * toRad(M)),
    )

  const minutesUtc = utc.getUTCHours() * 60 + utc.getUTCMinutes() + utc.getUTCSeconds() / 60
  let trueSolarTimeMin = (minutesUtc + eqTime + 4 * longitudeDeg) % 1440
  if (trueSolarTimeMin < 0) trueSolarTimeMin += 1440

  const hourAngle = trueSolarTimeMin / 4.0 - 180.0

  const latRad = toRad(latitude)
  const decRad = toRad(declination)
  const haRad = toRad(hourAngle)

  return toDeg(
    Math.asin(Math.sin(latRad) * Math.sin(decRad) + Math.cos(latRad) * Math.cos(decRad) * Math.cos(haRad)),
  )
}

export type DayPhase = 'night' | 'dawn' | 'day' | 'dusk'

export interface TimeOfDayState {
  phase: DayPhase
  /** 0..1, how far into the night->day crossfade we are. */
  smooth: number
  /** Suggested colorFilter for this phase; 'scene' (no override) during full day. */
  colorFilter: ColorFilterId
  brightness: number // same -0.3..0.3 range as WallpaperConfig.brightness
  contrast: number // same 0.6..1.8 range as WallpaperConfig.contrast
}

const HALF_BAND = 6 // degrees either side of the horizon counted as twilight

export function computeTimeOfDay(elevationDegrees: number): TimeOfDayState {
  const t = Math.min(1, Math.max(0, (elevationDegrees + HALF_BAND) / (2 * HALF_BAND)))
  const smooth = t * t * (3 - 2 * t) // smoothstep, gentler than linear

  const warmth = Math.max(0, 1 - Math.abs(t - 0.5) * 2) // peaks at elevation 0

  const phase: DayPhase =
    elevationDegrees <= -HALF_BAND ? 'night' : elevationDegrees >= HALF_BAND ? 'day' : elevationDegrees < 0 ? 'dusk' : 'dawn'

  const colorFilter: ColorFilterId = phase === 'night' ? 'monochrome' : phase === 'day' ? 'scene' : 'amber'

  // brightness: dims toward night but never goes fully black (-0.3 is the
  // config's own floor); contrast: slightly punchier at twilight, flatter at night.
  const brightness = -0.3 + 0.3 * smooth
  const contrast = 1.0 - 0.25 * (1 - smooth) + 0.15 * warmth

  return { phase, smooth, colorFilter, brightness, contrast: Math.min(1.8, Math.max(0.6, contrast)) }
}

/** Applies the computed time-of-day state onto a wallpaper config, only
 *  overriding the fields the dynamic element owns (colorFilter/brightness/
 *  contrast) and leaving everything else (scene choice, charset, speed, …)
 *  exactly as the user set it. */
export function applyTimeOfDay(
  config: WallpaperConfig,
  latitude: number,
  longitude: number,
  now: Date = new Date(),
): WallpaperConfig {
  const elevation = solarElevationDegrees(now, latitude, longitude)
  const tod = computeTimeOfDay(elevation)
  return { ...config, colorFilter: tod.colorFilter, brightness: tod.brightness, contrast: tod.contrast }
}
