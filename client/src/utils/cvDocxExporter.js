/**
 * Клієнтський генератор валідного Word-документа (.docx / OOXML) для CV та 4-сторінкового звіту
 * Працює повністю без зовнішніх залежностей:
 * - Стор. 1–2: Повне одноколонкове CV (з фото, якщо додано, та жирними ключовими словами під вакансію)
 * - Стор. 3: Офіційне підтвердження скілів SkyPrep із кодами верифікації SKY-XXXX-XXXX
 * - Стор. 4: Журнал останніх 3 співбесід / тренувань
 */

function escapeXml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/**
 * Розбиває текст на сегменти { text, bold } для жирного виділення ключових слів під вакансію
 */
export function splitTextWithBoldKeywords(text, keywords = []) {
  const raw = String(text ?? '');
  if (!raw) return [];
  const cleaned = [...new Set((keywords || []).map((k) => String(k || '').trim()).filter((k) => k.length >= 2))]
    .sort((a, b) => b.length - a.length)
    .slice(0, 30);

  if (cleaned.length === 0) return [{ text: raw, bold: false }];

  const escaped = cleaned.map((k) => k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  const regex = new RegExp(`(${escaped.join('|')})`, 'gi');
  const parts = raw.split(regex);
  return parts
    .filter((p) => p.length > 0)
    .map((part) => ({
      text: part,
      bold: cleaned.some((k) => k.toLowerCase() === part.toLowerCase())
    }));
}

/**
 * Нормалізує назву Hard Skill: завжди починається з великої літери (порада рекрутерів)
 */
export function normalizeSkillCapitalization(name) {
  const clean = String(name || '').trim();
  if (!clean) return '';
  return clean.charAt(0).toUpperCase() + clean.slice(1);
}

/**
 * Форматує URL для охайного текстового відображення у PDF та Word (без зайвого https://www.)
 */
export function formatDisplayUrl(url) {
  const raw = String(url || '').trim();
  if (!raw) return '';
  return raw.replace(/^https?:\/\/(www\.)?/i, '').replace(/\/+$/, '');
}

// ============================================================================
// Мінімалістичний спеціфікаційний ZIP-пакувальник (STORE / method 0 + CRC32)
// ============================================================================
const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(bytes) {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    crc = CRC_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function encodeUtf8(str) {
  return new TextEncoder().encode(str);
}

function buildZipBuffer(entries) {
  const localParts = [];
  const centralParts = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBytes = encodeUtf8(entry.name);
    const dataBytes = entry.data instanceof Uint8Array ? entry.data : encodeUtf8(entry.data);
    const crc = crc32(dataBytes);
    const size = dataBytes.length;

    const localHeader = new ArrayBuffer(30 + nameBytes.length);
    const lv = new DataView(localHeader);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(6, 0x0800, true); // UTF-8 filename flag
    lv.setUint16(8, 0, true); // STORE
    lv.setUint16(10, 0, true);
    lv.setUint16(12, 0x5421, true);
    lv.setUint32(14, crc, true);
    lv.setUint32(18, size, true);
    lv.setUint32(22, size, true);
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true);
    new Uint8Array(localHeader, 30).set(nameBytes);

    localParts.push(new Uint8Array(localHeader), dataBytes);

    const centralHeader = new ArrayBuffer(46 + nameBytes.length);
    const cv = new DataView(centralHeader);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true);
    cv.setUint16(10, 0, true);
    cv.setUint16(12, 0, true);
    cv.setUint16(14, 0x5421, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, size, true);
    cv.setUint32(24, size, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, 0, true);
    cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true);
    cv.setUint16(36, 0, true);
    cv.setUint32(38, 0, true);
    cv.setUint32(42, offset, true);
    new Uint8Array(centralHeader, 46).set(nameBytes);

    centralParts.push(new Uint8Array(centralHeader));
    offset += localHeader.byteLength + size;
  }

  const centralSize = centralParts.reduce((s, p) => s + p.byteLength, 0);
  const eocd = new ArrayBuffer(22);
  const ev = new DataView(eocd);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);
  ev.setUint16(20, 0, true);

  const totalSize = offset + centralSize + 22;
  const output = new Uint8Array(totalSize);
  let pos = 0;
  for (const part of [...localParts, ...centralParts, new Uint8Array(eocd)]) {
    output.set(part, pos);
    pos += part.byteLength;
  }
  return output;
}

// ============================================================================
// Хелпери побудови WordprocessingML (<w:p>, <w:r>, таблиці, фото, page breaks)
// ============================================================================
function wRun(text, { bold = false, italic = false, size = 21, color = '1E293B' } = {}) {
  const rPr = [
    `<w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Calibri"/>`,
    bold ? '<w:b/>' : '',
    italic ? '<w:i/>' : '',
    `<w:color w:val="${color}"/>`,
    `<w:sz w:val="${size}"/>`,
    `<w:szCs w:val="${size}"/>`
  ].join('');
  return `<w:r><w:rPr>${rPr}</w:rPr><w:t xml:space="preserve">${escapeXml(text)}</w:t></w:r>`;
}

function wParagraph(
  runsXml,
  { spaceBefore = 50, spaceAfter = 120, line = 340, bottomBorder = false, keepNext = false, keepLines = true } = {}
) {
  const borderXml = bottomBorder
    ? `<w:pBdr><w:bottom w:val="single" w:sz="8" w:space="5" w:color="0284C7"/></w:pBdr>`
    : '';
  const keepNextXml = keepNext ? '<w:keepNext/>' : '';
  const keepLinesXml = keepLines ? '<w:keepLines/>' : '';
  return `<w:p><w:pPr>${keepNextXml}${keepLinesXml}${borderXml}<w:spacing w:before="${spaceBefore}" w:after="${spaceAfter}" w:line="${line}" w:lineRule="auto"/></w:pPr>${runsXml}</w:p>`;
}

function wSectionTitle(title) {
  return wParagraph(
    wRun(title.toUpperCase(), { bold: true, size: 23, color: '0369A1' }),
    { spaceBefore: 240, spaceAfter: 100, bottomBorder: true, keepNext: true, keepLines: true }
  );
}

function wKeywordParagraph(text, keywords, opts = {}) {
  const parts = splitTextWithBoldKeywords(text, keywords);
  const runs = parts.map((p) =>
    wRun(p.text, {
      bold: p.bold || Boolean(opts.bold),
      italic: Boolean(opts.italic),
      size: opts.size || 21,
      color: opts.color || '1E293B'
    })
  );
  return wParagraph(runs.join(''), {
    spaceBefore: opts.spaceBefore ?? 30,
    spaceAfter: opts.spaceAfter ?? 110,
    line: opts.line ?? 340,
    keepNext: Boolean(opts.keepNext),
    keepLines: true
  });
}

function wBullet(text, keywords, { keepNext = false } = {}) {
  const parts = splitTextWithBoldKeywords(text, keywords);
  const runs = [
    wRun('•  ', { bold: true, size: 21, color: '0284C7' }),
    ...parts.map((p) => wRun(p.text, { bold: p.bold, size: 21, color: '1E293B' }))
  ];
  const keepNextXml = keepNext ? '<w:keepNext/>' : '';
  return `<w:p><w:pPr>${keepNextXml}<w:keepLines/><w:ind w:left="340" w:hanging="180"/><w:spacing w:before="25" w:after="85" w:line="340" w:lineRule="auto"/></w:pPr>${runs.join('')}</w:p>`;
}

function wPageBreak() {
  return `<w:p><w:r><w:br w:type="page"/></w:r></w:p>`;
}

function parseDataUrlImage(dataUrl) {
  if (!dataUrl || typeof dataUrl !== 'string') return null;
  const match = dataUrl.match(/^data:image\/(png|jpeg|jpg);base64,(.+)$/i);
  if (!match) return null;
  const ext = match[1].toLowerCase() === 'png' ? 'png' : 'jpeg';
  const binStr =
    typeof atob === 'function'
      ? atob(match[2])
      : Buffer.from(match[2], 'base64').toString('binary');
  const bytes = new Uint8Array(binStr.length);
  for (let i = 0; i < binStr.length; i++) bytes[i] = binStr.charCodeAt(i);
  return { ext, bytes };
}

function wPhotoParagraph(rId) {
  // 132px x 132px (~1275000 EMU — на 50% більше фото)
  const cx = 1275000;
  const cy = 1275000;
  return `<w:p><w:pPr><w:spacing w:before="0" w:after="100"/></w:pPr><w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"><wp:extent cx="${cx}" cy="${cy}"/><wp:docPr id="1" name="Candidate Photo"/><a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="1" name="photo"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${rId}" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>`;
}

export const DEFAULT_CV_SECTION_ORDER = [
  'summary',
  'hardSkills',
  'experience',
  'petProjects',
  'education',
  'languages',
  'publications',
  'achievements',
  'volunteering',
  'softSkills'
];

/**
 * Оцінює приблизну висоту секції CV в умовних одиницях сторінки A4 (100 = 1 повна сторінка)
 */
function estimateSectionHeightUnits(key, cvState) {
  switch (key) {
    case 'summary':
      return String(cvState.summary || '').trim()
        ? 10 + Math.ceil(String(cvState.summary || '').length / 95) * 3.8
        : 0;
    case 'hardSkills':
      return (cvState.includedHardSkills || []).length > 0
        ? 9 + Math.ceil((cvState.includedHardSkills || []).join(' • ').length / 85) * 3.8
        : 0;
    case 'experience': {
      const items = (cvState.experienceItems || []).filter((e) => e.enabled !== false);
      if (items.length === 0) return 0;
      return (
        8 +
        items.reduce((sum, item) => {
          const bullets = Array.isArray(item.bullets)
            ? item.bullets
            : String(item.bulletsText || '')
                .split('\n')
                .filter((l) => l.trim());
          return sum + 10 + bullets.length * 5.2 + (item.techStack ? 5 : 0);
        }, 0)
      );
    }
    case 'petProjects': {
      const items = (cvState.petProjects || []).filter((p) => p.enabled !== false && p.title?.trim());
      if (items.length === 0) return 0;
      return (
        8 +
        items.reduce(
          (sum, p) =>
            sum + 10 + Math.ceil(String(p.description || '').length / 95) * 3.8 + (p.techStack ? 4.5 : 0) + (p.repoUrl ? 3.5 : 0) + (p.demoUrl ? 3.5 : 0),
          0
        )
      );
    }
    case 'education': {
      const items = (cvState.educationItems || []).filter((e) => e.enabled !== false && e.text?.trim());
      return items.length > 0 ? 8 + items.length * 5.2 : 0;
    }
    case 'languages': {
      const items = (cvState.languages || []).filter((l) => l.enabled !== false && l.name?.trim());
      return items.length > 0 ? 11 : 0;
    }
    case 'publications': {
      const items = (cvState.publications || []).filter((p) => p.enabled !== false && p.title?.trim());
      return items.length > 0 ? 8 + items.length * 5.5 : 0;
    }
    case 'achievements': {
      const items = (cvState.achievements || []).filter((a) => a.enabled !== false && a.text?.trim());
      return items.length > 0 ? 8 + items.length * 5 : 0;
    }
    case 'volunteering': {
      const items = (cvState.volunteering || []).filter((v) => v.enabled !== false && v.text?.trim());
      return items.length > 0 ? 8 + items.length * 5 : 0;
    }
    case 'softSkills': {
      const items = (cvState.softSkills || []).filter((s) => s.enabled !== false && s.name?.trim());
      return items.length > 0 ? 8 + items.length * 5.2 : 0;
    }
    default:
      return 12;
  }
}

/**
 * Алгоритм First-Fit компоновки секцій CV на сторінки A4:
 * Якщо наступний блок завеликий для залишку сторінки — підтягує наступний компактний блок,
 * який влазить у вільне місце, щоб не залишати пів сторінки порожніми!
 */
export function computeSmartCvSectionOrder(cvState, autoPack = true) {
  if (!autoPack) return DEFAULT_CV_SECTION_ORDER;

  const fixedTop = ['summary', 'hardSkills'];
  const headerUnits = cvState.photoDataUrl ? 26 : 19;
  let remainingOnPage = 100 - headerUnits;

  const ordered = [];
  for (const key of fixedTop) {
    ordered.push(key);
    if (cvState.sections?.[key]) {
      remainingOnPage -= estimateSectionHeightUnits(key, cvState);
    }
  }

  const queue = DEFAULT_CV_SECTION_ORDER.filter((k) => !fixedTop.includes(k));
  const used = new Set();

  while (used.size < queue.length) {
    const nextIdx = queue.findIndex((k) => !used.has(k));
    if (nextIdx === -1) break;
    const key = queue[nextIdx];

    const h = cvState.sections?.[key] ? estimateSectionHeightUnits(key, cvState) : 0;
    if (h <= 0) {
      used.add(key);
      ordered.push(key);
      continue;
    }

    if (h <= remainingOnPage || remainingOnPage >= 82) {
      used.add(key);
      ordered.push(key);
      remainingOnPage = Math.max(0, remainingOnPage - h);
      if (remainingOnPage < 12) remainingOnPage = 100;
    } else {
      // Блок завеликий для залишку сторінки — шукаємо наступний непустий компактний блок, який влазить у вільний простір!
      const fitKey = queue.find((candidate) => {
        if (used.has(candidate) || candidate === key || !cvState.sections?.[candidate]) return false;
        const candH = estimateSectionHeightUnits(candidate, cvState);
        return candH > 0 && candH <= remainingOnPage;
      });
      if (fitKey) {
        used.add(fitKey);
        ordered.push(fitKey);
        remainingOnPage -= estimateSectionHeightUnits(fitKey, cvState);
      } else {
        // Жоден компактний блок не вліз — переходимо на нову сторінку й малюємо великий блок
        remainingOnPage = 100;
        used.add(key);
        ordered.push(key);
        remainingOnPage = Math.max(0, remainingOnPage - (h % 100 || h));
      }
    }
  }

  return ordered;
}

/**
 * Збирає Uint8Array готового .docx-файлу (4-сторінкова структура CV + Сертифікат + Останні 3 співбесіди)
 */
export function buildCvDocxBytes({
  cvState,
  keywords = [],
  userSkills = [],
  lastThreeInterviews = [],
  skillNameById = new Map(),
  modeLabelMap = {}
}) {
  const blocks = [];
  const imageParsed = parseDataUrlImage(cvState.photoDataUrl);

  // ================= СТОРІНКИ 1–2: ПОВНЕ ОДНОКОЛОНКОВЕ CV =================
  if (imageParsed) {
    blocks.push(wPhotoParagraph('rIdPhoto'));
  }

  blocks.push(
    wParagraph(wRun(cvState.fullName || 'Candidate', { bold: true, size: 34, color: '0F172A' }), {
      spaceBefore: 0,
      spaceAfter: 50
    })
  );

  if (cvState.headline) {
    blocks.push(
      wParagraph(wRun(cvState.headline, { bold: true, size: 24, color: '0284C7' }), {
        spaceBefore: 0,
        spaceAfter: 70
      })
    );
  }

  const contactItems = [
    cvState.location ? cvState.location : '',
    cvState.email ? `Email: ${cvState.email}` : '',
    cvState.phoneOrTelegram ? `Contact: ${cvState.phoneOrTelegram}` : '',
    cvState.workFormat ? cvState.workFormat : ''
  ].filter(Boolean);

  if (contactItems.length > 0) {
    blocks.push(
      wParagraph(wRun(contactItems.join('   |   '), { size: 19, color: '475569' }), {
        spaceBefore: 0,
        spaceAfter: 50
      })
    );
  }

  const linkItems = [
    cvState.githubUrl ? `GitHub: ${formatDisplayUrl(cvState.githubUrl)}` : '',
    cvState.linkedinUrl ? `LinkedIn: ${formatDisplayUrl(cvState.linkedinUrl)}` : '',
    cvState.portfolioUrl ? `Portfolio: ${formatDisplayUrl(cvState.portfolioUrl)}` : ''
  ].filter(Boolean);

  if (linkItems.length > 0) {
    blocks.push(
      wParagraph(wRun(linkItems.join('   |   '), { size: 19, color: '0369A1' }), {
        spaceBefore: 0,
        spaceAfter: 140
      })
    );
  }

  const appendSection = {
    summary: () => {
      if (cvState.sections.summary && cvState.summary) {
        blocks.push(wSectionTitle('Summary'));
        blocks.push(wKeywordParagraph(cvState.summary, keywords, { spaceAfter: 120 }));
      }
    },
    hardSkills: () => {
      if (cvState.sections.hardSkills && (cvState.includedHardSkills || []).length > 0) {
        blocks.push(wSectionTitle('Hard Skills'));
        const formattedSkills = cvState.includedHardSkills
          .map((s) => normalizeSkillCapitalization(s))
          .filter(Boolean)
          .join('  •  ');
        blocks.push(wKeywordParagraph(formattedSkills, keywords, { spaceAfter: 120 }));
      }
    },
    experience: () => {
      const enabledExp = (cvState.experienceItems || []).filter((item) => item.enabled !== false);
      if (cvState.sections.experience && enabledExp.length > 0) {
        blocks.push(wSectionTitle('Experience & Projects'));
        for (const exp of enabledExp) {
          const cleanBullets = (exp.bullets || []).filter((b) => String(b || '').trim());
          blocks.push(
            wParagraph(
              wRun(exp.roleTitle || 'Project / Role', { bold: true, size: 22, color: '0F172A' }) +
                (exp.period ? wRun(`   (${exp.period})`, { italic: true, size: 20, color: '64748B' }) : ''),
              { spaceBefore: 180, spaceAfter: 65, keepNext: cleanBullets.length > 0 || Boolean(exp.techStack) }
            )
          );
          cleanBullets.forEach((b, bIdx) => {
            const keepWithTitle = cleanBullets.length <= 2 && bIdx === 0 && Boolean(exp.techStack);
            blocks.push(wBullet(b, keywords, { keepNext: keepWithTitle }));
          });
          if (exp.techStack) {
            blocks.push(
              wParagraph(
                wRun('Tech stack: ', { bold: true, size: 20, color: '0369A1' }) +
                  splitTextWithBoldKeywords(exp.techStack, keywords)
                    .map((p) => wRun(p.text, { bold: p.bold, size: 20, color: '334155' }))
                    .join(''),
                { spaceBefore: 40, spaceAfter: 160, keepNext: false }
              )
            );
          }
        }
      }
    },
    petProjects: () => {
      const enabledPetProjects = (cvState.petProjects || []).filter((p) => p.enabled !== false && p.title);
      if (cvState.sections.petProjects && enabledPetProjects.length > 0) {
        blocks.push(wSectionTitle('Pet Projects & Live Demos'));
        for (const proj of enabledPetProjects) {
          const projLinks = [
            proj.repoUrl ? `Repo: ${formatDisplayUrl(proj.repoUrl)}` : '',
            proj.demoUrl ? `Demo: ${formatDisplayUrl(proj.demoUrl)}` : ''
          ].filter(Boolean);
          const hasDesc = Boolean(proj.description);
          const hasStack = Boolean(proj.techStack);
          const hasLinks = projLinks.length > 0;

          blocks.push(
            wParagraph(wRun(proj.title, { bold: true, size: 22, color: '0F172A' }), {
              spaceBefore: 160,
              spaceAfter: 45,
              keepNext: hasDesc || hasStack || hasLinks
            })
          );
          if (hasDesc) {
            blocks.push(
              wKeywordParagraph(proj.description, keywords, {
                spaceBefore: 10,
                spaceAfter: 55,
                keepNext: hasStack || hasLinks
              })
            );
          }
          if (hasStack) {
            blocks.push(
              wParagraph(
                wRun('Tech stack: ', { bold: true, size: 20, color: '0369A1' }) +
                  splitTextWithBoldKeywords(proj.techStack, keywords)
                    .map((p) => wRun(p.text, { bold: p.bold, size: 20, color: '334155' }))
                    .join(''),
                { spaceBefore: 10, spaceAfter: hasLinks ? 45 : 140, keepNext: hasLinks }
              )
            );
          }
          if (hasLinks) {
            blocks.push(
              wParagraph(wRun(projLinks.join('   |   '), { size: 19, color: '0369A1' }), {
                spaceBefore: 10,
                spaceAfter: 140,
                keepNext: false
              })
            );
          }
        }
      }
    },
    education: () => {
      const enabledEdu = (cvState.educationItems || []).filter((item) => item.enabled !== false && item.text);
      if (cvState.sections.education && enabledEdu.length > 0) {
        blocks.push(wSectionTitle('Education & Certifications'));
        for (const ed of enabledEdu) {
          const edLine = ed.link ? `${ed.text} (${formatDisplayUrl(ed.link)})` : ed.text;
          blocks.push(wBullet(edLine, keywords));
        }
      }
    },
    languages: () => {
      const enabledLanguages = (cvState.languages || []).filter((l) => l.enabled !== false && l.name);
      if (cvState.sections.languages && enabledLanguages.length > 0) {
        blocks.push(wSectionTitle('Languages'));
        const langLine = enabledLanguages.map((l) => `${l.name} — ${l.level}`).join('   •   ');
        blocks.push(wParagraph(wRun(langLine, { size: 21, color: '1E293B' }), { spaceBefore: 30, spaceAfter: 100 }));
      }
    },
    publications: () => {
      const enabledPubs = (cvState.publications || []).filter((item) => item.enabled !== false && item.title);
      if (cvState.sections.publications && enabledPubs.length > 0) {
        blocks.push(wSectionTitle('Publications & Conferences'));
        for (const pub of enabledPubs) {
          const line = pub.link ? `${pub.title} — ${formatDisplayUrl(pub.link)}` : pub.title;
          blocks.push(wBullet(line, keywords));
        }
      }
    },
    achievements: () => {
      const enabledAch = (cvState.achievements || []).filter((item) => item.enabled !== false && item.text);
      if (cvState.sections.achievements && enabledAch.length > 0) {
        blocks.push(wSectionTitle('Achievements'));
        for (const ach of enabledAch) {
          blocks.push(wBullet(ach.text, keywords));
        }
      }
    },
    volunteering: () => {
      const enabledVol = (cvState.volunteering || []).filter((v) => v.enabled !== false && v.text);
      if (cvState.sections.volunteering && enabledVol.length > 0) {
        blocks.push(wSectionTitle('Volunteering & Community'));
        for (const v of enabledVol) {
          blocks.push(wBullet(v.text, keywords));
        }
      }
    },
    softSkills: () => {
      const enabledSoft = (cvState.softSkills || []).filter((item) => item.enabled !== false);
      if (cvState.sections.softSkills && enabledSoft.length > 0) {
        blocks.push(wSectionTitle('Soft Skills'));
        for (const sf of enabledSoft) {
          blocks.push(
            wParagraph(
              wRun('•  ', { bold: true, size: 21, color: '0284C7' }) +
                wRun(`${sf.name} — `, { bold: true, size: 21, color: '0F172A' }) +
                wRun(sf.proof || '', { size: 21, color: '334155' }),
              { spaceBefore: 20, spaceAfter: 70 }
            )
          );
        }
      }
    }
  };

  const sectionOrder = computeSmartCvSectionOrder(cvState, cvState.autoPackPages !== false);
  for (const key of sectionOrder) {
    appendSection[key]?.();
  }

  // ================= СТОРІНКА 3: ОФІЦІЙНЕ ПІДТВЕРДЖЕННЯ СКІЛІВ SKYPREP =================
  blocks.push(wPageBreak());
  blocks.push(
    wParagraph(
      wRun('ОФІЦІЙНЕ ПІДТВЕРДЖЕННЯ ТЕХНІЧНИХ КОМПЕТЕНЦІЙ (SKYPREP AI)', {
        bold: true,
        size: 26,
        color: '0369A1'
      }),
      { spaceBefore: 0, spaceAfter: 80, bottomBorder: true }
    )
  );
  blocks.push(
    wParagraph(
      wRun(
        `Кандидат: ${cvState.fullName} (${cvState.email})  •  Дата формування: ${new Date().toLocaleDateString('uk-UA')}  •  Перевірити автентичність коду: /api/verify/<CODE>`,
        { size: 19, color: '475569' }
      ),
      { spaceBefore: 40, spaceAfter: 160 }
    )
  );

  for (const sk of userSkills) {
    const statusText =
      sk.effectiveStatus === 'verified'
        ? 'Підтверджено ✅'
        : sk.effectiveStatus === 'needs_reverification'
        ? 'Сезонне оновлення 🔄'
        : 'Заявлено';
    const stages = [
      sk.passedTest ? 'Тест ✓' : 'Тест —',
      sk.passedTheory ? 'Теорія ✓' : 'Теорія —',
      sk.passedCoding ? 'Код ✓' : 'Код —'
    ].join(' | ');
    const codePart = sk.verificationCode ? `   |   Код перевірки: ${sk.verificationCode}` : '';

    blocks.push(
      wParagraph(
        wRun(`${normalizeSkillCapitalization(sk.skillName)} `, { bold: true, size: 21, color: '0F172A' }) +
          wRun(`— ${sk.effectiveMasteryScore}% (${statusText})`, { bold: true, size: 20, color: '0369A1' }) +
          wRun(`\n   Етапи: ${stages}${codePart}`, { size: 19, color: '475569' }),
        { spaceBefore: 40, spaceAfter: 110 }
      )
    );
  }

  // ================= СТОРІНКА 4: ЖУРНАЛ ОСТАННІХ 3 СПІВБЕСІД =================
  blocks.push(wPageBreak());
  blocks.push(
    wParagraph(
      wRun('ЖУРНАЛ ОСТАННІХ СПІВБЕСІД ТА ТРЕНУВАНЬ (ДО 3-Х ОСТАННІХ)', {
        bold: true,
        size: 26,
        color: '0369A1'
      }),
      { spaceBefore: 0, spaceAfter: 120, bottomBorder: true }
    )
  );

  const limitedHistory = (lastThreeInterviews || []).slice(0, 3);
  if (limitedHistory.length === 0) {
    blocks.push(
      wParagraph(
        wRun('Поки немає зафіксованих співбесід у журналі. Пройдіть тренування або співбесіду, щоб результати відобразились тут.', {
          italic: true,
          size: 20,
          color: '64748B'
        }),
        { spaceBefore: 60, spaceAfter: 100 }
      )
    );
  } else {
    limitedHistory.forEach((item, idx) => {
      const detail = Array.isArray(item.results) ? item.results[0] || {} : {};
      const delta = detail.deltaMastery;
      const skillTitle = skillNameById.get(item.skillId) || item.skillId || 'Технічна сесія';
      const modeTitle = modeLabelMap[item.mode] || item.mode || 'Співбесіда';
      const dt = item.createdAt ? new Date(item.createdAt).toLocaleString('uk-UA') : '—';
      const hits = (detail.mentionedConcepts || []).slice(0, 4).join(', ');
      const misses = (detail.missedConcepts || []).slice(0, 3).join(', ');

      blocks.push(
        wParagraph(
          wRun(`${idx + 1}. ${skillTitle} — Оцінка: ${Number(item.score || 0)}%`, {
            bold: true,
            size: 22,
            color: '0F172A'
          }) +
            wRun(`   (${modeTitle}, ${dt})`, { size: 19, color: '64748B' }),
          { spaceBefore: 140, spaceAfter: 45, keepNext: typeof delta === 'number' || Boolean(hits || misses) }
        )
      );
      if (typeof delta === 'number') {
        blocks.push(
          wParagraph(
            wRun(`Зміна флажка успішності: ${delta >= 0 ? `+${delta}%` : `${delta}%`}`, {
              bold: true,
              size: 20,
              color: delta >= 0 ? '059669' : 'E11D48'
            }),
            { spaceBefore: 10, spaceAfter: 45, keepNext: Boolean(hits || misses) }
          )
        );
      }
      if (hits) {
        blocks.push(wBullet(`Підтверджені концепти: ${hits}`, [], { keepNext: Boolean(misses) }));
      }
      if (misses) {
        blocks.push(wBullet(`Зони розвитку: ${misses}`, [], { keepNext: false }));
      }
    });
  }

  const documentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <w:body>
    ${blocks.join('\n    ')}
    <w:sectPr>
      <w:pgSz w:w="11906" w:h="16838"/>
      <w:pgMar w:top="1417" w:right="1417" w:bottom="1417" w:left="1417" w:header="450" w:footer="450" w:gutter="0"/>
    </w:sectPr>
  </w:body>
</w:document>`;

  const contentTypesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Default Extension="png" ContentType="image/png"/>
  <Default Extension="jpeg" ContentType="image/jpeg"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
</Types>`;

  const rootRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`;

  const docRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  ${
    imageParsed
      ? `<Relationship Id="rIdPhoto" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/photo.${imageParsed.ext}"/>`
      : ''
  }
</Relationships>`;

  const entries = [
    { name: '[Content_Types].xml', data: contentTypesXml },
    { name: '_rels/.rels', data: rootRelsXml },
    { name: 'word/_rels/document.xml.rels', data: docRelsXml },
    { name: 'word/document.xml', data: documentXml }
  ];

  if (imageParsed) {
    entries.push({ name: `word/media/photo.${imageParsed.ext}`, data: imageParsed.bytes });
  }

  return buildZipBuffer(entries);
}

export function downloadCvDocxFile(params, fileName = 'SkyPrep_CV_and_Report.docx') {
  const bytes = buildCvDocxBytes(params);
  const blob = new Blob([bytes], {
    type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.click();
  URL.revokeObjectURL(url);
}
