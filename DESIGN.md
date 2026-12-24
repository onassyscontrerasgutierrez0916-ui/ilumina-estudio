# Ilumina Estudio — Sistema de diseño

## Dirección visual
Estética limpia de taller de impresión y bordado inspirada en las tintas planas **CMY + K** sobre papel blanco suave (`#FAFAFB`), con jerarquía directa y sin adornos superfluos.

## Paleta de color y contraste

| Token | Hex | Uso | Nota WCAG |
| --- | --- | --- | --- |
| `--canvas` | `#FAFAFB` | Fondo principal de página | Base neutra |
| `--ink` | `#0F1623` | Titulares, texto principal, botones oscuros, franja de pasos | >16:1 sobre blanco |
| `--ink-hover` | `#1D2638` | Hover de botones oscuros | >13:1 sobre blanco |
| `--cyan` | `#00A8C8` | Gráfica `tu logo`, tarjeta Camisetas sublimadas | Texto `#0F1623` (>7:1) |
| `--magenta` | `#EE3B88` | Gráfica `tu frase` (texto grande ≥28px bold), tarjeta Gorras y uniformes | AA texto grande |
| `--magenta-cta` | `#C91E6A` | Botones primarios con texto blanco (`Subir mi diseño`, `Agregar al carrito`) | **5.44:1** (AA normal) |
| `--magenta-cta-hover` | `#A91657` | Hover de botones primarios magenta | >6.9:1 |
| `--yellow` | `#FFD13B` | Gráfica circular inferior, tarjeta DTF por metro | Texto `#0F1623` (>12:1) |

## Tipografía
- **Display / Marca / Titulares:** `Bricolage Grotesque` (600–800, tracking `-0.025em` a `-0.035em`)
- **Cuerpo / UI:** `DM Sans` (400–600, lectura cómoda 15–18px)
- **Números:** `tabular-nums` en contadores de carrito, regla `0 cm — 58 cm`, cantidades y selectores rápidos.

## Ritmo y espaciado
- Contenedor máximo: `1200px` con `px-6 lg:px-10`.
- Encabezado fijo de 1 fila con 3 zonas: palabra-marca, 2 enlaces (`Productos`, `Cómo pedir`), acción `Ver carrito`.
- Alturas táctiles: `40px` en escritorio, `44px` mínimo en botones móviles.
- Sin píldoras estáticas para metadatos: especificaciones y garantías en texto limpio separado por tipografía y líneas divisorias de `1px`.

## Movimiento y accesibilidad
- Curva de asentamiento: `cubic-bezier(0.16, 1, 0.3, 1)` solo en `transform` y `opacity`.
- Soporte completo de `prefers-reduced-motion`.
- Anillos de foco visibles (`:focus-visible` `#007A94`).
- Cierre con tecla `Escape` y bloqueo de scroll de fondo en modal y carrito.
