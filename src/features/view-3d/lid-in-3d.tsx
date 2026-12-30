import { Button, Loader, Slider } from '@irshadnazree/just-things-ui'
import { useEffect, useRef, useState } from 'react'

import type { LidLook } from './lid-skin.ts'
import { followGestures } from './orbit-gestures.ts'
import { LAPTOP_VIEWS, LID_ANGLE_MAX, STICKER_SIDE } from './orbit.ts'
import type { LaptopScene } from './scene.ts'

type Problem = 'not-loaded' | 'no-webgl' | 'lost'

const PROBLEMS: Record<Problem, string> = {
  'not-loaded': "The 3D view couldn't load. Check your connection and try again.",
  'no-webgl':
    "This browser can't show 3D. WebGL is turned off or missing here. Your layout is fine, and the flat view still works.",
  lost: 'The browser stopped the 3D view to free up memory. Your layout is fine.',
}

function use3dScene() {
  const host = useRef<HTMLDivElement>(null)
  const [scene, setScene] = useState<LaptopScene | null>(null)
  const [problem, setProblem] = useState<Problem | null>(null)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    const element = host.current
    let isGone = false
    let stop = () => {}
    const start = async () => {
      const loaded = await import('./scene.ts').catch(() => null)
      if (isGone || !element) {
        return
      }
      if (!loaded) {
        setProblem('not-loaded')
        return
      }
      try {
        const created = loaded.createScene(element, () => setProblem('lost'))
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
  }, [attempt])

  const retry = () => {
    setProblem(null)
    setAttempt((count) => count + 1)
  }
  return { host, scene, problem, retry }
}

interface LidIn3dProps extends LidLook {
  /** Calls the listener whenever another sticker's picture is ready, and returns how to stop. */
  onArtReady: (listener: () => void) => () => void
}

/** The laptop with its stickers in 3D, and the controls to look around it. */
export function LidIn3d({ placements, stickers, paintOver, artOf, onArtReady }: LidIn3dProps) {
  const [lidAngle, setLidAngle] = useState(STICKER_SIDE.lidAngle)
  const { host, scene, problem, retry } = use3dScene()

  useEffect(() => {
    if (!scene) {
      return
    }
    let frame = 0
    const paint = () => {
      frame = 0
      scene.paint({ placements, stickers, paintOver, artOf })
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
  return (
    <>
      <div className="lid-stage stage-3d">
        <div
          ref={host}
          className="stage-3d-host"
          role="application"
          hidden={problem !== null}
          tabIndex={0}
          aria-label={`Laptop in 3D with ${count} ${count === 1 ? 'sticker' : 'stickers'}. Arrow keys turn it, plus and minus zoom.`}
        />
        {problem ? (
          <div className="stage-message" role="alert">
            <p>{PROBLEMS[problem]}</p>
            {problem !== 'no-webgl' && <Button onClick={retry}>Try again</Button>}
          </div>
        ) : (
          !scene && <Loader label="Opening the 3D view" variant="overlay" />
        )}
      </div>
      <section className="selected" aria-label="3D view">
        <Slider
          label="Lid"
          min={0}
          max={LID_ANGLE_MAX}
          step={1}
          disabled={!scene || problem !== null}
          value={lidAngle}
          formatValue={(value) => (value === 0 ? 'Closed' : `${value}° open`)}
          onValueChange={setLidAngle}
        />
        <div className="selected-actions">
          {LAPTOP_VIEWS.map((view) => (
            <Button
              key={view.label}
              size="sm"
              disabled={!scene || problem !== null}
              onClick={() => {
                scene?.look(view.orbit)
                setLidAngle(view.lidAngle)
              }}
            >
              {view.label}
            </Button>
          ))}
        </div>
      </section>
    </>
  )
}
