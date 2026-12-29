// v1.77 the picture says the same as the words: dark until someone puts the light on, a knock happens OUTSIDE the door, cooking happens in the kitchen.
// Works on the finished story (AI or your own script), before the backgrounds are chosen. Everything it does is an ordinary scene setting that can be changed in the editor.
const txt = (b) => `${b.hinglish || ''} ${b.hindi || ''} ${b.english || ''} ${b.text || ''}`.toLowerCase();
const DARK = /\b(andhera|andhere|andhero)\b(?!\s+(hone|ho jaye|ho jaega|hote hi))|अंधेरा|अँधेरा|\b(so|too|very|all|why is it|it'?s|it is) (so )?dark\b|\bpitch dark\b|\bpower cut\b/i;
const LIGHT_GONE = /\b(light|bijli|batti|laait)\b[a-z ]{0,8}\b(chali ga(yi|i)|gul|chal[ie] ga(yi|i)|gayi|gai)\b|बिजली (चली )?गई|लाइट (चली )?गई|lights? (went|just went) (out|off)/i;
const CALL = /\bkoi (hai|he|h)\b|\bandar koi\b|\bdarwaz[ae] (kholo|khol|kholiye)\b|कोई है|दरवाज़?ा खोलो|\banybody (home|there|in)\b|\bis (any|some)(one|body) (there|home|in)\b|\bopen the door\b/i;
const COOK = new Set(['cook', 'chop', 'fridge_open']);
const KITCHEN = /\b(rasoi|rasoee|kitchen|chulh[ae]|gas (chalu|jala|on))\b|रसोई|चूल्हा/i;
const OTHER_ROOM = /\b(bedroom|drawing|hall|baithak|living|sofa|chhat|aangan|angan|office|cafe|dhaba|hotel|shop|dukaan)\b/i;
const AT_DOOR = /\b(ghar|makan|makaan|haveli|house|home|flat|darwaz[ae]|gate|door)\b[a-z ]{0,6}\b(ke bahar|ki taraf bahar|bahar|baahar|ke saamne|ke samne|outside)\b|\b(outside|front of|in front of) the (house|home|door|flat)\b|\bdarwaz[ae] (par|pe)\b|\bdoorstep\b|(घर|दरवाज़?े) (के बाहर|पर)/i;
const IN3 = new Set(['home', 'office', 'cafe', 'police', 'classroom', 'kitchen']);

export function senseScenes(story, { backgrounds = [], stage = false, bean = false, log = () => {} } = {}) {
  const byId = Object.fromEntries(backgrounds.map((b) => [b.id, b])); const night = (sc) => /night|raat/i.test(sc.time_of_day || '');
  const isIndoor = (sc) => (stage ? (() => { const b = byId[sc.background]; if (b) return !!(b.indoor || (b.builder && !b.builder.out) || /house_inside|rich_house|home|hotel|office|police|jail|hospital|school/.test(b.place || '')) && !/_out|street|road/.test(b.place || ''); return !/street|road|park|jungle|forest|lane|village|outside|gali|sadak|market/i.test(sc.background || sc.location || ''); })() : IN3.has(sc.location));
  const isHome = (sc) => (stage ? (() => { const b = byId[sc.background]; return b ? /house_inside|rich_house|home/.test(b.place || '') || !!b.home : /home|house|ghar|room/i.test(sc.background || ''); })() : sc.location === 'home');
  const putPlace = (sc, kind) => { // kind: kitchen | doorstep
    if (!stage) { sc.location = kind; return true; }
    if (/^new\s*:/i.test(sc.background || '')) { sc.background = kind === 'kitchen' ? `new: Indian home kitchen with gas stove, fridge and utensils, ${night(sc) ? 'night' : 'daytime'}` : `new: closed front door of an Indian house seen from outside, small porch, ${night(sc) ? 'night' : 'daytime'}`; return true; }
    const want = bean ? [`bg_chalk_${kind}${night(sc) ? '_night' : ''}`, `bg_chalk_${kind}`, `bg_flat_${kind}`] : [`bg_flat_${kind}`]; const id = want.find((x) => byId[x]); if (!id) return false; sc.background = id; return true; };
  const out = [];
  story.scenes.forEach((sc, si) => {
    const beats = sc.beats || []; const head = `${sc.details?.head || ''} ${sc.details?.location || ''} ${sc.place_text || ''}`; const home = isHome(sc);
    // 1. dark
    if (!sc.light) { const on = beats.findIndex((b) => b.action === 'lights_on'), off = beats.findIndex((b) => b.action === 'lights_off'); const dk = beats.findIndex((b) => b.type !== 'action' && DARK.test(txt(b))); const gone = beats.findIndex((b) => b.type !== 'action' && LIGHT_GONE.test(txt(b)));
      if (gone >= 0 && off < 0 && (on < 0 || on > gone)) { beats.splice(gone, 0, { type: 'action', action: 'light_state', on: false }); log(`Scene ${si + 1}: the light goes out when they say so`); }
      else if (dk >= 0 && (off < 0 || off > dk) && (on < 0 || on > dk)) { sc.light = 'dark'; log(`Scene ${si + 1}: dark${on >= 0 ? ' until the light is switched on' : ''} (the words say so)`); } }
    // 2. kitchen
    if (home && !OTHER_ROOM.test(head) && !(byId[sc.background]?.builder?.items || []).some((it) => it.k === 'kitchen') && !/kitchen/.test(`${sc.background || ''} ${sc.location || ''}`) && (beats.some((b) => b.type === 'action' && COOK.has(b.action)) || KITCHEN.test(head))) { if (putPlace(sc, 'kitchen')) log(`Scene ${si + 1}: in the kitchen (they cook)`); }
    // 3. outside the door
    if (AT_DOOR.test(head) && (home || isIndoor(sc)) ) { if (putPlace(sc, 'doorstep')) log(`Scene ${si + 1}: outside the front door`); out.push(sc); return; }
    const firstEnter = beats.findIndex((b) => b.type === 'action' && (b.action === 'enter' || b.action === 'door_open'));
    const isKnock = (b) => (b.type === 'action' && ['knock', 'doorbell'].includes(b.action)) || (b.type !== 'action' && b.char && b.char !== 'narrator' && CALL.test(txt(b)));
    const k0 = beats.findIndex(isKnock);
    if (k0 >= 0 && k0 <= 2 && (firstEnter < 0 || firstEnter > k0) && isIndoor(sc) && !sc.details?.noDoor) {
      let k1 = k0; while (k1 + 1 < beats.length && isKnock(beats[k1 + 1]) && beats[k1 + 1].char === beats[k0].char) k1++;
      const knocker = beats[k0].char; const prev = out[out.length - 1]; const together = new Set([knocker]); for (const b of beats.slice(0, k1 + 1)) if (b.char && b.char !== 'narrator') together.add(b.char);
      const later = new Set(beats.slice(k1 + 1).filter((b) => b.type === 'action' && b.action === 'enter').map((b) => b.char)); const opens = new Set(beats.slice(k1 + 1).filter((b) => b.action === 'door_open').map((b) => b.char));
      for (const id of sc.present || []) if (id !== 'narrator' && prev && !isIndoor(prev) && (prev.present || []).includes(id) && (prev.present || []).includes(knocker) && !later.has(id) && !opens.has(id)) together.add(id);
      const rest = beats.slice(k1 + 1); if (knocker && rest.some((b) => b.char)) {
        const A = { ...sc, beats: beats.slice(0, k1 + 1), present: [...together], summary: 'Outside the front door', seconds: 8, details: sc.details ? { ...sc.details, location: `${sc.details.location || ''} (outside the door)`.trim() } : undefined, light: undefined }; if (!A.details) delete A.details; delete A.light;
        if (putPlace(A, 'doorstep')) { const B = { ...sc, beats: [...[...together].filter((id) => !later.has(id)).map((id) => ({ type: 'action', action: 'enter', char: id })), ...rest] };
          B.present = [...new Set([...(sc.present || []), ...together])]; out.push(A, B); log(`Scene ${si + 1}: the knock happens outside the door, then they come in`); return; } } }
    out.push(sc);
  });
  story.scenes = out; return story;
}
