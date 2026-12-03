// In-app PDF viewer (pdf.js): renders every page of a PDF onto canvases, scaled to the container width.
import { useEffect, useRef, useState } from 'react'
import { getDocument, GlobalWorkerOptions } from 'pdfjs-dist'
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'

GlobalWorkerOptions.workerSrc = workerUrl

export default function PdfViewer({ data }: { data: Uint8Array }) {
  const ref = useRef<HTMLDivElement>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const container = ref.current
    if (!container) return
    let cancelled = false
    // pdf.js takes ownership of the buffer, so pass a copy.
    const task = getDocument({ data: data.slice() })

    task.promise
      .then(async (pdf) => {
        container.replaceChildren()
        const width = container.clientWidth
        const ratio = window.devicePixelRatio || 1
        for (let n = 1; n <= pdf.numPages && !cancelled; n++) {
          const page = await pdf.getPage(n)
          const viewport = page.getViewport({ scale: width / page.getViewport({ scale: 1 }).width })
          const canvas = document.createElement('canvas')
          canvas.width = Math.floor(viewport.width * ratio)
          canvas.height = Math.floor(viewport.height * ratio)
          canvas.style.width = `${Math.floor(viewport.width)}px`
          canvas.className = 'rounded bg-white shadow'
          container.appendChild(canvas)
          await page.render({ canvas, viewport, transform: ratio !== 1 ? [ratio, 0, 0, ratio, 0, 0] : undefined }).promise
        }
      })
      .catch((e) => !cancelled && setError(e?.message ?? 'Could not open the PDF'))

    return () => {
      cancelled = true
      task.destroy()
    }
  }, [data])

  if (error) return <p className="text-sm text-danger">{error}</p>
  return <div ref={ref} className="flex flex-col gap-4" />
}
