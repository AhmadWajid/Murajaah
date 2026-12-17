'use client'

import { createContext, useContext, useState, type ReactNode } from 'react'

const Focus = createContext<{topic: string; select: (id: string) => void}>({topic:'', select: () => {}})
export const useTajweedFocus = () => useContext(Focus)

export function TajweedFocus({children}: {children: ReactNode}) {
  const [topic, select] = useState('')
  return <Focus.Provider value={{topic, select}}>{children}</Focus.Provider>
}
