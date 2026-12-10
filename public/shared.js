// Gemeinsame Helfer für Bühne, Handy und Moderation
window.GN = (function () {
  function esc(s) {
    return String(s === undefined || s === null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }
  async function api(path, data) {
    try {
      const r = await fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data || {}) });
      let j = {}; try { j = await r.json(); } catch (e) { }
      return Object.assign({ status: r.status, okHttp: r.ok }, j);
    } catch (e) { return { status: 0, error: 'Keine Verbindung' }; }
  }
  // Server-Sent Events mit automatischem Wiederverbinden
  function connect(url, onState, onConn) {
    let es; let lastSeq = -1; let skew = 0;
    function open() {
      es = new EventSource(url);
      es.onopen = () => onConn && onConn(true);
      es.onmessage = (ev) => {
        let s; try { s = JSON.parse(ev.data); } catch (e) { return; }
        skew = s.now - Date.now(); s.skew = skew;
        lastSeq = s.seq; onState(s);
      };
      es.onerror = () => { onConn && onConn(false); };
    }
    open();
    return { close: () => es && es.close(), skew: () => skew };
  }
  function teamMap(s) { const m = {}; (s.teams || []).forEach(t => m[t.id] = t); return m; }
  const TYPE_LABEL = { text: 'Απάντηση', ab: 'Α ή Β', tf: 'Αλήθεια ή ψέμα', order: 'Σειρά', clues: 'Στοιχεία', buzz: 'Buzzer', board: 'Buzzer' };
  return { esc, api, connect, teamMap, TYPE_LABEL };
})();

// ---------- Pixel-Figuren (12 x 12) ----------
(function () {
  const PAL = { k: '#111111', w: '#ffffff', r: '#e0322c', R: '#9a1c18', s: '#f5c49a', p: '#ff8fb5', b: '#9b6430', B: '#5a3a1e', g: '#2ecc40', G: '#157a2a', y: '#ffd500', o: '#ff9f1c', c: '#5ef0ff', e: '#e8c98f', n: '#3a86ff' };
  const S = {
    santa: ['....rrrrr.ww', '...rrrrrrrww', '..wwwwwwww..', '..ssksssks..', '..psssssps..', '.wwwwrrwwww.', '.wwwwwwwwww.', '..wwwwwwww..', '.rrrwwwwrrr.', 'rrrrrwwrrrrr', 'rrkkkyykkkrr', '.rrrrrrrrrr.'],
    reindeer: ['b.b......b.b', 'bbb......bbb', '.b.b....b.b.', '..bbb..bbb..', '...bBBBBb...', '..BBkBBkBB..', '..BBBBBBBB..', '...BBBBBB...', '...BBBBBB...', '...BwwwwB...', '....wrrw....', '.....ww.....'],
    snowman: ['....kkkk....', '....kkkk....', '...kkkkkk...', '....wwww....', '...wkwwkw...', '...wwoowww..', '....wwww....', '..rrrrrrrr..', '..wwwkwwww..', '.wwwwwwwwww.', '.wwwwkwwwww.', '..wwwwwwww..'],
    elf: ['.....gg....y', '....gggg..y.', '...gggggg...', '..gggggggg..', '..rrrrrrrr..', 's.ssksskss.s', 'ssssssssssss', '..sssrrsss..', '...ssssss...', '..gggyyggg..', '.gggggggggg.', '.gg.gggg.gg.'],
    ginger: ['....bbbb....', '...bbbbbb...', '...bkbbkb...', '...bbwwbb...', '....bbbb....', 'bbbbbbbbbbbb', 'bwbbbrrbbbwb', '...bbbbbb...', '...bbrrbb...', '..bbb..bbb..', '.bbb....bbb.', '.bwb....bwb.'],
    melo: ['............', '............', '...BBBBBB...', '..BbbebbbB..', '.BbebbbobbB.', 'BbbbobbbbebB', 'BbebbbbebbbB', 'BbbbbobbbbbB', '.BbbebbbobB.', '..BbbbbbbB..', '...BBBBBB...', '............'],
    tree: ['.....yy.....', '....yyyy....', '.....gg.....', '....gggg....', '...ggrggg...', '....gggg....', '...ggggcg...', '..gggggggg..', '.ggyggggrgg.', 'gggggggggggg', '.....bb.....', '....bbbb....'],
    gift: ['...yy..yy...', '....yyyy....', '.....yy.....', 'rrrrryyrrrrr', 'rrrrryyrrrrr', 'yyyyyyyyyyyy', 'rrrrryyrrrRR', 'rrrrryyrrrRR', 'rrrrryyrrrRR', 'rrrrryyrrrRR', 'rrrrryyrrrRR', 'RRRRRyyRRRRR'],
    penguin: ['....kkkk....', '...kkkkkk...', '..kkwkkwkk..', '..kkkookkk..', '..rrrrrrrr..', '.kkwwwwwwkk.', '.kkwwwwwwkk.', 'kk.wwwwww.kk', '...wwwwww...', '...kwwwwk...', '....kkkk....', '...oo..oo...'],
    star: ['.....yy.....', '.....yy.....', '....yyyy....', 'yyyyyyyyyyyy', '.yyyyyyyyyy.', '..yykyykyy..', '...yyyyyy...', '..yyyrryyy..', '..yyyyyyyy..', '.yyyy..yyyy.', '.yyy....yyy.', 'yy........yy']
  };
  const NAMES = { santa: 'Άι-Βασίλης', reindeer: 'Τάρανδος', snowman: 'Χιονάνθρωπος', elf: 'Ξωτικό', ginger: 'Μπισκοτάκι', melo: 'Μελομακάρονο', tree: 'Έλατο', gift: 'Δώρο', penguin: 'Πιγκουίνος', star: 'Αστέρι' };
  window.GN.AVATARS = Object.keys(S).map(id => ({ id, name: NAMES[id] }));
  window.GN.sprite = function (id, size, extra) {
    const g = S[id]; if (!g) return '';
    let r = '';
    g.forEach((row, y) => [...row].forEach((ch, x) => { if (ch !== '.' && PAL[ch]) r += `<rect x="${x}" y="${y}" width="1.02" height="1.02" fill="${PAL[ch]}"/>`; }));
    return `<svg class="spr ${extra || ''}" viewBox="0 0 12 12" width="${size}" height="${size}" shape-rendering="crispEdges" aria-hidden="true">${r}</svg>`;
  };
  window.GN._spriteCheck = () => Object.entries(S).map(([k, g]) => [k, g.length, g.every(r => r.length === 12)]);
})();
