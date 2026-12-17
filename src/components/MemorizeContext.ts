import { createContext } from 'react'

export const MemorizeContext = createContext<{
  active: string | null
  setActive: (ref: string | null) => void
  navigate: (ref: string) => void
} | null>(null)
