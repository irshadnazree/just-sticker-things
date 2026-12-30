import type { ReactNode } from 'react'

/** A titled group of settings. */
export function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="section">
      <h2 className="jt-label section-title">{title}</h2>
      <div className="section-body">{children}</div>
    </section>
  )
}
