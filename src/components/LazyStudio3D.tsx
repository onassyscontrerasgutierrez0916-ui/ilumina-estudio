import { lazy, Suspense, useEffect, useRef, useState, type ComponentProps } from 'react';
import type { Studio3DSection } from './Studio3DSection';

const Section = lazy(() => import('./Studio3DSection').then((m) => ({ default: m.Studio3DSection })));

/** El 3D gasta mucha memoria: se crea solo cuando el cliente se acerca a él. */
export function LazyStudio3D(props: ComponentProps<typeof Studio3DSection>) {
  const ref = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(false);

  useEffect(() => {
    if (near || !ref.current) return;
    const observer = new IntersectionObserver(
      (entries) => entries.some((e) => e.isIntersecting) && setNear(true),
      { rootMargin: '500px' }
    );
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, [near]);

  const placeholder = (
    <div className="flex min-h-[1236px] lg:min-h-[900px] items-center justify-center text-sm text-gray-500">Cargando Estudio 3D…</div>
  );

  return <div ref={ref}>{near ? <Suspense fallback={placeholder}><Section {...props} /></Suspense> : placeholder}</div>;
}
