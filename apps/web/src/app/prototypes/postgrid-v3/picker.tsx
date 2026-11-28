'use client'

import { useEffect, useLayoutEffect, useRef } from 'react'

export const proposalNames = ['Índice', 'Editorial', 'Estações']

export function Picker({ variant, onChange }: { variant: number, onChange: (variant: number) => void }) {
  const picker = useRef<HTMLElement>(null)
  const highlight = useRef<HTMLSpanElement>(null)

  useLayoutEffect(() => {
    const nav = picker.current
    const indicator = highlight.current
    const active = nav?.querySelector<HTMLButtonElement>('[data-active]')
    if (!nav || !active || !indicator) return
    function position() {
      if (!active || !indicator) return
      indicator.style.width = active.offsetWidth + 'px'
      indicator.style.transform = 'translateX(' + active.offsetLeft + 'px)'
    }
    position()
    const observer = new ResizeObserver(position)
    observer.observe(nav)
    observer.observe(active)
    return () => observer.disconnect()
  }, [variant])

  useEffect(() => {
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => picker.current?.setAttribute('data-ready', ''))
    })
    return () => cancelAnimationFrame(frame)
  }, [])

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey ||
          (event.target instanceof HTMLElement && (event.target.isContentEditable ||
          event.target.closest('input, textarea, select, [role="tablist"], summary')))) return
      const number = /^[123]$/.test(event.key) ? Number(event.key) : 0
      if (number) onChange(number - 1)
      else if (event.key === 'ArrowRight') onChange((variant + 1) % proposalNames.length)
      else if (event.key === 'ArrowLeft') onChange((variant + proposalNames.length - 1) % proposalNames.length)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [variant, onChange])

  return <nav ref={picker} className="proto-picker" aria-label="Propostas de navegação">
    <span className="proto-picker-highlight" aria-hidden="true" ref={highlight} />
    {proposalNames.map((name, index) => <button type="button" key={name} className="proto-picker-item"
      data-active={index === variant ? '' : undefined} aria-current={index === variant ? 'true' : undefined}
      onClick={() => onChange(index)}>{name}</button>)}
  </nav>
}
