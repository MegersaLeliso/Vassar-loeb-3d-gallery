import type { ReactNode } from 'react'

/** Name, value, and whether the value only says that it is missing. */
export type Fact = readonly [name: string, value: ReactNode, missing?: boolean]

export function FactList({ facts }: { facts: readonly Fact[] }) {
  return (
    <dl className="facts">
      {facts.map(([name, value, missing]) => (
        <div key={name}>
          <dt>{name}</dt>
          <dd data-missing={missing || undefined}>{value}</dd>
        </div>
      ))}
    </dl>
  )
}
