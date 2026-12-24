import { createClient } from '@supabase/supabase-js';

// La clave "publishable" es pública por diseño: la protección la dan las políticas RLS.
export const supabase = createClient(
  'https://eoiqkjnnkbiqhpoaffgg.supabase.co',
  'sb_publishable_OCMQpixnsHVYT9wY7S2Iyw_dzhUoKCK'
);
