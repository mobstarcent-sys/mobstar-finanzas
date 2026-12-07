import { useEffect, useState } from 'react'

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

let deferred: BeforeInstallPromptEvent | null = null
const listeners = new Set<() => void>()

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault()
    deferred = event as BeforeInstallPromptEvent
    listeners.forEach((listener) => listener())
  })
}

export function isStandalone(): boolean {
  if (typeof window === 'undefined') return false
  const ios = navigator as Navigator & { standalone?: boolean }
  return window.matchMedia('(display-mode: standalone)').matches || ios.standalone === true
}

export function useInstallPrompt() {
  const [canInstall, setCanInstall] = useState(deferred !== null)

  useEffect(() => {
    const listener = () => setCanInstall(deferred !== null)
    listeners.add(listener)
    return () => {
      listeners.delete(listener)
    }
  }, [])

  async function install() {
    if (!deferred) return
    await deferred.prompt()
    await deferred.userChoice
    deferred = null
    setCanInstall(false)
  }

  return { canInstall, install, standalone: isStandalone() }
}
