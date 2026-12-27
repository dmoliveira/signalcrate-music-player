// Use the window that owns the element. Resizing a canvas or measuring a
// marquee in ResizeObserver itself can invalidate that same layout in WebKit.
export function watchSize(element: Element, refresh: () => void) {
  const win = element.ownerDocument.defaultView
  if (!win || win.closed) return () => {}
  let frame = 0
  const observer = new win.ResizeObserver(() => {
    if (frame || win.closed) return
    frame = win.requestAnimationFrame(() => {
      frame = 0
      if (element.isConnected && !win.closed) refresh()
    })
  })
  observer.observe(element)
  return () => {
    observer.disconnect()
    if (!win.closed) win.cancelAnimationFrame(frame)
  }
}
