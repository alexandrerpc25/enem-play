const { createClient } = require('@supabase/supabase-js');

const url = process.env.SUPABASE_URL;
const chave = process.env.SUPABASE_KEY;

if (!url || !chave) {
  console.error('Faltou configurar SUPABASE_URL e SUPABASE_KEY no arquivo .env');
  process.exit(1);
}

module.exports = createClient(url, chave, { auth: { persistSession: false, autoRefreshToken: false } });
