/**
 * Voto strutture ricettive: il giorno dopo la trasferta, solo le tappe di chi c'era.
 * Le chip in compilazione filtrano per città della tappa.
 */
(function (global) {
  function norm(v) {
    return String(v || '').trim().toLowerCase();
  }

  function ymd(v) {
    const s = String(v || '').trim();
    if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
    const m = s.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
    if (m) return m[3] + '-' + m[2] + '-' + m[1];
    return '';
  }

  function addDays(iso, days) {
    const s = ymd(iso);
    if (!s) return '';
    const d = new Date(s + 'T12:00:00');
    if (Number.isNaN(d.getTime())) return '';
    d.setDate(d.getDate() + Number(days || 0));
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return y + '-' + m + '-' + day;
  }

  function listaServizi(raw) {
    if (raw == null || raw === '') return [];
    let data = raw;
    if (typeof raw === 'string') {
      try { data = JSON.parse(raw); } catch (_) { return []; }
    }
    if (Array.isArray(data)) return data.filter(it => it && typeof it === 'object');
    if (data && typeof data === 'object') {
      return Object.keys(data).map(tipo => Object.assign({ tipo: tipo }, data[tipo] || {}));
    }
    return [];
  }

  function personaMatch(tappa, user) {
    const email = norm(user && user.email);
    const te = norm(tappa && tappa.email);
    if (te) return !!email && email === te;
    const name = norm(user && (user.name || user.nome));
    const tn = norm(tappa && (tappa.nome_persona || tappa.dipendente));
    return !!name && name === tn;
  }

  function clientiTappa(tappa) {
    return String((tappa && tappa.cliente_tappa) || '')
      .split('·')
      .map(s => s.trim())
      .filter(Boolean);
  }

  function fineGruppo(rows) {
    let max = '';
    rows.forEach(t => {
      const a = ymd(t && t.data_partenza) || ymd(t && t.data_arrivo);
      if (a && (!max || a > max)) max = a;
    });
    return max;
  }

  function chiaveVoto(tappa, nome) {
    const id = tappa && tappa.id != null && String(tappa.id) !== ''
      ? String(tappa.id)
      : String((tappa && tappa.tappa_numero) || '');
    return [String((tappa && tappa.trasferta_id) || ''), id, norm(nome)].join('|');
  }

  function hotelDaVotare(tappe, user, today, risposte) {
    const fatti = risposte && typeof risposte === 'object' ? risposte : {};
    const mine = (Array.isArray(tappe) ? tappe : []).filter(t => personaMatch(t, user));
    const byTrip = new Map();
    mine.forEach(t => {
      const id = String((t && t.trasferta_id) || '');
      if (!id) return;
      if (!byTrip.has(id)) byTrip.set(id, []);
      byTrip.get(id).push(t);
    });
    const oggi = ymd(today);
    const out = [];
    byTrip.forEach((rows, tid) => {
      const fine = fineGruppo(rows);
      if (!fine || addDays(fine, 1) !== oggi) return;
      rows.forEach(t => {
        const servizi = listaServizi(t.servizi_json != null ? t.servizi_json : t.servizi);
        servizi.forEach(s => {
          if (String(s.tipo || '') !== 'hotel') return;
          const nome = String(s.nome || '').trim();
          if (nome.length < 2) return;
          const key = chiaveVoto(t, nome);
          if (fatti[key]) return;
          if (out.some(h => h.key === key)) return;
          out.push({
            key: key,
            nome: nome,
            citta: String(t.citta || '').trim(),
            trasferta_id: tid,
            tappa_id: t.id != null ? String(t.id) : '',
            clienti: clientiTappa(t)
          });
        });
      });
    });
    return out;
  }

  function mediaStelle(voti) {
    const nums = (Array.isArray(voti) ? voti : [])
      .map(v => Number(v && v.stelle))
      .filter(n => Number.isFinite(n) && n >= 1 && n <= 5);
    if (!nums.length) return 0;
    const avg = nums.reduce((a, b) => a + b, 0) / nums.length;
    return Math.round(avg * 10) / 10;
  }

  function riempimentoStelle(media) {
    const m = Number(media);
    if (!Number.isFinite(m) || m <= 0) return { piene: 0, mezza: 0 };
    const piene = Math.min(5, Math.floor(m));
    const mezza = piene < 5 && (m - piene) >= 0.5 ? 1 : 0;
    return { piene: piene, mezza: mezza };
  }

  function raggruppaAlloggi(list, citta) {
    const c = norm(citta);
    const map = new Map();
    (Array.isArray(list) ? list : []).forEach(rec => {
      if (!rec || norm(rec.citta) !== c) return;
      const nome = String(rec.nome || '').trim();
      if (nome.length < 2) return;
      const k = norm(nome);
      if (!map.has(k)) map.set(k, { nome: nome, citta: String(rec.citta || '').trim(), voti: [] });
      map.get(k).voti.push({
        stelle: Number(rec.stelle),
        autore: String(rec.autore || '').trim(),
        created_at: String(rec.created_at || '')
      });
    });
    return [...map.values()].map(g => {
      g.media = mediaStelle(g.voti);
      return g;
    }).filter(g => g.media >= 4);
  }

  function idsDaNomi(nomi, catalogo) {
    const ids = [];
    (Array.isArray(nomi) ? nomi : []).forEach(nome => {
      const hit = (Array.isArray(catalogo) ? catalogo : []).find(c => c && norm(c.nome) === norm(nome));
      const id = hit && hit.id != null ? Number(hit.id) : NaN;
      if (Number.isFinite(id) && id > 0 && ids.indexOf(id) < 0) ids.push(id);
    });
    return ids;
  }

  global.SRAlloggi = {
    hotelDaVotare,
    raggruppaAlloggi,
    mediaStelle,
    riempimentoStelle,
    chiaveVoto,
    idsDaNomi
  };
})(typeof window !== 'undefined' ? window : globalThis);
