import { useEffect, useMemo, useRef, useState } from 'react'

const DEFAULT_ROW_HEIGHT = 92
const OVERSCAN = 6

function findScrollParent(node) {
  let el = node?.parentElement
  while (el) {
    const style = getComputedStyle(el)
    const scrollable = /auto|scroll|overlay/.test(style.overflowY)
    if (scrollable && el.scrollHeight > el.clientHeight) return el
    el = el.parentElement
  }
  return document.scrollingElement ?? document.documentElement
}

/**
 * Lightweight windowed list for long transaction feeds (no extra dependencies).
 */
export default function VirtualList({
  items,
  rowHeight = DEFAULT_ROW_HEIGHT,
  rowGap = 10,
  renderRow,
  onNearEnd,
  nearEndThreshold = 8,
  className = ''
}) {
  const rootRef = useRef(null)
  const [scrollTop, setScrollTop] = useState(0)
  const [viewportHeight, setViewportHeight] = useState(480)

  useEffect(() => {
    const scrollEl = findScrollParent(rootRef.current)
    if (!scrollEl) return

    const onScroll = () => setScrollTop(scrollEl.scrollTop)
    const ro = new ResizeObserver(() => setViewportHeight(scrollEl.clientHeight))
    scrollEl.addEventListener('scroll', onScroll, { passive: true })
    ro.observe(scrollEl)
    onScroll()
    setViewportHeight(scrollEl.clientHeight)

    return () => {
      scrollEl.removeEventListener('scroll', onScroll)
      ro.disconnect()
    }
  }, [items.length])

  const stride = rowHeight + rowGap

  const window = useMemo(() => {
    const start = Math.max(0, Math.floor(scrollTop / stride) - OVERSCAN)
    const visibleCount = Math.ceil(viewportHeight / stride) + OVERSCAN * 2
    const end = Math.min(items.length, start + visibleCount)
    return {
      start,
      end,
      offsetY: start * stride,
      totalHeight: Math.max(0, items.length * stride - rowGap)
    }
  }, [scrollTop, viewportHeight, items.length, stride, rowGap])

  useEffect(() => {
    if (!onNearEnd || items.length === 0) return
    if (window.end >= items.length - nearEndThreshold) onNearEnd()
  }, [window.end, items.length, nearEndThreshold, onNearEnd])

  const slice = items.slice(window.start, window.end)

  return (
    <div ref={rootRef} className={className}>
      <ul
        className="relative list-none m-0 p-0"
        style={{ height: window.totalHeight }}
      >
        <div
          className="absolute inset-x-0 top-0"
          style={{ transform: `translateY(${window.offsetY}px)` }}
        >
          {slice.map((item, i) => {
            const index = window.start + i
            return (
              <li key={item.id ?? index} style={{ marginBottom: rowGap }}>
                {renderRow(item, index)}
              </li>
            )
          })}
        </div>
      </ul>
    </div>
  )
}
