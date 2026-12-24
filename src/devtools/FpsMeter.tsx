// Top left (when switched on in Options): frames per second, and a small graph of the last
// 30 seconds: frames per second (green) and how busy the game's code keeps the processor (CPU, orange).
// CPU is a share of one core: the game's own code runs on one thread, and if that thread is
// busy all the time, frames drop however many cores the computer has. (Task Manager shows a
// share of all the cores together, so its number is much lower.)
// (Web pages can't read the graphics card's usage, so there's no GPU line.)

import { useEffect, useRef, useState } from 'react'

/** What it needs from the game: frames per second and CPU share (0 to 100) since it was last asked. */
interface Measured {
  readPerformance(): { fps: number; cpu: number }
}

const SAMPLES = 60
const EVERY_MS = 500
const W = 120
const H = 36

export function FpsMeter({ game, cap }: { game: Measured | null; cap: number }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const history = useRef<{ fps: number; cpu: number }[]>([])
  const [now, setNow] = useState({ fps: 0, cpu: 0 })

  useEffect(() => {
    if (!game) return
    game.readPerformance() // start counting from now
    const timer = setInterval(() => {
      const p = game.readPerformance()
      const h = history.current
      h.push(p)
      if (h.length > SAMPLES) h.shift()
      setNow(p)
      draw(canvas.current, h, cap)
    }, EVERY_MS)
    return () => clearInterval(timer)
  }, [game, cap])

  return (
    <div className="panel fps-meter">
      <div className="fps-numbers">
        <span className="fps-value">{Math.round(now.fps)} FPS</span>
        <span
          className="cpu-value"
          title={"How busy the game's own code keeps one processor core. The game runs on one thread, so near 100% here means dropped frames, however many cores the computer has.\nTask Manager shows a share of all the cores together, so it reads much lower."}
        >
          CPU {Math.round(now.cpu)}% (1 core)
        </span>
      </div>
      <canvas ref={canvas} width={W} height={H} />
    </div>
  )
}

function draw(c: HTMLCanvasElement | null, h: { fps: number; cpu: number }[], cap: number) {
  const ctx = c?.getContext('2d')
  if (!ctx) return
  ctx.clearRect(0, 0, W, H)
  ctx.fillStyle = '#ffffff14'
  ctx.fillRect(0, 0, W, H)
  const line = (value: (s: { fps: number; cpu: number }) => number, top: number, color: string) => {
    ctx.strokeStyle = color
    ctx.lineWidth = 1
    ctx.beginPath()
    h.forEach((s, i) => {
      const x = W - (h.length - 1 - i) * (W / (SAMPLES - 1))
      const y = H - 1 - (Math.min(top, value(s)) / top) * (H - 2)
      if (i === 0) ctx.moveTo(x, y)
      else ctx.lineTo(x, y)
    })
    ctx.stroke()
  }
  line((s) => s.fps, cap, '#7dff8a')
  line((s) => s.cpu, 100, '#ffa040')
}
