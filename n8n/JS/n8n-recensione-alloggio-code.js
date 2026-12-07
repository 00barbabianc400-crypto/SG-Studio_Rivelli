/**
 * n8n Code — dopo Get row DT «Clienti» (id = cliente_id).
 *
 * Colonna: recensioni_alloggi (testo, JSON array).
 *
 * Switch sullo stesso webhook della nota spese:
 *   upsert_recensione_alloggio → Get row Clienti → QUESTO → Update row
 *   get_recensioni_alloggio    → Get row Clienti → Respond (niente Update)
 *
 * Update row — mappare SOLO:
 *   recensioni_alloggi = {{ $json.recensioni_alloggi }}
 * Match: id = {{ $json.cliente_id }}
 *
 * Auth: nodo "Code Append Nota Auth".
 */
function parseList(raw) {
  if (raw == null || raw === '') return [];
  if (Array.isArray(raw)) return raw;
  try {
    const data = JSON.parse(String(raw));
    return Array.isArray(data) ? data : [];
  } catch {
    return [];
  }
}

function norm(v) {
  return String(v || '').trim().toLowerCase();
}

function stessaVoce(a, b) {
  return norm(a && a.email) === norm(b && b.email)
    && norm(a && a.nome) === norm(b && b.nome)
    && String((a && a.trasferta_id) || '') === String((b && b.trasferta_id) || '')
    && String((a && a.tappa_id) || '') === String((b && b.tappa_id) || '');
}

const row = $input.first().json;
let auth;
try {
  auth = $('Code Append Nota Auth').item.json;
} catch (e) {
  auth = $('Code Append Nota Auth').first().json;
}

const rowId = Number(row.id);
const clienteId = Number(auth.cliente_id);
if (!rowId || rowId !== clienteId) {
  return [{ json: { action: 'error', ok: false, message: 'Cliente non trovato' } }];
}

const rec = auth.recensione || {};
if (!rec.nome || !rec.id) {
  return [{ json: { action: 'error', ok: false, message: 'Recensione incompleta' } }];
}

const list = parseList(row.recensioni_alloggi).filter(it => it && !stessaVoce(it, rec));
list.push(rec);
return [{
  json: {
    action: 'upsert_recensione_alloggio',
    ok: true,
    cliente_id: rowId,
    recensioni_alloggi: JSON.stringify(list)
  }
}];
