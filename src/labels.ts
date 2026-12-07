import type { MovementType, PaymentMethod, ProductCategory } from './types'

export const TYPE_LABEL: Record<MovementType, string> = {
  ingreso: 'Ingreso',
  gasto: 'Gasto',
}

export const METHOD_LABEL: Record<PaymentMethod, string> = {
  efectivo: 'Efectivo',
  transferencia: 'Transferencia',
  tarjeta: 'Tarjeta',
}

export const PRODUCT_LABEL: Record<ProductCategory, string> = {
  iphones: 'iPhones',
  accesorios: 'Accesorios',
  carteras: 'Carteras y billeteras',
  perfumes: 'Perfumes y brumas',
  cremas: 'Cremas y lociones',
  ropa: 'Ropa',
}

export const PAYMENT_METHODS: PaymentMethod[] = ['efectivo', 'transferencia', 'tarjeta']
