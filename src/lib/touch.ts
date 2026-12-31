/** Teléfonos y tabletas: sin efectos ligados al desplazamiento, para que vaya fluido. */
export const isTouch = typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches;
