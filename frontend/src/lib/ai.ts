import { useEffect, useState } from 'react'
import { api } from './api'

/** A IA de fotos está ligada no servidor? Quantas leituras restam hoje? (nulo = ainda carregando) */
export function useAiStatus() {
  const [status, setStatus] = useState<{ available: boolean; remaining: number } | null>(null)
  useEffect(() => {
    api<{ available: boolean; remaining: number }>('/ai').then(setStatus).catch(() => setStatus({ available: false, remaining: 0 }))
  }, [])
  return status
}
