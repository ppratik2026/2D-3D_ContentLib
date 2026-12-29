// v1.80 🖐 Words → hands: the hands show what the words say, at the moment the word is spoken (all 2D styles; the 3D people use the simple ones).
// Switch: Life & motion → 🖐 Hands show the words (life.wordHands).
const RX = [ // order = who wins when two words are close; [kind, words]
  ['yes', /^(haa+n?|ji haan|ji|theek|thik|bilkul(?! nahi)|zaroor|sahi|yes|yeah|ok(ay)?|sure|of course|हाँ|हां|जी|ठीक|बिल्कुल(?! नहीं)|ज़रूर)(?=[\s,.!?।]|$)/i],
  ['dunno', /^(pata nahi|kya pata|kaise pata|malum nahi|shayad|no idea|don'?t know|not sure|पता नहीं|क्या पता|शायद)/i],
  ['small', /^(chh?ot[aiey]+(?! (bhai|bhaiya|behen|bahan|beta|beti|bahu))|thod[aiey]+|zara sa|nanh[aiey]+|small|tiny|little|छोट|थोड़|ज़रा सा|नन्ह)/i],
  ['big', /^(bad[aie]+(?! (bhai|bhaiya|behen|bahan|beta|beti|papa|bahu|log))|itn[aie]+ (bad|zya|saa?r)|bahut (bad|saa?r|zya)|dher saa?r|lamb[aie]|vishal|huge|big|so much|बड़[ािेी](?! (भाई|बहन|बेटा))|इतन[ािे] (बड़|सार|ज़्या)|बहुत (बड़|सार|ज़्या)|लंब)/i],
  ['stop', /^(ruk(o|iye|ja|jao)?|bas(?= ?(karo|kar|[,.!]|$))|khabardar|chup|stop|wait|रुक|बस(?= ?(करो|[,.!।]|$))|खबरदार|चुप)(?=[\s,.!?।]|ो|ि|$)/i],
  ['no', /^(nahi+n?|nhi|mat|kabhi nahi|bilkul nahi|no|never|don'?t|नहीं|मत)(?=[\s,.!?।]|$)/i],
  ['up', /^(upar|aasman|chhat|up there|above|sky|ऊपर|आसमान|छत)(?=[\s,.!?।]|$)/i],
  ['down', /^(ne+che|zameen|neeche|down|below|नीचे|ज़मीन)(?=[\s,.!?।]|$)/i],
  ['come', /^(idhar aa|yahan aa|aao|aaiye|aa ?jao|come here|come on|इधर आ|यहाँ आ|आओ|आइए|आ जाओ)/i],
  ['there', /^(wah(a|aa)n|vah(a|aa)n|udhar|us taraf|bahar|dekho wo|over there|there(?! (is|are|was|were))|outside|वहाँ|वहां|उधर|उस तरफ|बाहर)(?=[\s,.!?।]|$)/i],
  ['here', /^(yah(a|aa)n|idhar|is jagah|here|यहाँ|यहां|इधर)(?=[\s,.!?।]|$)/i],
  ['three', /^(teen(o|on)?|three|तीन|तीनों)(?=[\s,.!?।]|$)/i], ['two', /^(dono|donon|two|both|दोनों)(?=[\s,.!?।]|$)/i], ['one', /^(ek (baat|minute|min|baar|din|hi|second)|pehl[aie]|one (thing|minute|day)|first|एक (बात|मिनट|बार|दिन|ही)|पहल)/i],
  ['listen', /^(suno|suniye|dhyan se|yaad rakh|samjh[eo]|listen|remember|सुनो|सुनिए|ध्यान से|याद रख|समझ[ेो])/i],
  ['heart', /^(py(a|aa)r|dil|kasam|mohabbat|dhanyava?a?d|shukriya|maaf|love|heart|thank|sorry|प्यार|दिल|कसम|धन्यवाद|शुक्रिया|माफ़?)/i],
  ['good', /^(shabash|bahut (ach?ch?[haie]+|badhiya)|badhiya|mast|zabardast|perfect|well done|great|शाबाश|बहुत (अच्छ|बढ़िया)|बढ़िया|मस्त)/i],
  ['all', /^(sab(ko|ke|ka)?|sabhi|poor[aie]|har (koi|jagah|taraf)|everyone|everything|all|सब(को)?|सभी|पूर[ािेी]|हर)(?=[\s,.!?।]|$)/i],
  ['self', /^(main(e)?|mai|mujhe|mujhko|mer[aie]|hum(ne|ein)?|hamar[aie]|i|i'?m|me|my|myself|मैं(ने)?|मुझे|मेर[ािेी]|हम(ने|ें)?|हमार[ािेी])(?=[\s,.!?।]|$)/i],
  ['you', /^(tum(ne|he|hein)?|tu(ne|jhe)?|ter[aie]|tumhar[aie]|aap(ne|ko)?|aapk[aie]|you|your|तुम(ने|्हें)?|तू(ने)?|तुझे|तेर[ािेी]|तुम्हार[ािेी]|आप(ने|को)?|आपक[ािेी])(?=[\s,.!?।]|$)/i]];
const RANK = Object.fromEntries(RX.map(([n], i) => [n, i])); const memo = new WeakMap();
export function wordMoves(line) { const tx = String(line.hinglish || line.hindi || line.english || line.text || '').trim(); const key = tx + '|' + line.start + '|' + line.end; const c = memo.get(line); if (c && c.key === key) return c.out;
  const D = Math.max(0.4, line.end - line.start), ws = tx.split(/\s+/).filter(Boolean); const tot = ws.reduce((s, w) => s + w.length + 1, 0) || 1; let acc = 0; const L = [];
  ws.forEach((w, i) => { const rest = ws.slice(i, i + 4).join(' ').replace(/^["'“‘(]+/, ''); const hit = RX.find(([, r]) => r.test(rest)); if (hit) L.push({ kind: hit[0], at: (acc / tot) * D, len: ((w.length + 1) / tot) * D, r: RANK[hit[0]], polite: /^(aap|आप)/i.test(w) }); acc += w.length + 1; });
  if (/\?\s*$/.test(tx) && D > 0.9) L.push({ kind: 'ask', at: D * 0.66, len: D * 0.3, r: 2.5 });
  L.sort((x, y) => x.r - y.r); const out = []; const seen = new Set(); /* one clear movement at a time, with room between them; "main" and "tum" only once in a line */
  for (const m of L) { if (seen.has(m.kind)) continue; const a = m.at - 0.28, b = m.at + Math.max(0.55, m.len) + 0.45; if (out.some((o) => a < o.b + 0.1 && b > o.a - 0.1)) continue; seen.add(m.kind); out.push({ ...m, a, b }); }
  out.sort((x, y) => x.a - y.a); memo.set(line, { key, out }); return out; }
export function wordTalk(line, t) { if (!line) return null; const lt = t - line.start; for (const m of wordMoves(line)) { if (lt < m.a || lt > m.b) continue; const q = Math.min(1, (lt - m.a) / 0.26, (m.b - lt) / 0.34); return { kind: m.kind, polite: m.polite, word: true, k: q * q * (3 - 2 * q), d: lt - m.at }; } return null; }
// where the hands go for a word (from the near shoulder; B is for the far hand). dir −1 = the other person is on the left (front view)
export function wordPose(tk, P, front, dir, t) { const k = P.k, dS = P.shoulderF.x - P.shoulderB.x, sx = P.shoulderF.x; const one = (x, y, h) => (front && dir < 0 ? { B: { x: -dS - x * k, y: y * k }, hB: h } : { F: { x: x * k, y: y * k }, hF: h }); const both = (x, y, h, xb = x, yb = y) => ({ F: { x: x * k, y: y * k }, B: front ? { x: -dS - xb * k, y: yb * k } : { x: xb * k, y: yb * k }, hF: h, hB: h }); const d = Math.max(0, tk.d || 0), W = (f, a) => Math.sin(t * f) * a;
  switch (tk.kind) {
    case 'self': return { F: { x: (front ? 0.07 : 0.16) * k - sx, y: -0.24 * k }, hF: 'palm' };
    case 'heart': return front ? { F: { x: 0.07 * k - sx, y: -0.2 * k }, B: { x: -0.05 * k - sx, y: -0.25 * k }, hF: 'palm', hB: 'palm' } : { F: { x: 0.16 * k - sx, y: -0.22 * k }, hF: 'palm' };
    case 'you': return one(front ? 0.4 : 0.47, front ? 0.0 : -0.02, tk.polite ? 'palm' : 'point');
    case 'there': return one(front ? 0.5 : 0.56, 0.2 + W(5, 0.012), 'point');
    case 'here': case 'down': return one(front ? 0.24 : 0.32, -0.44 - Math.abs(W(7, 0.03)), 'point');
    case 'up': return one(front ? 0.2 : 0.22, 0.52 + W(5, 0.012), 'point');
    case 'big': { const g = 0.6 + 0.4 * Math.min(1, d / 0.35); return front ? both(0.36 * g, 0.06, 'palm') : { F: { x: 0.44 * k, y: 0.26 * g * k }, B: { x: 0.4 * k, y: -0.36 * g * k }, hF: 'palm', hB: 'palm' }; }
    case 'small': return one(front ? 0.2 : 0.36, 0.08, 'small');
    case 'no': return one((front ? 0.24 : 0.34) + W(11, 0.055), 0.1, 'stop');
    case 'stop': return one(front ? 0.32 : 0.46, 0.08, 'stop');
    case 'come': return one(front ? 0.34 : 0.44, -0.04 + Math.abs(W(6, 0.1)), 'palm');
    case 'one': case 'listen': return one(front ? 0.16 : 0.26, 0.2 + W(7, 0.02), 'point');
    case 'two': return one(front ? 0.18 : 0.28, 0.12, 'two'); case 'three': return one(front ? 0.18 : 0.28, 0.12, 'three');
    case 'good': return one(front ? 0.2 : 0.36, 0.0 + W(6, 0.012), 'thumb');
    case 'all': { const s = Math.min(1, d / 0.5); return front ? both(0.24 + 0.14 * s, -0.12, 'palm') : { F: { x: (0.3 + 0.2 * s) * k, y: (-0.1 + 0.08 * s) * k }, hF: 'palm' }; }
    case 'dunno': return { ...(front ? both(0.24, -0.02, 'palm') : both(0.34, -0.04, 'palm', 0.24, -0.1)), shrug: 1 };
    case 'ask': return front ? both(0.24, -0.12, 'palm') : both(0.4, -0.1, 'palm', 0.3, -0.2);
    default: return {}; } }
// 3D and old gestures know only three kinds
const OLD = { self: 'chest', heart: 'chest', you: 'point', there: 'point', here: 'point', up: 'point', ask: 'open', dunno: 'open', all: 'open', big: 'open' };
export function wordTalkOld(line, t) { const w = wordTalk(line, t); if (!w || !OLD[w.kind]) return null; return { kind: OLD[w.kind], k: w.k }; }
