import type { ReactNode } from 'react'

function Glyph({ children }: { children: ReactNode }) {
  return (
    <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
      {children}
    </svg>
  )
}

export function IconList() {
  return (
    <Glyph>
      <path
        d="M8 7h11M8 12h11M8 17h11M5 7h.01M5 12h.01M5 17h.01"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
      />
    </Glyph>
  )
}

export function IconEnvelope() {
  return (
    <Glyph>
      <path
        d="M4 7.5h16v10H4z"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <path d="M4 8l8 6 8-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
    </Glyph>
  )
}

export function IconBag() {
  return (
    <Glyph>
      <path
        d="M6 8h12l-1 11H7L6 8z"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <path d="M9 8V7a3 3 0 0 1 6 0v1" fill="none" stroke="currentColor" strokeWidth="2" />
    </Glyph>
  )
}

export function IconChart() {
  return (
    <Glyph>
      <path d="M5 19V5M5 19h14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      <path d="M8 15v-3M12 15V8M16 15v-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </Glyph>
  )
}

export function IconEye() {
  return (
    <Glyph>
      <path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6S2 12 2 12z" fill="none" stroke="currentColor" strokeWidth="2" />
      <circle cx="12" cy="12" r="3" fill="none" stroke="currentColor" strokeWidth="2" />
    </Glyph>
  )
}

export function IconEyeOff() {
  return (
    <Glyph>
      <path d="M3 4l18 16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      <path
        d="M9.5 6.3A9.7 9.7 0 0 1 12 6c6.5 0 10 6 10 6a17 17 0 0 1-3.2 3.6M6.1 8.2C3.8 9.8 2 12 2 12s3.5 6 10 6c1.2 0 2.3-.2 3.3-.6"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
      />
    </Glyph>
  )
}

export function IconGear() {
  return (
    <Glyph>
      <circle cx="12" cy="12" r="3" fill="none" stroke="currentColor" strokeWidth="2" />
      <path
        d="M12 2.5v2.2M12 19.3v2.2M4.2 4.9l1.6 1.6M18.2 17.5l1.6 1.6M2.5 12h2.2M19.3 12h2.2M4.2 19.1l1.6-1.6M18.2 6.5l1.6-1.6"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
      />
    </Glyph>
  )
}

export function IconPlus() {
  return (
    <Glyph>
      <path d="M12 5v14M5 12h14" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
    </Glyph>
  )
}

export function IconHome() {
  return (
    <Glyph>
      <path d="M4 11.5 12 4l8 7.5V20a1 1 0 0 1-1 1h-5v-6H10v6H5a1 1 0 0 1-1-1z" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
    </Glyph>
  )
}

export function IconMore() {
  return (
    <Glyph>
      <circle cx="6" cy="12" r="1.4" fill="currentColor" />
      <circle cx="12" cy="12" r="1.4" fill="currentColor" />
      <circle cx="18" cy="12" r="1.4" fill="currentColor" />
    </Glyph>
  )
}

export function IconTrash() {
  return (
    <Glyph>
      <path d="M5 7h14M9 7V5h6v2M8 7l1 12h6l1-12" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
    </Glyph>
  )
}
