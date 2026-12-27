import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { stickerDate } from '../lib/sticker';

interface Row {
  code: string;
  expires_at: string;
  redeemed_at: string | null;
}

/** Lista de stickers entregados, con búsqueda y canje. */
export function StickerAdmin() {
  const [rows, setRows] = useState<Row[]>([]);
  const [search, setSearch] = useState('');
  const [error, setError] = useState('');

  const load = async () => {
    let query = supabase.from('stickers').select('code, expires_at, redeemed_at').order('created_at', { ascending: false }).limit(10);
    if (search.trim()) query = query.ilike('code', `%${search.trim()}%`);
    const { data, error: failed } = await query;
    setError(failed ? 'No se pudieron cargar los stickers.' : '');
    setRows(data ?? []);
  };

  useEffect(() => {
    load();
  }, [search]);

  const redeem = async (code: string) => {
    const { error: failed } = await supabase.from('stickers').update({ redeemed_at: new Date().toISOString() }).eq('code', code);
    if (failed) setError('No se pudo canjear.');
    else load();
  };

  return (
    <div className="mb-4 rounded-xl border border-[#1E2636] bg-[#141B29] p-3.5">
      <p className="text-sm font-bold text-white">Stickers de regalo</p>
      <input
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        placeholder="Buscar código, ej. ILU-1A2B"
        aria-label="Buscar código de sticker"
        className="mt-2 h-10 w-full rounded-lg border border-[#2A354A] bg-[#182030] px-2.5 text-xs text-white focus:border-[#98FF00] focus:outline-none"
      />
      {error && <p role="alert" className="mt-2 text-xs text-[#FBBF24]">{error}</p>}
      {rows.length === 0 && !error && <p className="mt-2 text-xs text-[#94A3B8]">No hay stickers.</p>}
      <ul className="mt-2 space-y-1.5">
        {rows.map((row) => {
          const expired = Date.parse(row.expires_at) <= Date.now();
          return (
            <li key={row.code} className="flex items-center justify-between gap-2 text-xs text-[#CBD5E1]">
              <span className="font-mono font-bold text-white">{row.code}</span>
              {row.redeemed_at ? (
                <span className="text-[#94A3B8]">Canjeado</span>
              ) : expired ? (
                <span className="text-[#F87171]">Vencido</span>
              ) : (
                <span className="flex items-center gap-2">
                  Vence {stickerDate(row.expires_at)}
                  <button type="button" onClick={() => redeem(row.code)} className="h-9 rounded-lg bg-[#98FF00] px-3 font-bold text-[#070A11] cursor-pointer">
                    Canjear
                  </button>
                </span>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
