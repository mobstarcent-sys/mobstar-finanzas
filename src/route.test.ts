import { describe, expect, it } from 'vitest'
import { parseHash } from './route'

describe('parseHash', () => {
  it('opens on Hoy and accepts shortcuts', () => {
    expect(parseHash('')).toEqual({ route: 'hoy', action: null })
    expect(parseHash('#/movimientos')).toEqual({ route: 'movimientos', action: null })
    expect(parseHash('#/gasto')).toEqual({ route: 'hoy', action: 'gasto' })
    expect(parseHash('#/venta')).toEqual({ route: 'hoy', action: 'venta' })
    expect(parseHash('#/cuadre')).toEqual({ route: 'hoy', action: 'cuadre' })
    expect(parseHash('#/compra')).toEqual({ route: 'hoy', action: 'compra' })
    expect(parseHash('#/deudas')).toEqual({ route: 'deudas', action: null })
    expect(parseHash('#/no-existe')).toEqual({ route: 'hoy', action: null })
  })
})
