import * as React from 'react'

type TabsCtx = { value: string; setValue: (v: string) => void }
const Ctx = React.createContext<TabsCtx | null>(null)

export function Tabs({ defaultValue, children }: { defaultValue: string; children: React.ReactNode }) {
  const [value, setValue] = React.useState(defaultValue)
  return <Ctx.Provider value={{ value, setValue }}>{children}</Ctx.Provider>
}

export function TabsList({ className = '', children }: { className?: string; children: React.ReactNode }) {
  return <div className={`rounded-xl border bg-white p-1 flex gap-2 flex-wrap ${className}`}>{children}</div>
}

export function TabsTrigger({ value, children }: { value: string; children: React.ReactNode }) {
  const ctx = React.useContext(Ctx)
  if (!ctx) throw new Error('TabsTrigger must be used inside <Tabs>')
  const active = ctx.value === value
  return (
    <button
      onClick={() => ctx.setValue(value)}
      className={`px-3 py-1.5 text-sm rounded-lg ${active ? 'bg-slate-900 text-white' : 'hover:bg-slate-100'}`}
    >
      {children}
    </button>
  )
}

export function TabsContent({ value, className = '', children }: { value: string; className?: string; children: React.ReactNode }) {
  const ctx = React.useContext(Ctx)
  if (!ctx) throw new Error('TabsContent must be used inside <Tabs>')
  if (ctx.value !== value) return null
  return <div className={className}>{children}</div>
}
