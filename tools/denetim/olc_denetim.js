// KalıpStüdyo Pro — ölçü denetimi (Adım 2)
// Kullanım: node tools/denetim/olc_denetim.js [grup=men] [html=kalip_studyosu.html] [json]
// Programın ürettiği kalıbı headless Chromium'da çalıştırır ve giysi ölçülerini (çevre, boy, kol, yaka, krok...)
// girilen vücut ölçüleriyle karşılaştırır. Tailwind/Lucide/Fonts ağdan alınmaz (yalnızca arayüz stili, hesabı etkilemez).
const { chromium } = require('playwright');
const path = require('path');
const grp = process.argv[2] || 'men';
const html = path.resolve(process.argv[3] || path.join(__dirname, '../../kalip_studyosu.html'));
const asJson = process.argv[4] === 'json';

(async () => {
  const b = await chromium.launch();
  const pg = await b.newPage();
  await pg.route(/cdn\.tailwindcss|unpkg|fonts\.g/, r => r.fulfill({ status: 200, contentType: 'text/javascript', body: 'window.lucide={createIcons(){}};' }));
  await pg.goto('file://' + html);
  await pg.waitForTimeout(500);
  const rows = await pg.evaluate((grp) => {
    const r1 = v => (v === undefined || v === null || Number.isNaN(v)) ? null : Math.round(v * 10) / 10;
    const widthAt = (p, y) => { const poly = getPiecePolygon(p); const xs = [];
      for (let i = 0; i < poly.length; i++) { const a = poly[i], c = poly[(i + 1) % poly.length];
        if ((a.y <= y && c.y > y) || (c.y <= y && a.y > y)) xs.push(a.x + (y - a.y) / (c.y - a.y) * (c.x - a.x)); }
      return xs.length >= 2 ? Math.max(...xs) - Math.min(...xs) : null; };
    const L = (p, i) => getEdgeLength(p, i);
    const S = (p, a) => (a || []).reduce((s, i) => s + L(p, i), 0);
    const out = [];
    updateSizeGroupUI(grp);
    const map = getActiveSizeMap();
    for (const fit of ['slim', 'regular', 'oversize']) {
      document.getElementById('style-fit').value = fit;
      for (const k of Object.keys(map)) {
        applySizePreset(parseInt(k));
        // ---------------- GÖMLEK ----------------
        document.getElementById('pattern-type').value = 'shirt'; renderModelOptions();
        let m = getMeasurements();
        let ps = buildPiecesFor('shirt', m); const g = id => ps.find(p => p.id === id);
        const yk = g('shirt_yoke'), bk = g('back_bodice'), fr = g('front_bodice'), sl = g('sleeve'), cs = g('collar_stand'), cf = g('shirt_cuff');
        const mt = fr.meta, yA = mt.armholeDepth + 1;
        const chestG = 2 * (widthAt(bk, yA) + widthAt(fr, yA));
        const hipY = mt.hipY;
        const hipG = 2 * (widthAt(bk, hipY) + widthAt(fr, hipY));
        const hemY = fr.nodes[fr.edges.hem].y - 1.5;
        const hemG = 2 * (widthAt(bk, hemY) + widthAt(fr, hemY));
        const armhole = L(yk, yk.edges.armhole) + L(bk, bk.edges.armhole) + L(fr, fr.edges.armhole);
        const cap = S(sl, sl.edges.cap);
        const slvW = sl.qa.sleeveW;
        const slvH = Math.max(...sl.nodes.map(n => n.y));
        const cuffLen = cf ? Math.max(...cf.nodes.map(n => n.x)) : null, cuffH = cf ? Math.max(...cf.nodes.map(n => n.y)) : null;
        const neckEase = cs ? 2 * (L(cs, 2) - 1.75) - m.neck : null; // yaka ayağı alt kenarı: 2*(yarım) − ön düğme payı
        const shoulderBack = L(yk, yk.edges.shoulder), shoulderFront = L(fr, fr.edges.shoulder);
        out.push({ model: 'shirt', fit, size: k, label: map[k].label,
          chest: m.bust, ease: m.ease,
          chestEase: r1(chestG - m.bust), hipEase: r1(hipG - m.hip), hemEase: r1(hemG - m.hip),
          armholeLen: r1(armhole), armholeDepth: r1(mt.armholeDepth), armholeDepthRatio: r1(mt.armholeDepth / m.bust * 100),
          capEase: r1(cap - armhole), capH: sl.qa.capH, sleeveW: r1(slvW), sleeveWEase: r1(slvW - m.bicep),
          sleeveCrownToCuff: r1(slvH), sleeveTotal: r1(slvH + (cuffH || 0)), sleeveInput: r1(m.fullSleeveLen),
          cuffLen: r1(cuffLen), cuffEase: r1(cuffLen !== null ? cuffLen - m.wrist : null),
          neckStandEase: r1(neckEase), shoulderInput: r1(m.shoulder), shoulderBack: r1(shoulderBack), shoulderFront: r1(shoulderFront),
          backLen: r1(bk.nodes[bk.edges.center].y + (-yk.y ? 0 : 0)), lengthInput: r1(m.length),
          hemY: r1(hemY) });
        // ---------------- PANTOLON ----------------
        document.getElementById('pattern-type').value = 'pants'; renderModelOptions();
        m = getMeasurements(); ps = buildPiecesFor('pants', m);
        const pf = ps.find(p => p.id === 'front_pants'), pb = ps.find(p => p.id === 'back_pants'), wb = ps.find(p => p.id === 'waistband');
        const fcrx = pf.nodes[0].x, bcrx = pb.nodes[pb.nodes.length - 1].x;
        const fHip = pf.nodes[2].x - fcrx, bHip = pb.nodes[2].x - bcrx;
        const pHipG = 2 * (fHip + bHip);
        const dartW = (pb.darts || []).reduce((a, d) => a + Math.hypot(d.p2.x - d.p1.x, d.p2.y - d.p1.y), 0);
        const waistG = 2 * (L(pf, 0) - (pf.pleatW || 0) + L(pb, 0) - dartW);
        const crotchDepth = pf.nodes[pf.edges.crotch[0]].y; // arka orta/ön ağ noktası (y)
        const wbH = wb ? Math.max(...wb.nodes.map(n => n.y)) / 2 : 0; // kemer katlı: bitmiş yükseklik = kesim yüksekliği / 2
        const hemF = L(pf, pf.edges.hem), hemB = L(pb, pb.edges.hem);
        const thighF = widthAt(pf, crotchDepth - 1), thighB = widthAt(pb, crotchDepth - 1); // tek bacak uyluk çevresi = ön + arka genişlik
        const crotchLen = S(pf, pf.edges.crotch) + S(pb, pb.edges.crotch);
        out.push({ model: 'pants', fit, size: k, label: map[k].label,
          hip: m.hip, waist: m.waist, ease: m.ease,
          hipEase: r1(pHipG - m.hip), waistEase: r1(waistG - m.waist),
          riseBody: r1(m.rise), riseTotal: r1(crotchDepth + wbH), riseEase: r1(crotchDepth + wbH - m.rise),
          outseamInput: r1(m.outseam), outseamTotal: r1(pf.nodes[pf.edges.hem].y + wbH), 
          inseam: r1(pf.nodes[pf.edges.hem].y - crotchDepth),
          thighGirth: r1(thighF + thighB), thighToHip: r1((thighF + thighB) / m.hip * 100),
          hemGirth: r1(hemF + hemB), crotchLen: r1(crotchLen), waistband: wb ? r1(wb.nodes[1].x - 4) : null,
          outseamFB: r1(S(pf, pf.edges.outseam) - S(pb, pb.edges.outseam)), inseamFB: r1(S(pf, pf.edges.inseam) - S(pb, pb.edges.inseam)) });
      }
    }
    return out;
  }, grp);
  await b.close();
  if (asJson) { console.log(JSON.stringify(rows)); return; }
  const fmt = (title, rs, cols) => {
    console.log('\n### ' + title);
    console.log('| fit | beden | ' + cols.join(' | ') + ' |');
    console.log('|---|---|' + cols.map(() => '---').join('|') + '|');
    rs.forEach(r => console.log(`| ${r.fit} | ${r.label} | ${cols.map(c => r[c]).join(' | ')} |`));
  };
  fmt('GÖMLEK (' + grp + ')', rows.filter(r => r.model === 'shirt'),
    ['chest', 'chestEase', 'hipEase', 'hemEase', 'armholeLen', 'armholeDepthRatio', 'capEase', 'sleeveWEase', 'sleeveTotal', 'sleeveInput', 'cuffEase', 'neckStandEase', 'shoulderInput', 'shoulderBack', 'shoulderFront']);
  fmt('PANTOLON (' + grp + ')', rows.filter(r => r.model === 'pants'),
    ['hip', 'waist', 'hipEase', 'waistEase', 'riseEase', 'outseamInput', 'outseamTotal', 'inseam', 'thighGirth', 'thighToHip', 'hemGirth', 'crotchLen', 'outseamFB', 'inseamFB']);
})();
