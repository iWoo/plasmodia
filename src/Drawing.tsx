// A canvas for pictures drawn in code, as big as what it's in.

import { useEffect, useRef } from 'react'

/** Two screen points a pixel. It's drawn again when its size changes, or every so often (`every`: milliseconds). */
export function Drawing({ draw, every }: { draw: (canvas: HTMLCanvasElement, seconds: number) => void; every?: number }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const canvas = ref.current!
    const again = () => draw(canvas, performance.now() / 1000)
    const size = new ResizeObserver(() => {
      canvas.width = Math.ceil(canvas.clientWidth / 2)
      canvas.height = Math.ceil(canvas.clientHeight / 2)
      again()
    })
    size.observe(canvas)
    const id = every ? setInterval(again, every) : 0
    return () => {
      size.disconnect()
      clearInterval(id)
    }
  }, [draw, every])
  return <canvas ref={ref} />
}
