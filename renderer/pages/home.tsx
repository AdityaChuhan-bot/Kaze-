import React, { useEffect, useRef, useState } from 'react'
import Head from 'next/head'
import { AnimatePresence, motion } from 'motion/react'
import { ChevronLeft, ChevronRight, FolderOpen, LayoutGrid, ListTodo, Settings as Cog } from 'lucide-react'
import { NotchChassis, CHROME_X, CHROME_Y, PAD } from '../components/notch/NotchChassis'
import { AmbientVideo } from '../components/notch/AmbientVideo'
import { CollapsedStatus, type Moment } from '../components/notch/CollapsedStatus'
import { ViewRail, RailButton, type ViewDefinition } from '../components/notch/ViewSwitcher'
import { SettingsPanel, DEFAULT_SETTINGS, DOCK_SCALE, SETTINGS_PANE, type SectionId, type Settings } from '../components/widgets/SettingsPanel'
import { DeskView, DESK_WIDTH, DESK_HEIGHT } from '../components/widgets/DeskView'
import { AppsRow } from '../components/widgets/AppsRow'
import { useFocusLog } from '../hooks/useFocusLog'
import { FileStrip, SHELF_HEIGHT, shelfWidth } from '../components/widgets/FileStrip'
import { CaptureView, CAPTURE_HEIGHT, CAPTURE_WIDTH } from '../components/widgets/CaptureView'
import { DoneView, DONE_HEIGHT, DONE_WIDTH } from '../components/widgets/DoneView'
import { ReminderView, REMINDER_HEIGHT, REMINDER_WIDTH } from '../components/widgets/ReminderView'
import { useReminders, type Reminder } from '../hooks/useReminders'
import type { FileItem } from '../hooks/useFiles'
import { botAvatarPalette } from 'bot-avatars'
import { CompanionTile, COMPANION_MODES, COMPANION_WIDTH, COMPANION_OPEN_WIDTH, COMPANION_REMINDER_WIDTH, COMPANION_TIME_WIDTH, type CompanionMode } from '../components/widgets/CompanionTile'
import { MediaTile, TimeTile, TaskTile, MEDIA_WIDTH, TIME_WIDTH, TASK_WIDTH } from '../components/widgets/GlanceTiles'
import { WallpaperTile, WALLPAPER_MIN_WIDTH, WALLPAPER_WIDTH } from '../components/widgets/WallpaperTile'
import { FocusTile, FOCUS_WIDTH } from '../components/widgets/FocusTile'
import { StatusTile, STATUS_WIDTH, statusShown, type StatusPage } from '../components/widgets/StatusTile'
import { AiOrbs, providerWidth, visibleLimits } from '../components/widgets/AiOrbs'
import { AloneContext, TILE, TILE_GAP } from '../components/ui/tile'
import { MAX_CARDS } from '../lib/glance'
import { onStoreChange } from '../lib/store'
import { usePhoto } from '../hooks/usePhoto'
import { useNowPlaying } from '../hooks/useNowPlaying'
import { useDominantColor } from '../hooks/useDominantColor'
import { useTimer } from '../hooks/useTimer'
import { useTasks } from '../hooks/useTasks'
import { refreshAiLimits, useAiLimits } from '../hooks/useAiLimits'
import { usePrivacy } from '../hooks/usePrivacy'
import { useHeadphones } from '../hooks/useHeadphones'
import { useBattery } from '../hooks/useBattery'
import { useScreenTime } from '../hooks/useScreenTime'

/** The places to go, as circles on the dock. Settings is a control, not a
 *  place, so it sits after them with the lock. */
const VIEWS: ViewDefinition[] = [
  { id: 'glance', label: 'Home', icon: <LayoutGrid size={12} strokeWidth={2.2} /> },
  { id: 'desk', label: 'Focus & tasks', icon: <ListTodo size={12} strokeWidth={2.2} /> },
  { id: 'files', label: 'Files', icon: <FolderOpen size={12} strokeWidth={2.2} /> },
]

/** Each view sets the shell it needs; the notch springs between them. */
const SIZES: Record<string, { width: number; height: number }> = {
  desk: { width: DESK_WIDTH, height: DESK_HEIGHT },
  settings: { width: CHROME_X + 620, height: CHROME_Y + SETTINGS_PANE },
}

/** How far a left- or right-aligned notch sits from the screen's edge; its curved ears need the room. */
const EDGE_MARGIN = 20
/** Space reserved on each side for curved ears and outer breathing room. */
const EAR_INSET = 8
/** Approximate width of a side-mounted rail/apps tray when docked left or right. */
const SIDE_CHROME_WIDTH = 56
/** Compact gap used when squeezing cards onto narrower displays. */
const COMPACT_TILE_GAP = 8
/** The notch's side padding around the card row. */
const PADDING = PAD
/** The bar, a clear step, the cards, and room below them. */
const GLANCE_HEIGHT = CHROME_Y + TILE

/** The battery levels that each get a warning on the way down, lowest first. */
const LOW_STEPS = [0.1, 0.2]

/** Calls `announce` with a name newly in `names` since the last change. */
function useArrivals(names: string[], announce: (name: string) => void) {
  const key = names.join(';')
  const last = useRef<string[]>([])
  useEffect(() => {
    const arrived = names.find((name) => !last.current.includes(name))
    if (arrived) announce(arrived)
    last.current = names
  }, [key])
}

export default function HomePage() {
  const nowPlaying = useNowPlaying()
  const albumTint = useDominantColor(nowPlaying?.thumbnailUrl)
  const timer = useTimer()
  const tasks = useTasks()
  const reminders = useReminders()
  const focusLog = useFocusLog(timer)
  const [view, setView] = useState('glance')
  const [settingsSection, setSettingsSection] = useState<SectionId>('notch')
  // A file dragged over the notch from outside: open Files, where the shelf is
  // waiting to take it.
  const [dragging, setDragging] = useState(false)
  // The shelf's size follows what is on it: a slim well, widening per file.
  const [shelfCount, setShelfCount] = useState(0)
  useEffect(() => {
    let depth = 0
    const hasFiles = (event: DragEvent) => Array.from(event.dataTransfer?.types ?? []).includes('Files')
    const enter = (event: DragEvent) => {
      if (!hasFiles(event)) return
      depth += 1
      setDragging(true)
      setView('files')
    }
    const leave = (event: DragEvent) => {
      if (!hasFiles(event)) return
      depth = Math.max(0, depth - 1)
      if (depth === 0) setDragging(false)
    }
    const end = () => {
      depth = 0
      setDragging(false)
    }
    // A drop anywhere on the notch lands on the shelf, not only on its well
    // (which handles its own drops and marks them handled). If the shelf is
    // not on screen yet (the notch was still opening), the paths are saved
    // straight to its list and it shows them when it appears.
    const drop = (event: DragEvent) => {
      end()
      if (event.defaultPrevented || !hasFiles(event)) return
      event.preventDefault()
      const paths = Array.from(event.dataTransfer?.files ?? [])
        .map((file) => window.bridge?.pathOf(file) ?? '')
        .filter(Boolean)
      if (!paths.length) return
      setView('files')
      const taken = !window.dispatchEvent(new CustomEvent('shelf:add', { detail: paths, cancelable: true }))
      if (!taken)
        void window.bridge
          ?.invoke<string[]>('store:get', 'shelf')
          .then((list) => window.bridge?.invoke('store:set', 'shelf', [...(list ?? []).filter((p) => !paths.includes(p)), ...paths]))
    }
    // Anything dropped outside a drop target must not navigate the window.
    const over = (event: DragEvent) => hasFiles(event) && event.preventDefault()
    window.addEventListener('dragenter', enter)
    window.addEventListener('dragleave', leave)
    window.addEventListener('dragover', over)
    window.addEventListener('drop', drop)
    window.addEventListener('dragend', end)
    return () => {
      window.removeEventListener('dragenter', enter)
      window.removeEventListener('dragleave', leave)
      window.removeEventListener('dragover', over)
      window.removeEventListener('drop', drop)
      window.removeEventListener('dragend', end)
    }
  }, [])
  const [hubOpen, setHubOpen] = useState(false)
  /** Which face the Right now card shows; on Usage it stays even with nothing happening. */
  const [statusPage, setStatusPage] = useState<StatusPage>('now')

  // Moments: something happens while the notch is closed (a screenshot, a
  // focus session ending), so it opens on it by itself for a few seconds,
  // then folds away (hovering keeps it) and the view before it comes back.
  const [capture, setCapture] = useState<FileItem | null>(null)
  const [holdOpen, setHoldOpen] = useState(false)
  const [closeKey, setCloseKey] = useState(0)
  const notchOpen = useRef(false)
  const catchScreenshots = useRef(true)
  /** The view to return to once a moment folds away; null when not peeking. */
  const beforePeek = useRef<string | null>(null)
  const release = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const peek = (target: string, ms: number) => {
    setView((current) => {
      if (beforePeek.current === null) beforePeek.current = current
      return target
    })
    setHoldOpen(true)
    clearTimeout(release.current)
    release.current = setTimeout(() => setHoldOpen(false), ms)
  }
  useEffect(() => () => clearTimeout(release.current), [])

  useEffect(
    () =>
      window.bridge?.on<string>('screenshot:new', async (file) => {
        // Switched off, or open and in use: do not pull the notch out from under the user.
        if (!catchScreenshots.current || notchOpen.current) return
        const [item] = (await window.bridge?.invoke<FileItem[]>('files:describe', [file])) ?? []
        if (!item) return
        setCapture(item)
        peek('capture', 4500)
      }),
    [],
  )
  const openChanged = (open: boolean) => {
    notchOpen.current = open
    // Folded away: the moment is over; the notch is itself again next time.
    if (!open) {
      if (beforePeek.current !== null) setView(beforePeek.current)
      beforePeek.current = null
      setCapture(null)
    }
  }

  const { photo } = usePhoto()
  const privacy = usePrivacy()
  const headphones = useHeadphones()

  // "Just connected" moments on the closed bar: headphones, a Wi-Fi network,
  // a Bluetooth device. Each shows for a beat. What is already connected when
  // the app starts is not news, so changes count only after a short warm-up.
  const [moment, setMoment] = useState<Moment | null>(null)
  const momentTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const lastHeadphones = useRef(0)
  const warm = useRef(false)
  useEffect(() => {
    const t = setTimeout(() => (warm.current = true), 12000)
    return () => {
      clearTimeout(t)
      clearTimeout(momentTimer.current)
    }
  }, [])
  const show = (next: Moment) => {
    setMoment(next)
    clearTimeout(momentTimer.current)
    momentTimer.current = setTimeout(() => setMoment(null), 1600)
  }
  useEffect(() => {
    if (!headphones) return
    lastHeadphones.current = Date.now()
    show({ kind: 'headphones', name: headphones })
  }, [headphones])
  const wifiName = privacy.wifi?.name ?? null
  const lastWifi = useRef<string | null>(null)
  useEffect(() => {
    if (warm.current && wifiName && wifiName !== lastWifi.current) show({ kind: 'wifi', name: wifiName })
    lastWifi.current = wifiName
  }, [wifiName])
  useArrivals(
    privacy.bluetooth.map((device) => device.name),
    (name) => {
      const charge = privacy.bluetooth.find((device) => device.name === name)?.battery
      // Headphones already had their moment a moment ago: one is enough,
      // unless this one brings the charge, which that one could not know.
      const said = Date.now() - lastHeadphones.current < 30000
      if (!warm.current || (said && charge == null)) return
      show({ kind: 'bluetooth', name, detail: charge == null ? undefined : `Connected · ${charge}%` })
    },
  )

  // An app taking the microphone or camera: its name, in the dot's colour.
  // Whatever was already in use when the app started is not news either.
  useArrivals(privacy.micApps, (name) => warm.current && show({ kind: 'mic', name, detail: 'Microphone' }))
  useArrivals(privacy.cameraApps, (name) => warm.current && show({ kind: 'camera', name, detail: 'Camera' }))

  // The battery: unplugging and plugging in each get a moment with the charge,
  // and running low gets one at each step down. A desktop never changes state,
  // so it never says anything; the state at start is not news.
  const battery = useBattery()
  const lastCharging = useRef<boolean | null>(null)
  useEffect(() => {
    if (!battery.supported) return
    const charge = `${Math.round(battery.level * 100)}%`
    if (lastCharging.current !== null && battery.charging !== lastCharging.current)
      show(battery.charging ? { kind: 'charging', name: 'Charging', detail: charge } : { kind: 'battery', name: 'On battery', detail: charge })
    lastCharging.current = battery.charging
  }, [battery.supported, battery.charging])
  /** The lowest step already warned about; charging starts over. */
  const warnedAt = useRef(1)
  useEffect(() => {
    if (!battery.supported) return
    if (battery.charging) {
      warnedAt.current = 1
      return
    }
    const step = LOW_STEPS.find((level) => battery.level <= level && warnedAt.current > level)
    if (step === undefined) return
    warnedAt.current = step
    show({ kind: 'battery', name: 'Battery low', detail: `${Math.round(battery.level * 100)}%` })
  }, [battery.supported, battery.charging, battery.level])

  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS)
  const settingsLoaded = useRef(false)
  // With nothing chosen, the AI readings stand in rather than an empty notch —
  // so they are fetched then too. Otherwise nothing is asked of Anthropic or
  // OpenAI while the readings are switched off.
  // Settings also needs them, to count the cards a switch would add.
  const nothingChosen = !settings.showAvatar && !settings.showMusic && !settings.showTasks && !settings.showFocus
  const collapsedWantsAi = settings.collapsedRight === 'ai'
  const aiLimits = useAiLimits(settings.showAiUsage || nothingChosen || view === 'settings' || collapsedWantsAi)
  // Switching AI usage back on after declining is what asks again (ipc/limits.ts).
  useEffect(() => {
    if (settings.showAiUsage || collapsedWantsAi) void refreshAiLimits()
  }, [settings.showAiUsage, collapsedWantsAi])

  useEffect(() => {
    window.bridge
      ?.invoke<Partial<Settings>>('store:get', 'settings')
      .then(async (stored) => {
        const loadedSettings: Settings = {
          ...DEFAULT_SETTINGS,
          ...stored,
          // Translucent became Glass, now a real blur; Mica is gone, so it is Default.
          notchStyle:
            (stored?.notchStyle as string) === 'translucent'
              ? 'glass'
              : (stored?.notchStyle as string) === 'mica'
                ? 'black'
                : (stored?.notchStyle ?? DEFAULT_SETTINGS.notchStyle),
          // Focus lives in the companion now; the glance card is retired.
          showFocus: false,
          // Older settings kept a list of topics under another name; the first
          // one becomes the mode.
          // The AI mode became Screen time, and Tasks became Reminder.
          // Anything that is not a mode (nothing stored yet, or a bad value) is the default.
          companionMode: ((mode) => (COMPANION_MODES.some((m) => m.id === mode) ? (mode as CompanionMode) : DEFAULT_SETTINGS.companionMode))(
            (stored?.companionMode as string) === 'ai'
              ? 'screen'
              : (stored?.companionMode as string) === 'tasks'
                ? 'reminder'
                : (stored?.companionMode ?? (Array.isArray((stored as any)?.companionSays) ? (stored as any).companionSays[0] : undefined)),
          ),
        }

        try {
          const actualStartOnBoot = await window.bridge?.invoke<boolean>(
            'settings:start-on-boot',
            stored?.startOnBoot ?? DEFAULT_SETTINGS.startOnBoot,
          )
          if (typeof actualStartOnBoot === 'boolean') {
            loadedSettings.startOnBoot = actualStartOnBoot
          }
        } catch {}

        setSettings(loadedSettings)
      })
      .catch(() => setSettings(DEFAULT_SETTINGS))
      .finally(() => {
        settingsLoaded.current = true
      })
  }, [])

  useEffect(() => onStoreChange<Settings>('settings', setSettings), [])

  // Screen time comes from DeskTime; without it installed the option stays off.
  const screenTime = useScreenTime(settings.collapsedRight === 'screen' || (settings.showAvatar && settings.companionMode === 'screen'))
  const collapsedRight = settings.collapsedRight === 'screen' && !screenTime.installed ? 'time' : (settings.collapsedRight ?? 'time')
  const companionMode = settings.companionMode === 'screen' && !screenTime.installed ? 'focus' : settings.companionMode

  // A browser in front: the main process says when to tuck out of its tabs' way.
  const [tucked, setTucked] = useState(false)
  useEffect(() => {
    void window.bridge?.invoke<boolean>('notch:tucked').then((t) => setTucked(Boolean(t)))
    return window.bridge?.on<boolean>('notch:tucked', setTucked)
  }, [])

  useEffect(() => {
    if (!settingsLoaded.current) return
    void window.bridge?.invoke('store:set', 'settings', settings)
    void window.bridge?.invoke('settings:start-on-boot', settings.startOnBoot)
  }, [settings])

  catchScreenshots.current = settings.catchScreenshots ?? true

  // Tabs taken off the dock. On a hidden one, move to the first still shown;
  // with none shown, the notch simply opens on the glance.
  const shownViews = VIEWS.filter((v) => !(settings.hiddenViews ?? []).includes(v.id))
  useEffect(() => {
    if (VIEWS.some((v) => v.id === view) && !shownViews.some((v) => v.id === view)) setView(shownViews[0]?.id ?? 'glance')
  }, [settings.hiddenViews, view])

  // The apps bar's place: on the right when the tabs dock is under the notch
  // (so the two do not stack), otherwise under the notch; or wherever chosen.
  // They never share a side: a chosen side the dock already has (older settings) falls back to auto.
  // Against a screen edge (notch left or right) that side has no room, so the
  // dock and apps bar never take it.
  const align = settings.notchAlign ?? 'center'
  const free = (['bottom', 'right', 'left'] as const).filter((side) => side !== align)
  const chosenDock = settings.dockSide ?? 'bottom'
  const dockSideNow = free.includes(chosenDock) ? chosenDock : 'bottom'
  const chosenApps = settings.appsSide ?? 'auto'
  const wantedApps = chosenApps === 'auto' ? (dockSideNow === 'bottom' ? 'right' : 'bottom') : chosenApps
  const appsSide = wantedApps !== dockSideNow && free.includes(wantedApps) ? wantedApps : free.find((side) => side !== dockSideNow)!

  const isPlayingAudio = Boolean(nowPlaying?.isPlaying)
  // The style only changes the background: the glow follows the album (when
  // that setting is on) and the readings stay white, whatever the material.
  const orbTint = '255, 255, 255'

  const shownLimits = settings.showAiUsage || nothingChosen ? visibleLimits(aiLimits, settings.hiddenLimits) : []
  // What the companion may speak about: the chosen windows, whether or not their cards are on.
  const companionLimits = visibleLimits(aiLimits, settings.hiddenLimits)
  /** The companion's colour, which the desk borrows so both views agree. */
  const accent = settings.avatar === 'photo' ? '#ffffff' : botAvatarPalette[settings.avatar]
  const showCompanion = settings.showAvatar && (settings.avatar !== 'photo' || Boolean(photo))

  // A focus session just ended: the notch opens on the Done card alone for a
  // few seconds, wherever the timer was started. Already open on a view that
  // shows the timer (the glance's focus companion, the desk), it says Done there.
  // A reminder comes due: the notch opens on it, whatever it was showing,
  // and holds for a minute (hovering keeps it longer). Each reminder rings
  // once per time it is set for, so a snoozed one rings again.
  const [ringing, setRinging] = useState<Reminder | null>(null)
  const rung = useRef(new Set<string>())
  useEffect(() => {
    const due = reminders.due
    if (!due || rung.current.has(`${due.id}@${due.at}`)) return
    rung.current.add(`${due.id}@${due.at}`)
    setRinging(due)
    peek('reminder', 60_000)
  }, [reminders.due?.id, reminders.due?.at])
  const endRing = () => {
    setHoldOpen(false)
    setCloseKey((k) => k + 1)
  }

  const wasFinished = useRef(timer.finished)
  useEffect(() => {
    const showsTimer = view === 'desk' || (view === 'glance' && showCompanion && companionMode === 'focus')
    if (timer.finished && !wasFinished.current && !(notchOpen.current && showsTimer)) peek('done', 6000)
    wasFinished.current = timer.finished
  }, [timer.finished])
  const media = settings.showMusic && nowPlaying?.title ? nowPlaying : null
  const showWallpaper = settings.showWallpaper !== false
  const showStatus = settings.showStatus && (statusShown(privacy, battery) || statusPage === 'usage')
  // Focus takes the task into its own card, so the task card only stands
  // alone without it. The time card is the last resort: only when there is
  // nothing else at all, not even an AI reading.
  // The card is on by default, so on a first launch it must not push the AI
  // readings off a full glance: it yields when the cards would pass MAX_CARDS.
  const otherCards =
    (showCompanion ? 1 : 0) +
    (media ? 1 : 0) +
    (settings.showFocus ? 1 : 0) +
    (showStatus ? 1 : 0) +
    (showWallpaper ? 1 : 0)
  const showTaskCard = settings.showTasks && !settings.showFocus && otherCards + shownLimits.length < MAX_CARDS
  const showTime =
    !showCompanion && !media && !showTaskCard && !settings.showFocus && !showStatus && !showWallpaper && shownLimits.length === 0

  // Track the actual display workArea width (the strip BrowserWindow spans it).
  // Initialize consistently for SSR hydration, then sync in useEffect on mount.
  const [viewportWidth, setViewportWidth] = useState<number>(1440)
  useEffect(() => {
    const syncViewport = () => setViewportWidth(window.innerWidth)
    syncViewport()
    window.addEventListener('resize', syncViewport)
    const offDisplay = window.bridge?.on('display:changed', syncViewport)
    return () => {
      window.removeEventListener('resize', syncViewport)
      offDisplay?.()
    }
  }, [])

  const companionBaseWidth =
    hubOpen && companionMode === 'focus' && !timer.isRunning && !(timer.remainingMs > 0 && !timer.finished)
      ? COMPANION_OPEN_WIDTH
      : hubOpen && companionMode === 'reminder'
        ? COMPANION_REMINDER_WIDTH
        : hubOpen && companionMode === 'time'
          ? COMPANION_TIME_WIDTH
          : COMPANION_WIDTH

  type GlanceSlot = { key: string; base: number; min: number }
  const fixedSlots: GlanceSlot[] = []
  if (showCompanion) {
    fixedSlots.push({
      key: 'companion',
      base: companionBaseWidth,
      min: companionBaseWidth > COMPANION_WIDTH ? Math.max(COMPANION_WIDTH, companionBaseWidth - 36) : 212,
    })
  }
  if (media) fixedSlots.push({ key: 'media', base: MEDIA_WIDTH, min: 256 })
  if (showTime) fixedSlots.push({ key: 'time', base: TIME_WIDTH, min: 148 })
  if (showTaskCard) fixedSlots.push({ key: 'task', base: TASK_WIDTH, min: 176 })
  if (settings.showFocus) fixedSlots.push({ key: 'focus', base: FOCUS_WIDTH, min: 212 })
  if (showStatus) fixedSlots.push({ key: 'status', base: STATUS_WIDTH, min: 168 })
  if (showWallpaper) fixedSlots.push({ key: 'wallpaper', base: WALLPAPER_WIDTH, min: WALLPAPER_MIN_WIDTH })

  const aiShown = shownLimits.slice(0, Math.max(0, MAX_CARDS - fixedSlots.length))
  const allSlots: GlanceSlot[] = [
    ...fixedSlots,
    ...aiShown.map((limit, index) => {
      const w = providerWidth(limit)
      return { key: `ai-${index}`, base: w, min: w }
    }),
  ]

  // Reserve screen-edge safety margin, curved ears, and any side-mounted rail/tray.
  const appsVisibleOnView =
    (settings.deskApps ?? 'most') !== 'off' && (settings.appsOn ?? ['files']).includes(view)
  const leftChrome =
    (dockSideNow === 'left' ? SIDE_CHROME_WIDTH : 0) + (appsVisibleOnView && appsSide === 'left' ? SIDE_CHROME_WIDTH : 0)
  const rightChrome =
    (dockSideNow === 'right' ? SIDE_CHROME_WIDTH : 0) + (appsVisibleOnView && appsSide === 'right' ? SIDE_CHROME_WIDTH : 0)
  // When centered, the shell grows symmetrically from the display midpoint, so the
  // tighter side bounds both halves.
  const horizontalMargin =
    align === 'center'
      ? Math.max(leftChrome, rightChrome) * 2 + (EDGE_MARGIN + EAR_INSET) * 2
      : leftChrome + rightChrome + (EDGE_MARGIN + EAR_INSET) * 2
  const maxShellWidth = Math.max(320, viewportWidth - horizontalMargin)

  const naturalGap = TILE_GAP
  const naturalContentWidth =
    allSlots.reduce((sum, slot) => sum + slot.base, 0) + Math.max(0, allSlots.length - 1) * naturalGap
  const naturalGlanceWidth = Math.max(320, PADDING * 2 + naturalContentWidth)

  const compactGap = COMPACT_TILE_GAP
  const minContentWidth =
    allSlots.reduce((sum, slot) => sum + slot.min, 0) + Math.max(0, allSlots.length - 1) * compactGap
  const minGlanceWidth = Math.max(320, PADDING * 2 + minContentWidth)

  let glanceGap = naturalGap
  let glanceOverflows = false
  let glanceWidth = naturalGlanceWidth
  const slotWidths: Record<string, number> = {}

  if (naturalGlanceWidth <= maxShellWidth) {
    for (const slot of allSlots) slotWidths[slot.key] = slot.base
  } else if (minGlanceWidth <= maxShellWidth) {
    // Smoothly fit all cards inside the available display width without hiding any card.
    const availableForContent = maxShellWidth - PADDING * 2
    glanceGap = compactGap
    const totalBase = allSlots.reduce((sum, slot) => sum + slot.base, 0)
    const totalMin = allSlots.reduce((sum, slot) => sum + slot.min, 0)
    const totalGap = Math.max(0, allSlots.length - 1) * glanceGap
    const targetSum = Math.max(totalMin, availableForContent - totalGap)
    const flexSpan = Math.max(1, totalBase - totalMin)
    const ratio = Math.min(1, Math.max(0, (targetSum - totalMin) / flexSpan))
    let used = 0
    for (const slot of allSlots) {
      const w = Math.floor(slot.min + (slot.base - slot.min) * ratio)
      slotWidths[slot.key] = w
      used += w
    }
    glanceWidth = Math.min(maxShellWidth, PADDING * 2 + used + totalGap)
  } else {
    // Display is narrower than the minimum readable sum: keep compact readable cards
    // and enable clean horizontal scroll inside the clamped shell.
    glanceGap = compactGap
    glanceOverflows = true
    for (const slot of allSlots) slotWidths[slot.key] = slot.min
    glanceWidth = maxShellWidth
  }

  const glanceScrollRef = useRef<HTMLDivElement>(null)
  const [scrollEdge, setScrollEdge] = useState({ left: false, right: false })
  const updateScrollEdge = () => {
    const el = glanceScrollRef.current
    if (!el || !glanceOverflows) {
      setScrollEdge((prev) => (prev.left || prev.right ? { left: false, right: false } : prev))
      return
    }
    const left = el.scrollLeft > 4
    const right = el.scrollLeft + el.clientWidth < el.scrollWidth - 4
    setScrollEdge((prev) => (prev.left === left && prev.right === right ? prev : { left, right }))
  }
  useEffect(() => {
    if (view !== 'glance') return
    updateScrollEdge()
  }, [view, glanceOverflows, glanceWidth, allSlots.length])

  const scrollGlanceBy = (delta: number) => {
    glanceScrollRef.current?.scrollBy({ left: delta, behavior: 'smooth' })
  }

  const rawSize =
    view === 'glance'
      ? { width: Math.max(320, glanceWidth), height: GLANCE_HEIGHT }
      : view === 'files'
        ? { width: shelfWidth(shelfCount), height: CHROME_Y + SHELF_HEIGHT }
        : view === 'desk'
          ? { width: DESK_WIDTH, height: DESK_HEIGHT }
        : view === 'capture'
          ? { width: CAPTURE_WIDTH, height: CHROME_Y + CAPTURE_HEIGHT }
          : view === 'done'
            ? { width: DONE_WIDTH, height: CHROME_Y + DONE_HEIGHT }
          : view === 'reminder'
            ? { width: REMINDER_WIDTH, height: CHROME_Y + REMINDER_HEIGHT }
          : SIZES[view]

  const size = {
    width: Math.min(rawSize.width, maxShellWidth),
    height: rawSize.height,
  }

  return (
    <React.Fragment>
      <Head>
        <title>DeskNotch</title>
      </Head>
      <div
        className={`w-full h-full flex items-start pointer-events-none ${align === 'left' ? 'justify-start' : align === 'right' ? 'justify-end' : 'justify-center'}`}
        style={{ padding: align === 'center' ? 0 : `0 ${EDGE_MARGIN}px` }}
      >
        <div className="pointer-events-auto">
          <NotchChassis
            notchStyle={settings.notchStyle}
            ambient={(isOpen) => (
              // Only behind the glance, and only when the music it belongs to is shown.
              <AmbientVideo
                active={settings.ambientVideo && settings.showMusic && isOpen && isPlayingAudio && view === 'glance'}
               accent={accent} />
            )}
            expandedWidth={size.width}
            expandedHeight={size.height}
            dockSide={dockSideNow}
            keepOpen={holdOpen}
            belowSide={appsSide}
            below={
              (settings.deskApps ?? 'most') !== 'off' && (settings.appsOn ?? ['files']).includes(view) ? (
                <AppsRow
                  side={appsSide}
                  mode={settings.deskApps ?? 'most'}
                  favorites={settings.favoriteApps ?? []}
                  onFavorites={(ids) => setSettings((s) => ({ ...s, favoriteApps: ids }))}
                />
              ) : undefined
            }
            onOpenChange={openChanged}
            closeKey={closeKey}
            tucked={tucked}
            dockScale={DOCK_SCALE[settings.dockSize ?? 'default'] ?? 1}
            rail={view === 'capture' || view === 'done' || view === 'reminder' ? undefined : 
              <>
                <ViewRail views={shownViews} active={view} onChange={setView} />
                <RailButton
                  label="Settings"
                  active={view === 'settings'}
                  layoutId="rail-settings"
                  onClick={() => setView((current) => (current === 'settings' ? 'glance' : 'settings'))}
                >
                  <Cog size={12} strokeWidth={2.2} />
                </RailButton>
              </>
            }
            expandedContent={
              <AnimatePresence mode="wait">
                <motion.div
                  key={view}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.16 }}
                  className="h-full"
                >
                  {view === 'glance' ? (
                    <AloneContext.Provider value={allSlots.length === 1}>
                    <div className="relative h-full w-full">
                      <div
                        ref={glanceScrollRef}
                        onScroll={updateScrollEdge}
                        onWheel={(event) => {
                          if (!glanceOverflows || !glanceScrollRef.current) return
                          if (Math.abs(event.deltaY) > Math.abs(event.deltaX)) {
                            glanceScrollRef.current.scrollLeft += event.deltaY
                            updateScrollEdge()
                          }
                        }}
                        className={`relative flex h-full items-start ${allSlots.length === 1 ? 'justify-center' : ''} ${
                          glanceOverflows ? 'overflow-x-auto overflow-y-hidden scroll-smooth [scrollbar-width:none]' : ''
                        }`}
                        style={{ gap: glanceGap }}
                      >
                        {showCompanion && (
                          <CompanionTile
                            avatar={settings.avatar}
                            photo={photo}
                            tasks={tasks}
                            reminders={reminders}
                            timer={timer}
                            screenMs={screenTime.ms}
                            track={nowPlaying?.title ?? null}
                            playing={isPlayingAudio}
                            mode={companionMode}
                            sleeps={settings.companionSleeps ?? 'time'}
                            minutes={settings.focusMinutes ?? 25}
                            onMinutes={(m) => setSettings((s) => ({ ...s, focusMinutes: m }))}
                            open={hubOpen}
                            onToggle={() => setHubOpen((o) => !o)}
                            width={slotWidths.companion}
                          />
                        )}
                        {media && <MediaTile media={media} tint={albumTint} width={slotWidths.media} />}
                        {showTime && <TimeTile width={slotWidths.time} />}
                        {showTaskCard && <TaskTile tasks={tasks} accent={accent} width={slotWidths.task} />}
                        {settings.showFocus && (
                          <FocusTile
                            timer={timer}
                            tasks={settings.showTasks ? tasks : undefined}
                            minutes={settings.focusMinutes ?? 25}
                            width={slotWidths.focus}
                          />
                        )}
                        {showStatus && (
                          <StatusTile
                            privacy={privacy}
                            battery={battery}
                            accent={accent}
                            page={statusPage}
                            onPage={setStatusPage}
                            width={slotWidths.status}
                          />
                        )}
                        {showWallpaper && (
                          <WallpaperTile
                            width={slotWidths.wallpaper}
                            onOpenSettings={() => {
                              setSettingsSection('wallpaper')
                              setView('settings')
                            }}
                          />
                        )}
                        <AiOrbs providers={aiShown} tint={orbTint} />
                      </div>
                      {glanceOverflows && scrollEdge.left && (
                        <button
                          type="button"
                          aria-label="Scroll cards left"
                          onClick={(event) => {
                            event.stopPropagation()
                            scrollGlanceBy(-240)
                          }}
                          className="absolute left-1 top-1/2 z-20 grid h-7 w-7 -translate-y-1/2 place-items-center rounded-full border border-white/15 bg-black/75 text-white/85 shadow-lg backdrop-blur-md transition-colors hover:bg-black hover:text-white cursor-pointer"
                        >
                          <ChevronLeft size={14} strokeWidth={2.4} />
                        </button>
                      )}
                      {glanceOverflows && scrollEdge.right && (
                        <button
                          type="button"
                          aria-label="Scroll cards right"
                          onClick={(event) => {
                            event.stopPropagation()
                            scrollGlanceBy(240)
                          }}
                          className="absolute right-1 top-1/2 z-20 grid h-7 w-7 -translate-y-1/2 place-items-center rounded-full border border-white/15 bg-black/75 text-white/85 shadow-lg backdrop-blur-md transition-colors hover:bg-black hover:text-white cursor-pointer"
                        >
                          <ChevronRight size={14} strokeWidth={2.4} />
                        </button>
                      )}
                    </div>
                    </AloneContext.Provider>
                  ) : view === 'reminder' && ringing ? (
                    <ReminderView
                      reminder={ringing}
                      avatar={settings.avatar}
                      photo={photo}
                      accent={accent}
                      onSnooze={() => {
                        reminders.snooze(ringing.id, 5)
                        endRing()
                      }}
                      onDismiss={() => {
                        reminders.remove(ringing.id)
                        endRing()
                      }}
                    />
                  ) : view === 'done' ? (
                    <DoneView
                      timer={timer}
                      minutes={settings.focusMinutes ?? 25}
                      avatar={settings.avatar}
                      photo={photo}
                      accent={accent}
                      onDone={() => {
                        setHoldOpen(false)
                        setCloseKey((k) => k + 1)
                      }}
                    />
                  ) : view === 'capture' && capture ? (
                    <CaptureView
                      item={capture}
                      accent={accent}
                      onDone={() => {
                        setHoldOpen(false)
                        setCloseKey((k) => k + 1)
                      }}
                    />
                  ) : view === 'files' ? (
                    <FileStrip accent={accent} dragging={dragging} onCount={setShelfCount} />
                  ) : view === 'settings' ? (
                    <SettingsPanel
                      settings={settings}
                      onChange={setSettings}
                      aiLimits={aiLimits}
                      desktimeInstalled={screenTime.installed}
                      initialSection={settingsSection}
                    />
                  ) : (
                    <DeskView
                      avatar={settings.avatar}
                      photo={photo}
                      tasks={tasks}
                      timer={timer}
                      minutes={settings.focusMinutes ?? 25}
                      onMinutes={(m) => setSettings((s) => ({ ...s, focusMinutes: m }))}
                      accent={accent}
                      log={focusLog}
                      track={nowPlaying?.title ?? null}
                      playing={isPlayingAudio}
                      sleeps={settings.companionSleeps ?? 'time'}
                    />
                  )}
                </motion.div>
              </AnimatePresence>
            }
          >
            {(isOpen) =>
              !isOpen && (
                <CollapsedStatus
                  nowPlaying={nowPlaying}
                  tasks={tasks}
                  timer={timer}
                  avatar={showCompanion ? settings.avatar : null}
                  photo={photo}
                  right={collapsedRight}
                  screenMs={screenTime.ms}
                  limits={companionLimits}
                  privacy={privacy}
                  battery={battery}
                  moment={moment}
                />
              )
            }
          </NotchChassis>
        </div>
      </div>
    </React.Fragment>
  )
}
