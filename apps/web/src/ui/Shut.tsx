import type { MouseEvent } from 'react'

/** The one way to close anything that opens: an X in its upper right corner. */
export function Shut({ onClick, className = '' }: { onClick: () => void; className?: string }) {
  return <button type="button" className={`shut ${className}`} aria-label="Close" title="Close" onClick={onClick}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg></button>
}
/** A click beside an open dialog closes it too. */
export const besideIt = (e: MouseEvent<HTMLDialogElement>) => {
  const b = e.currentTarget.getBoundingClientRect()
  if (e.target === e.currentTarget && (e.clientX < b.left || e.clientX > b.right || e.clientY < b.top || e.clientY > b.bottom)) e.currentTarget.close()
}
