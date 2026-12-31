/** Teléfonos y tabletas: sin efectos ligados al desplazamiento, para que vaya fluido. */
export const isTouch = typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches;

/** Pantallas de escritorio con ratón. */
export const isDesktop = typeof window !== 'undefined' && window.matchMedia('(min-width: 1024px) and (pointer: fine)').matches;
