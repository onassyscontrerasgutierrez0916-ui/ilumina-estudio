import { useState } from 'react';
import { Boxes, ClipboardList, MoreHorizontal, Package, Tag } from 'lucide-react';

const MAIN = [
  { id: 'pedidos', label: 'Pedidos', Icon: ClipboardList },
  { id: 'productos', label: 'Productos', Icon: Package },
  { id: 'inventario', label: 'Inventario', Icon: Boxes },
  { id: 'ofertas', label: 'Ofertas', Icon: Tag },
];

interface Props<T extends string> {
  tabs: { id: T; label: string }[];
  active: T;
  onSelect: (id: T) => void;
}

/** Barra inferior del panel en el celular: lo más usado a un toque del pulgar. */
export function AdminMobileNav<T extends string>({ tabs, active, onSelect }: Props<T>) {
  const [open, setOpen] = useState(false);
  const rest = tabs.filter((tab) => !MAIN.some((m) => m.id === tab.id));
  const inRest = rest.some((tab) => tab.id === active);

  const select = (id: T) => {
    setOpen(false);
    onSelect(id);
  };

  const item = (on: boolean) =>
    `flex h-14 flex-1 flex-col items-center justify-center gap-1 rounded-xl text-[11px] font-bold cursor-pointer ${
      on ? 'bg-[#98FF00] text-[#070A11]' : 'text-[#CBD5E1]'
    }`;

  return (
    <nav
      aria-label="Secciones del panel en el celular"
      className="sm:hidden fixed inset-x-0 bottom-0 !m-0 z-30 border-t border-[#1E2636] bg-[#0F141F] px-2 pt-2 pb-[calc(0.5rem+env(safe-area-inset-bottom,0px))]"
    >
      {open && (
        <div className="mb-2 grid grid-cols-2 gap-2">
          {rest.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => select(tab.id)}
              className={`h-12 rounded-xl text-xs font-extrabold cursor-pointer ${
                active === tab.id ? 'bg-[#98FF00] text-[#070A11]' : 'bg-[#182030] text-[#E2E8F0]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      )}
      <div className="flex gap-1">
        {MAIN.map(({ id, label, Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => select(id as T)}
            aria-current={active === id ? 'page' : undefined}
            className={item(active === id && !open)}
          >
            <Icon className="h-5 w-5" aria-hidden="true" />
            {label}
          </button>
        ))}
        <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} className={item(open || inRest)}>
          <MoreHorizontal className="h-5 w-5" aria-hidden="true" />
          Más
        </button>
      </div>
    </nav>
  );
}
