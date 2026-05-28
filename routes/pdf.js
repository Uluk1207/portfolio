const express = require('express');
const path = require('path');
const { query } = require('../db');
const { authMiddleware } = require('../middleware/auth');
const router = express.Router();

let PDFDocument = null;
let fontsOk = false;
try {
  PDFDocument = require('pdfkit');
  const fs = require('fs');
  fontsOk = fs.existsSync(path.join(__dirname, '../fonts/DejaVuSans.ttf'));
} catch(e) {}

const ACCENT  = '#1D9E75';
const ACCENT2 = '#0F6E56';
const GRAY    = '#6b7280';
const LIGHT   = '#f3f4f6';
const DARK    = '#111827';
const WHITE   = '#ffffff';

const catMap  = { programming:'Программирование', framework:'Фреймворки', design:'Дизайн', database:'База данных', other:'Прочее', general:'Общее' };
const typeMap  = { course:'Курсовая работа', diploma:'Дипломная работа', lab:'Лабораторная', personal:'Личный проект', team:'Командный проект' };
const expMap   = { internship:'Стажировка', practice:'Практика', 'part-time':'Частичная занятость', volunteer:'Волонтёрство' };
const achMap   = { certificate:'Сертификат', diploma:'Диплом', award:'Награда', competition:'Конкурс/Олимпиада' };

router.get('/export', authMiddleware, (req, res) => {
  const uid = req.user.id;
  const profile      = query('SELECT * FROM profiles WHERE user_id=?', [uid])[0] || {};
  const education    = query('SELECT * FROM education WHERE user_id=?', [uid]);
  const skills       = query('SELECT * FROM skills WHERE user_id=?', [uid]);
  const projects     = query('SELECT * FROM projects WHERE user_id=?', [uid]);
  const achievements = query('SELECT * FROM achievements WHERE user_id=?', [uid]);
  const experience   = query('SELECT * FROM experience WHERE user_id=?', [uid]);

  if (!PDFDocument || !fontsOk) {
    return sendHtmlPage(res, { profile, education, skills, projects, achievements, experience });
  }

  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', 'attachment; filename="portfolio.pdf"');

  const doc = new PDFDocument({ margin: 0, size: 'A4', bufferPages: true });
  doc.pipe(res);

  const FONT = path.join(__dirname, '../fonts/DejaVuSans.ttf');
  const BOLD = path.join(__dirname, '../fonts/DejaVuSans-Bold.ttf');
  doc.registerFont('R', FONT);
  doc.registerFont('B', BOLD);

  const PW = doc.page.width;   // 595
  const PH = doc.page.height;  // 842
  const ML = 40;  // margin left
  const MR = 40;  // margin right
  const CW = PW - ML - MR;     // content width = 515

  const name  = (profile.full_name || 'Студент').trim();
  const edu0  = education[0] || {};

  // ══════════════════════════════════════════════════════
  // HEADER — зелёный блок
  // ══════════════════════════════════════════════════════
  const HDR_H = 130;
  doc.rect(0, 0, PW, HDR_H).fill(ACCENT);

  // Decorative circle
  doc.circle(PW - 30, -20, 90).fillOpacity(0.08).fill(WHITE);
  doc.circle(PW - 10, HDR_H + 10, 50).fillOpacity(0.06).fill(WHITE);
  doc.fillOpacity(1);

  // Avatar circle - show photo if available
  const AX = ML, AY = 22, AR = 40;
  const photoPath = profile.photo ? path.join(__dirname, '../public', profile.photo) : null;
  const fs = require('fs');
  if (photoPath && fs.existsSync(photoPath)) {
    doc.save();
    doc.circle(AX + AR, AY + AR, AR).clip();
    doc.image(photoPath, AX, AY, { width: AR * 2, height: AR * 2, cover: [AR * 2, AR * 2] });
    doc.restore();
  } else {
    doc.circle(AX + AR, AY + AR, AR).fill(ACCENT2);
    doc.font('B').fontSize(22).fillColor(WHITE)
       .text(initials(name), AX, AY + 22, { width: AR * 2, align: 'center' });
  }

  // Name & title
  const TX = ML + AR * 2 + 16;
  const TW = PW - TX - MR;
  doc.font('B').fontSize(20).fillColor(WHITE)
     .text(name, TX, 28, { width: TW });

  const specLine = [edu0.specialty, edu0.institution].filter(Boolean).join(' · ');
  if (specLine) {
    doc.font('R').fontSize(11).fillColor(WHITE).fillOpacity(0.88)
       .text(specLine, TX, 54, { width: TW });
  }

  // Contact chips
  const chips = [];
  if (profile.city)     chips.push('📍 ' + profile.city);
  if (profile.phone)    chips.push('📞 ' + profile.phone);
  if (profile.telegram) chips.push('✈ '  + profile.telegram);
  if (profile.github)   chips.push('⌥ '  + profile.github.replace('https://github.com/', 'github.com/'));
  if (profile.linkedin) chips.push('in ' + profile.linkedin.replace('https://linkedin.com/in/', 'linkedin/'));

  doc.fillOpacity(1);
  let chipX = TX;
  const chipY = 76;
  chips.forEach(chip => {
    const cw = doc.font('R').fontSize(9).widthOfString(chip) + 14;
    if (chipX + cw > PW - MR) return; // skip if no space
    doc.roundedRect(chipX, chipY, cw, 18, 9).fillOpacity(0.18).fill(WHITE);
    doc.fillOpacity(1).font('R').fontSize(9).fillColor(WHITE)
       .text(chip, chipX + 7, chipY + 4, { width: cw - 10, lineBreak: false });
    chipX += cw + 6;
  });
  doc.fillOpacity(1);

  // ══════════════════════════════════════════════════════
  // BODY — two columns
  // ══════════════════════════════════════════════════════
  const COL1_W = 185;  // left column
  const COL2_W = CW - COL1_W - 14; // right column
  const COL1_X = ML;
  const COL2_X = ML + COL1_W + 14;
  const BODY_Y = HDR_H + 20;

  // Left column background
  doc.rect(0, HDR_H, COL1_W + ML + 5, PH).fill('#f8faf9');

  let ly = BODY_Y; // left y
  let ry = BODY_Y; // right y

  // ── LEFT COLUMN ───────────────────────────────────────

  // Skills
  if (skills.length) {
    ly = leftSection(doc, 'НАВЫКИ', COL1_X, ly, COL1_W);
    // Group by category
    const grouped = {};
    skills.forEach(s => {
      const cat = catMap[s.category] || 'Прочее';
      if (!grouped[cat]) grouped[cat] = [];
      grouped[cat].push(s);
    });
    Object.entries(grouped).forEach(([cat, items]) => {
      chk(doc, ly, 14); 
      doc.font('B').fontSize(8).fillColor(GRAY).text(cat.toUpperCase(), COL1_X, ly, { width: COL1_W });
      ly += 11;
      items.forEach(s => {
        if (ly > PH - 60) { doc.addPage(); ly = 30; }
        doc.font('R').fontSize(9).fillColor(DARK).text(s.name || '', COL1_X, ly, { width: 120 });
        const bx = COL1_X, by = ly + 12, bw = COL1_W, bh = 5;
        doc.roundedRect(bx, by, bw, bh, 2).fill('#d1fae5');
        const fw = Math.max(6, Math.round(bw * Math.min(s.level || 50, 100) / 100));
        doc.roundedRect(bx, by, fw, bh, 2).fill(ACCENT);
        doc.font('R').fontSize(7).fillColor(GRAY).text((s.level || 50) + '%', bx + bw - 20, ly + 10);
        ly += 24;
      });
      ly += 4;
    });
    ly += 8;
  }

  // Education (left)
  if (education.length) {
    ly = leftSection(doc, 'ОБРАЗОВАНИЕ', COL1_X, ly, COL1_W);
    education.forEach(e => {
      if (ly > PH - 80) { doc.addPage(); ly = 30; }
      doc.font('B').fontSize(9).fillColor(DARK).text(e.institution || '', COL1_X, ly, { width: COL1_W });
      ly += 12;
      if (e.specialty) {
        doc.font('R').fontSize(8).fillColor(GRAY).text(e.specialty, COL1_X, ly, { width: COL1_W });
        ly += 11;
      }
      const yr = [e.course ? e.course + '-курс' : '', [e.year_start, e.year_end].filter(Boolean).join('–')].filter(Boolean).join(' · ');
      if (yr) {
        doc.font('R').fontSize(8).fillColor(GRAY).text(yr, COL1_X, ly, { width: COL1_W });
        ly += 11;
      }
      ly += 6;
    });
    ly += 4;
  }

  // Contacts (left bottom)
  const extraContacts = [];
  if (profile.github)   extraContacts.push(['GitHub',   profile.github]);
  if (profile.linkedin) extraContacts.push(['LinkedIn', profile.linkedin]);
  if (profile.email)    extraContacts.push(['Email',    profile.email]);
  if (extraContacts.length) {
    ly = leftSection(doc, 'КОНТАКТЫ', COL1_X, ly, COL1_W);
    extraContacts.forEach(([label, val]) => {
      doc.font('B').fontSize(8).fillColor(DARK).text(label + ':', COL1_X, ly, { width: COL1_W });
      ly += 11;
      doc.font('R').fontSize(7).fillColor(ACCENT).text(val, COL1_X, ly, { width: COL1_W, lineBreak: false });
      ly += 13;
    });
  }

  // ── RIGHT COLUMN ──────────────────────────────────────

  // About
  if (profile.bio) {
    ry = rightSection(doc, 'О СЕБЕ', COL2_X, ry, COL2_W);
    const bioLines = doc.font('R').fontSize(10).heightOfString(profile.bio, { width: COL2_W });
    doc.font('R').fontSize(10).fillColor('#374151').text(profile.bio, COL2_X, ry, { width: COL2_W, lineGap: 2 });
    ry += bioLines + 14;
  }

  // Experience
  if (experience.length) {
    ry = rightSection(doc, 'ПРАКТИКА И ОПЫТ', COL2_X, ry, COL2_W);
    experience.forEach(e => {
      if (ry > PH - 90) { doc.addPage(); ry = 30; }
      // Timeline dot
      doc.circle(COL2_X + 4, ry + 5, 4).fill(ACCENT);
      doc.rect(COL2_X + 3, ry + 9, 2, 30).fill('#d1fae5');

      const ix = COL2_X + 16;
      const iw = COL2_W - 16;
      doc.font('B').fontSize(10).fillColor(DARK).text((e.position || '') + ' — ' + (e.company || ''), ix, ry, { width: iw });
      ry += 13;
      const meta = [(expMap[e.type] || e.type || ''), [e.date_start, e.date_end || 'н.в.'].filter(Boolean).join(' – ')].filter(Boolean).join('  ·  ');
      doc.font('R').fontSize(8).fillColor(GRAY).text(meta, ix, ry, { width: iw });
      ry += 11;
      if (e.description) {
        doc.font('R').fontSize(9).fillColor('#374151').text(e.description, ix, ry, { width: iw, lineGap: 1 });
        ry += doc.font('R').fontSize(9).heightOfString(e.description, { width: iw }) + 4;
      }
      ry += 10;
    });
    ry += 4;
  }

  // Projects
  if (projects.length) {
    ry = rightSection(doc, 'ПРОЕКТЫ', COL2_X, ry, COL2_W);
    projects.forEach(p => {
      if (ry > PH - 100) { doc.addPage(); ry = 30; }
      // Card background
      const cardH = estimateProjectH(doc, p, COL2_W);
      doc.roundedRect(COL2_X, ry, COL2_W, cardH, 6).fill('#f0fdf4');
      const px = COL2_X + 10, pw2 = COL2_W - 20;
      let cy = ry + 8;

      // Type badge
      const badge = typeMap[p.type] || p.type || '';
      const bw2 = doc.font('R').fontSize(7).widthOfString(badge) + 10;
      doc.roundedRect(px, cy, bw2, 13, 6).fill('#d1fae5');
      doc.font('R').fontSize(7).fillColor(ACCENT2).text(badge, px + 5, cy + 3, { lineBreak: false });
      cy += 17;

      doc.font('B').fontSize(10).fillColor(DARK).text(p.title || '', px, cy, { width: pw2 });
      cy += 13;
      if (p.description) {
        doc.font('R').fontSize(9).fillColor(GRAY).text(p.description, px, cy, { width: pw2, lineGap: 1 });
        cy += doc.font('R').fontSize(9).heightOfString(p.description, { width: pw2 }) + 4;
      }
      if (p.technologies) {
        doc.font('B').fontSize(8).fillColor(ACCENT2).text('Технологии: ', px, cy, { continued: true });
        doc.font('R').fontSize(8).fillColor(DARK).text(p.technologies, { lineBreak: false });
        cy += 11;
      }
      if (p.url) {
        doc.font('R').fontSize(7).fillColor(ACCENT).text(p.url, px, cy, { width: pw2 });
        cy += 10;
      }
      ry += cardH + 8;
    });
    ry += 4;
  }

  // Achievements
  if (achievements.length) {
    ry = rightSection(doc, 'ДОСТИЖЕНИЯ И СЕРТИФИКАТЫ', COL2_X, ry, COL2_W);
    achievements.forEach(a => {
      if (ry > PH - 70) { doc.addPage(); ry = 30; }
      const icon = { certificate:'◆', diploma:'★', award:'✦', competition:'▲' }[a.type] || '●';
      doc.font('B').fontSize(11).fillColor(ACCENT).text(icon, COL2_X, ry, { continued: true });
      doc.font('B').fontSize(9).fillColor(DARK).text('  ' + (a.title || ''), { width: COL2_W - 14 });
      ry += 12;
      const sub = [(achMap[a.type] || ''), a.date || ''].filter(Boolean).join('  ·  ');
      if (sub) {
        doc.font('R').fontSize(8).fillColor(GRAY).text(sub, COL2_X + 14, ry, { width: COL2_W - 14 });
        ry += 10;
      }
      if (a.description) {
        doc.font('R').fontSize(8).fillColor('#374151').text(a.description, COL2_X + 14, ry, { width: COL2_W - 14 });
        ry += doc.font('R').fontSize(8).heightOfString(a.description, { width: COL2_W - 14 }) + 4;
      }
      ry += 6;
    });
  }

  // ── FOOTER on every page ──────────────────────────────
  const total = doc.bufferedPageRange().count;
  for (let i = 0; i < total; i++) {
    doc.switchToPage(i);
    doc.rect(0, PH - 22, PW, 22).fill(ACCENT);
    doc.font('R').fontSize(8).fillColor(WHITE)
       .text('PortfolioHub  ·  ' + name + '  ·  ' + (i + 1) + ' / ' + total,
             0, PH - 15, { width: PW, align: 'center' });
  }

  doc.end();
});

// ── Helpers ───────────────────────────────────────────────────────────────────
function initials(name) {
  return name.split(' ').slice(0, 2).map(w => w[0] || '').join('').toUpperCase() || '??';
}
function leftSection(doc, title, x, y, w) {
  doc.font('B').fontSize(8).fillColor(ACCENT)
     .text(title, x, y, { width: w, characterSpacing: 0.5 });
  y += 11;
  doc.moveTo(x, y).lineTo(x + w, y).strokeColor(ACCENT).lineWidth(0.8).stroke();
  return y + 8;
}
function rightSection(doc, title, x, y, w) {
  doc.font('B').fontSize(10).fillColor(ACCENT)
     .text(title, x, y, { width: w, characterSpacing: 0.3 });
  y += 13;
  doc.moveTo(x, y).lineTo(x + 50, y).strokeColor(ACCENT).lineWidth(2).stroke();
  return y + 10;
}
function chk(doc, y, needed) {
  // placeholder — page breaks handled inline
}
function estimateProjectH(doc, p, w) {
  let h = 38; // badge + title
  if (p.description) h += doc.font('R').fontSize(9).heightOfString(p.description, { width: w - 20 }) + 6;
  if (p.technologies) h += 13;
  if (p.url) h += 12;
  return h + 10;
}

// ── HTML fallback ─────────────────────────────────────────────────────────────
function sendHtmlPage(res, { profile, education, skills, projects, achievements, experience }) {
  const n = v => (v || '').toString().replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
  const name = n(profile.full_name) || 'Студент';
  const edu0 = education[0] || {};
  const chips = [profile.city&&('📍 '+n(profile.city)), profile.phone&&('📞 '+n(profile.phone)), profile.telegram&&('✈ '+n(profile.telegram)), profile.github&&n(profile.github)].filter(Boolean).join(' &nbsp;|&nbsp; ');

  const html = `<!DOCTYPE html><html lang="ru"><head><meta charset="UTF-8"><title>Портфолио — ${name}</title>
<style>
*{margin:0;padding:0;box-sizing:border-box}
body{font-family:Arial,sans-serif;font-size:13px;color:#111827;background:#fff;display:flex;flex-direction:column;min-height:100vh}
.hdr{background:#1D9E75;color:#fff;padding:28px 36px 22px;display:flex;align-items:center;gap:20px}
.av{width:72px;height:72px;border-radius:50%;background:#0F6E56;display:flex;align-items:center;justify-content:center;font-size:24px;font-weight:700;color:#fff;flex-shrink:0}
.hdr-info h1{font-size:20px;margin-bottom:4px}
.hdr-info .spec{font-size:11px;opacity:.85;margin-bottom:8px}
.chips{display:flex;flex-wrap:wrap;gap:6px}
.chip{background:rgba(255,255,255,.18);border-radius:12px;padding:3px 10px;font-size:10px}
.layout{display:flex;flex:1}
.left{width:220px;flex-shrink:0;background:#f8faf9;padding:20px 18px;border-right:1px solid #e5e7eb}
.right{flex:1;padding:20px 28px}
.sec-l{font-size:9px;font-weight:700;color:#1D9E75;letter-spacing:.6px;border-bottom:1px solid #1D9E75;padding-bottom:3px;margin:0 0 10px}
.sec-r{font-size:13px;font-weight:700;color:#1D9E75;border-bottom:2px solid #1D9E75;display:inline-block;padding-bottom:2px;margin-bottom:12px}
.block{margin-bottom:20px}
.item{margin-bottom:10px;line-height:1.5}
.gray{color:#6b7280;font-size:11px}
.sk{display:flex;align-items:center;gap:8px;margin-bottom:8px}
.sk-n{width:100%;font-size:10px;margin-bottom:3px}
.sk-bg{flex:1;height:6px;background:#d1fae5;border-radius:3px;overflow:hidden}
.sk-f{height:100%;background:#1D9E75;border-radius:3px}
.sk-p{font-size:9px;color:#6b7280;white-space:nowrap}
.proj-card{background:#f0fdf4;border-radius:8px;padding:12px;margin-bottom:10px}
.badge{background:#d1fae5;color:#0F6E56;border-radius:10px;padding:2px 8px;font-size:9px;margin-bottom:6px;display:inline-block}
.tech{color:#1D9E75;font-size:10px}
.ach-item{display:flex;gap:10px;margin-bottom:8px}
.ach-dot{color:#1D9E75;font-size:14px;line-height:1.2}
.pbtn{position:fixed;bottom:20px;right:20px;background:#1D9E75;color:#fff;border:none;padding:12px 24px;border-radius:8px;font-size:13px;cursor:pointer;box-shadow:0 3px 12px rgba(0,0,0,.2)}
@media print{.pbtn{display:none}.layout{display:flex}.left{-webkit-print-color-adjust:exact;print-color-adjust:exact}}
</style></head><body>
<div class="hdr">
  <div class="av">${initHtml(name)}</div>
  <div class="hdr-info">
    <h1>${name}</h1>
    <div class="spec">${n(edu0.specialty)}${edu0.institution?' · '+n(edu0.institution):''}</div>
    <div class="chips">${chips.split('&nbsp;|&nbsp;').map(c=>'<span class="chip">'+c+'</span>').join('')}</div>
  </div>
</div>
<div class="layout">
<div class="left">
  ${skills.length?`<div class="block"><div class="sec-l">НАВЫКИ</div>${skills.map(s=>`<div><div class="sk-n">${n(s.name)} <span style="float:right;color:#6b7280;font-size:9px">${s.level||50}%</span></div><div class="sk-bg"><div class="sk-f" style="width:${s.level||50}%"></div></div></div>`).join('<br style="margin:4px">')}</div>`:''}
  ${education.length?`<div class="block"><div class="sec-l">ОБРАЗОВАНИЕ</div>${education.map(e=>`<div class="item"><b style="font-size:10px">${n(e.institution)}</b><div class="gray">${n(e.specialty)}</div><div class="gray">${e.course?e.course+'-курс · ':''} ${e.year_start||''}–${e.year_end||''}</div></div>`).join('')}</div>`:''}
</div>
<div class="right">
  ${profile.bio?`<div class="block"><div class="sec-r">О СЕБЕ</div><p style="color:#374151;line-height:1.6">${n(profile.bio)}</p></div>`:''}
  ${experience.length?`<div class="block"><div class="sec-r">ПРАКТИКА И ОПЫТ</div>${experience.map(e=>`<div class="item"><b>${n(e.position)} — ${n(e.company)}</b><div class="gray">${n(expMap[e.type]||e.type)} · ${n(e.date_start)} – ${n(e.date_end||'н.в.')}</div>${e.description?'<div style="color:#374151;font-size:11px;margin-top:3px">'+n(e.description)+'</div>':''}</div>`).join('')}</div>`:''}
  ${projects.length?`<div class="block"><div class="sec-r">ПРОЕКТЫ</div>${projects.map(p=>`<div class="proj-card"><span class="badge">${n(typeMap[p.type]||p.type)}</span><div><b>${n(p.title)}</b></div>${p.description?'<div class="gray" style="margin:4px 0">'+n(p.description)+'</div>':''} ${p.technologies?'<div class="tech">🛠 '+n(p.technologies)+'</div>':''} ${p.url?'<div style="font-size:10px;color:#1D9E75">'+n(p.url)+'</div>':''}</div>`).join('')}</div>`:''}
  ${achievements.length?`<div class="block"><div class="sec-r">ДОСТИЖЕНИЯ</div>${achievements.map(a=>`<div class="ach-item"><div class="ach-dot">◆</div><div><b style="font-size:12px">${n(a.title)}</b><div class="gray">${n(achMap[a.type]||a.type)}${a.date?' · '+n(a.date):''}</div>${a.description?'<div style="font-size:11px;color:#374151">'+n(a.description)+'</div>':''}</div></div>`).join('')}</div>`:''}
</div>
</div>
<button class="pbtn" onclick="window.print()">🖨️ Сохранить PDF</button>
</body></html>`;

  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.send(html);
}

function initHtml(name) {
  return (name||'??').split(' ').slice(0,2).map(w=>w[0]||'').join('').toUpperCase()||'??';
}

const catMap2  = catMap;
const typeMap2 = typeMap;
const expMap2  = expMap;
const achMap2  = achMap;

module.exports = router;
