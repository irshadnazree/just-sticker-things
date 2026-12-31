import {
  ArrowClockwiseIcon,
  Button,
  Loader,
  MinusIcon,
  PlusIcon,
  Slider,
} from '@irshadnazree/just-things-ui'
import { useEffect, useRef, useState } from 'react'
import type { CSSProperties, RefObject } from 'react'
import { createPortal } from 'react-dom'

import type { FlatLid } from '../../shared/lib/flat-lid.ts'
import { LID } from '../../shared/lib/model.ts'
import type { LidLook } from './lid-skin.ts'
import { followGestures } from './orbit-gestures.ts'
import { LAPTOP_VIEWS, LID_ANGLE_MAX, STICKER_SIDE } from './orbit.ts'
import type { LaptopScene } from './scene.ts'

const TURN_STEP = Math.PI / 12
const ZOOM_STEP = 1.2

type Problem = 'not-loaded' | 'no-webgl' | 'lost'

const PROBLEMS: Record<Problem, string> = {
  'not-loaded': "The 3D view couldn't load. Check your connection and try again.",
  'no-webgl':
    "This browser can't show 3D. WebGL is turned off or missing here. Your layout is fine, and the flat view still works.",
  lost: 'The browser stopped the 3D view to free up memory. Your layout is fine.',
}

async function loadScene() {
  const { createScene, loadLaptop } = await import('./scene.ts')
  return { createScene, laptop: await loadLaptop() }
}

function use3dScene(flatLid: () => FlatLid) {
  const host = useRef<HTMLDivElement>(null)
  const [scene, setScene] = useState<LaptopScene | null>(null)
  const [problem, setProblem] = useState<Problem | null>(null)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    const element = host.current
    let isGone = false
    let stop = () => {}
    const start = async () => {
      const loaded = await loadScene().catch(() => null)
      if (isGone || !element) {
        return
      }
      if (!loaded) {
        setProblem('not-loaded')
        return
      }
      try {
        const created = loaded.createScene(element, loaded.laptop, {
          flatLid,
          onLost: () => setProblem('lost'),
        })
        const ignoreGestures = followGestures(element, created)
        stop = () => {
          ignoreGestures()
          created.dispose()
        }
        setScene(created)
      } catch {
        setProblem('no-webgl')
      }
    }
    void start()
    return () => {
      isGone = true
      stop()
      setScene(null)
    }
  }, [attempt, flatLid])

  const retry = () => {
    setProblem(null)
    setAttempt((count) => count + 1)
  }
  return { host, scene, problem, retry }
}

/** How the 3D view takes over from the flat lid below it, and gives it back. */
export interface FlatHandover {
  /** Must stay the same function, because a new one starts the 3D view again. */
  readonly flatLid: () => FlatLid
  readonly isFlatHidden: boolean
  readonly onFlatHiddenChange: (isHidden: boolean) => void
  /** The person went back to the flat lid. */
  readonly isLeaving: boolean
  /** Called once the flat lid shows again and the 3D view can go. */
  readonly onLeft: () => void
}

interface LidOnStage {
  /** Pixels per centimetre. */
  readonly scale: number
  /** Pixels from the stage's left edge to the lid's. */
  readonly x: number
  /** Pixels from the stage's top edge to the lid's. */
  readonly y: number
  /** Pixels from the stage's top edge to where a zoomed-in lid is cut off. */
  readonly visibleHeight: number
}

function LoadingLid({ scale, x, y, visibleHeight }: LidOnStage) {
  const place: CSSProperties & Record<`--lid-${string}`, string> = {
    '--lid-visible-height': `${visibleHeight}px`,
    '--lid-x': `${x}px`,
    '--lid-y': `${y}px`,
    '--lid-width': `${LID.widthCm * scale}px`,
    '--lid-height': `${LID.heightCm * scale}px`,
    '--lid-radius': `${LID.cornerRadiusCm * scale}px`,
  }
  return (
    <div className="stage-3d-loader" style={place}>
      <div className="loading-lid">
        <Loader label="Opening the 3D view" variant="overlay" size="fill" />
      </div>
    </div>
  )
}

interface LidIn3dProps extends LidLook, FlatHandover {
  lidOnStage: LidOnStage
  /** Where the view controls are shown, or `null` while that place isn't on the page yet. */
  controlsSlot: Element | null
  /** Calls the listener whenever another sticker's picture is ready, and returns how to stop. */
  onArtReady: (listener: () => void) => () => void
}

interface ViewControlsProps {
  scene: LaptopScene | null
  lidAngle: number
  onLidAngleChange: (degrees: number) => void
}

function ViewControls({ scene, lidAngle, onLidAngleChange }: ViewControlsProps) {
  const isOff = scene === null
  return (
    <>
      <div className="toolbar-group" role="group" aria-label="Look from">
        {LAPTOP_VIEWS.map((view) => (
          <Button
            key={view.label}
            size="sm"
            variant="ghost"
            title={view.title}
            disabled={isOff}
            onClick={() => {
              scene?.look(view.orbit)
              onLidAngleChange(view.lidAngle)
            }}
          >
            {view.label}
          </Button>
        ))}
      </div>
      <div className="toolbar-group toolbar-lid">
        <span aria-hidden="true">Lid</span>
        <Slider
          aria-label="Lid"
          showValue={false}
          min={0}
          max={LID_ANGLE_MAX}
          step={1}
          disabled={isOff}
          value={lidAngle}
          formatValue={(value) => (value === 0 ? 'Closed' : `${value}° open`)}
          onValueChange={onLidAngleChange}
        />
      </div>
      <div className="toolbar-group">
        <Button
          iconOnly
          size="sm"
          variant="ghost"
          className="is-mirrored"
          aria-label="Rotate left"
          title="Rotate left (←)"
          disabled={isOff}
          onClick={() => scene?.turn(TURN_STEP, 0)}
        >
          <ArrowClockwiseIcon />
        </Button>
        <Button
          iconOnly
          size="sm"
          variant="ghost"
          aria-label="Rotate right"
          title="Rotate right (→)"
          disabled={isOff}
          onClick={() => scene?.turn(-TURN_STEP, 0)}
        >
          <ArrowClockwiseIcon />
        </Button>
        <Button
          iconOnly
          size="sm"
          variant="ghost"
          aria-label="Zoom out"
          title="Zoom out (−)"
          disabled={isOff}
          onClick={() => scene?.zoom(ZOOM_STEP)}
        >
          <MinusIcon />
        </Button>
        <Button
          iconOnly
          size="sm"
          variant="ghost"
          aria-label="Zoom in"
          title="Zoom in (+)"
          disabled={isOff}
          onClick={() => scene?.zoom(1 / ZOOM_STEP)}
        >
          <PlusIcon />
        </Button>
      </div>
    </>
  )
}

interface Handover extends Omit<FlatHandover, 'flatLid'> {
  stage: RefObject<HTMLDivElement | null>
  scene: LaptopScene | null
  isPainted: boolean
  hasProblem: boolean
}

function useHandover({
  stage,
  scene,
  isPainted,
  hasProblem,
  isFlatHidden,
  onFlatHiddenChange,
  isLeaving,
  onLeft,
}: Handover) {
  const isShown = hasProblem || (isPainted && (!isLeaving || isFlatHidden))

  useEffect(() => {
    let isStale = false
    const afterFade = async (next: () => void) => {
      await Promise.allSettled(stage.current?.getAnimations().map(({ finished }) => finished) ?? [])
      if (!isStale) {
        next()
      }
    }
    if (hasProblem || !scene || !isPainted) {
      if (isLeaving) {
        onLeft()
      } else if (hasProblem) {
        onFlatHiddenChange(true)
      }
    } else if (isLeaving && isFlatHidden) {
      scene.fold(() => onFlatHiddenChange(false))
    } else if (isLeaving) {
      void afterFade(onLeft)
    } else if (isFlatHidden) {
      scene.unfold()
    } else {
      void afterFade(() => onFlatHiddenChange(true))
    }
    return () => {
      isStale = true
    }
  }, [stage, scene, isPainted, hasProblem, isFlatHidden, onFlatHiddenChange, isLeaving, onLeft])

  return isShown
}

/** The laptop with its stickers in 3D, and the controls to look around it. */
export function LidIn3d({
  controlsSlot,
  placements,
  stickers,
  paintOver,
  artOf,
  onArtReady,
  flatLid,
  lidOnStage,
  ...handover
}: LidIn3dProps) {
  const [lidAngle, setLidAngle] = useState(STICKER_SIDE.lidAngle)
  const { host, scene, problem, retry } = use3dScene(flatLid)
  const stage = useRef<HTMLDivElement>(null)
  const [painted, setPainted] = useState<LaptopScene | null>(null)
  const isPainted = scene !== null && painted === scene
  const isShown = useHandover({
    ...handover,
    stage,
    scene,
    isPainted,
    hasProblem: problem !== null,
  })

  useEffect(() => {
    if (!scene) {
      return
    }
    let frame = 0
    const paint = () => {
      frame = 0
      scene.paint({ placements, stickers, paintOver, artOf })
      requestAnimationFrame(() => requestAnimationFrame(() => setPainted(scene)))
    }
    const requestPaint = () => {
      frame ||= requestAnimationFrame(paint)
    }
    requestPaint()
    const stopWatchingArt = onArtReady(requestPaint)
    return () => {
      cancelAnimationFrame(frame)
      stopWatchingArt()
    }
  }, [scene, placements, stickers, paintOver, artOf, onArtReady])

  useEffect(() => scene?.openLid(lidAngle), [scene, lidAngle])

  const count = placements.length
  const hasTakenOver = isShown && handover.isFlatHidden
  return (
    <>
      {controlsSlot &&
        createPortal(
          <ViewControls
            scene={problem ? null : scene}
            lidAngle={lidAngle}
            onLidAngleChange={setLidAngle}
          />,
          controlsSlot,
        )}
      {!problem && !hasTakenOver && !handover.isLeaving && <LoadingLid {...lidOnStage} />}
      <div
        ref={stage}
        className="stage-3d"
        data-shown={isShown || undefined}
        inert={handover.isLeaving}
      >
        <div
          ref={host}
          className="stage-3d-host"
          role="application"
          hidden={problem !== null}
          tabIndex={0}
          aria-label={`Laptop in 3D with ${count} ${count === 1 ? 'sticker' : 'stickers'}. Arrow keys turn it, plus and minus zoom.`}
        />
        {problem && (
          <div className="stage-message" role="alert">
            <p>{PROBLEMS[problem]}</p>
            {problem !== 'no-webgl' && <Button onClick={retry}>Try again</Button>}
          </div>
        )}
      </div>
    </>
  )
}
