// La foto del producto se encoge y entra en el carrito.
let lastPress: Element | null = null;
document.addEventListener('pointerdown', (e) => (lastPress = e.target as Element), true);

const visible = (r: DOMRect) => r.width > 0 && r.bottom > 0 && r.top < window.innerHeight;

/** Punto de partida: la foto junto al botón tocado o, si no se ve, el propio botón. */
function originRect(): DOMRect | null {
  for (let el = lastPress; el && el !== document.body; el = el.parentElement) {
    const img = el.querySelector('img');
    if (img && visible(img.getBoundingClientRect())) return img.getBoundingClientRect();
  }
  return lastPress?.getBoundingClientRect() ?? null;
}

export async function flyToCart(image: string | null | undefined): Promise<void> {
  const target = [...document.querySelectorAll<HTMLElement>('[data-cart-target]')]
    .filter((el) => visible(el.getBoundingClientRect()))
    .pop();
  if (!target) return;
  const bump = () =>
    target.animate([{ scale: '1' }, { scale: '1.18' }, { scale: '1' }], { duration: 260, easing: 'ease-out' });

  const from = originRect();
  if (!image || !from || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    bump();
    return;
  }

  const to = target.getBoundingClientRect();
  const size = Math.min(from.width, from.height, 180);
  const left = from.left + (from.width - size) / 2;
  const top = from.top + (from.height - size) / 2;
  const dx = to.left + to.width / 2 - (left + size / 2);
  const dy = to.top + to.height / 2 - (top + size / 2);

  // Dos capas con curvas distintas dibujan un arco.
  const mover = document.createElement('div');
  mover.setAttribute('aria-hidden', 'true');
  mover.style.cssText = `position:fixed;left:${left}px;top:${top}px;width:${size}px;height:${size}px;z-index:100;pointer-events:none`;
  const photo = document.createElement('img');
  photo.src = image;
  photo.alt = '';
  photo.style.cssText = 'width:100%;height:100%;object-fit:cover;border-radius:18px;box-shadow:0 12px 32px rgba(0,0,0,.28)';
  mover.appendChild(photo);
  document.body.appendChild(mover);

  const duration = 650;
  mover.animate([{ translate: '0 0' }, { translate: `${dx}px 0` }], {
    duration,
    easing: 'cubic-bezier(.3,0,.7,1)',
    fill: 'forwards',
  });
  await photo
    .animate(
      [
        { transform: 'translateY(0) scale(1)', opacity: 1 },
        { transform: `translateY(${dy}px) scale(${Math.min(1, 24 / size)})`, opacity: 0.6 },
      ],
      { duration, easing: 'cubic-bezier(.5,-0.25,.6,1)', fill: 'forwards' }
    )
    .finished.catch(() => undefined);
  mover.remove();
  bump();
}
