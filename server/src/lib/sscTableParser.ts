/**
 * Structured table parser & integrity validator for SSC CGL PYQ text.
 *
 * Converts flattened newline-separated Data Interpretation tables, frequency
 * distributions, and Match-the-Columns blocks (from scraped Testbook JSON) into
 * clean GFM Markdown pipe tables, and rejects truncated table scrapes.
 */

const MARKDOWN_TABLE_RE = /^\|.+\|\n\|(?:\s*:?-{3,}:?\s*\|)+\n\|.+\|/m;

const TRUNCATED_SCRAPE_RE = /(?:<\/?[a-z]{0,12}|&[a-z]{1,6}|<\s*|\d+<)$/i;

const TABLE_PROSE_EXCLUSION_RE =
  /\b(?:circular table|around a table|round table|rectangular table|square table|table tennis|dining table|study table|wooden table|coffee table|periodic table|multiplication table|dressing table|side table|time\s*table|water\s*table|chairs? and (?:\w+\s+)*tables?|tables? and (?:\w+\s+)*chairs?|table and a sofa|above a table|on a table|under a table|Statements:|Sentences of a paragraph|Rearrange the parts)\b/i;

export function hasMarkdownTable(text: string): boolean {
  return MARKDOWN_TABLE_RE.test(text);
}

function cleanCell(raw: string): string {
  return raw
    .replace(/\r?\n+/g, ' ')
    .replace(/[ \t]+/g, ' ')
    .replace(/\|/g, '/')
    .trim();
}

export function buildMarkdownTable(headers: string[], rows: string[][]): string {
  if (headers.length < 2 || rows.length < 1) return '';
  const width = headers.length;
  const safeHeaders = headers.map((h) => cleanCell(h) || '—');
  const separator = Array.from({ length: width }, () => '---');
  const formattedRows = rows.map((row) =>
    Array.from({ length: width }, (_, idx) => cleanCell(row[idx] ?? '') || '—')
  );
  return [
    `| ${safeHeaders.join(' | ')} |`,
    `| ${separator.join(' | ')} |`,
    ...formattedRows.map((r) => `| ${r.join(' | ')} |`),
  ].join('\n');
}

/**
 * Matches standalone frequency / distribution tables:
 *   Class Interval / 5-10 / 10-15 ... + Frequency / 8 / 7 ...
 *   OR inline `Class interval 0-5 5-10 ...` + `Frequency 3 5 ...`
 */
function tryConvertFrequencyTable(text: string): string | null {
  if (!/class\s*interval|frequency/i.test(text) || !/\d+\s*[-–]\s*\d+/.test(text)) {
    return null;
  }

  // Inline horizontal form: `Class interval 0-5 5-10 ...\n\nFrequency 3 5 ...`
  const inlineRe =
    /^([\s\S]*?\n\n)?(Class\s*interval)\s+((?:\d+\s*[-–]\s*\d+(?:\s+|$)){3,})\n+(Frequency)\s+((?:\d+(?:\s+|$)){3,})(\n\n[\s\S]+)?$/i;
  const mInline = text.match(inlineRe);
  if (mInline) {
    const [, intro = '', h1 = '', binsRaw = '', h2 = '', freqsRaw = '', outro = ''] = mInline;
    const bins = binsRaw.trim().split(/\s+/);
    const freqs = freqsRaw.trim().split(/\s+/);
    if (bins.length >= 3 && bins.length === freqs.length) {
      const table = buildMarkdownTable(
        [h1.trim(), h2.trim()],
        bins.map((b, i) => [b, freqs[i]!])
      );
      return [intro.trim(), table, outro.trim()].filter(Boolean).join('\n\n');
    }
  }

  // Vertical stacked form: `Class Interval\n5-10\n...\n\nFrequency\n8\n7\n...`
  const stackedRe =
    /^([\s\S]*?\n\n)?(Class\s*Interval)\n((?:\d+\s*[-–]\s*\d+\n?){3,})\n*(Frequency)\n((?:\d+\n?){3,})(\n\n[\s\S]+)?$/i;
  const mStacked = text.match(stackedRe);
  if (mStacked) {
    const [, intro = '', h1 = '', binsRaw = '', h2 = '', freqsRaw = '', outro = ''] = mStacked;
    const bins = binsRaw
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean);
    const freqs = freqsRaw
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean);
    if (bins.length >= 3 && bins.length === freqs.length) {
      const table = buildMarkdownTable(
        [h1.trim(), h2.trim()],
        bins.map((b, i) => [b, freqs[i]!])
      );
      return [intro.trim(), table, outro.trim()].filter(Boolean).join('\n\n');
    }
  }

  return null;
}

const MATCH_LABEL_ONLY_RE =
  /^(?:\([a-zA-Z0-9]+\)|[a-dA-D]|[ivxIVX]{1,4}|[1-4])(?:[.)])?$/;
const MATCH_INLINE_LABEL_RE =
  /^((?:\([a-zA-Z0-9]{1,4}\)|[a-dA-D][.)]|[ivxIVX]{1,4}[.)]|[1-4][.)]))\s+(.+)$/;

function isMatchLeftHeader(line: string): boolean {
  return (
    /^(?:List|Column|Colum)\s*[-–]?\s*(?:I|1|A)\b/i.test(line) ||
    /\b(?:Mineral|Season|Institutions|Nutrients|Slash and burn|Characteristics|Scheme|Dance|Country|Article)\b/i.test(
      line
    )
  );
}

function tryConvertMatchColumnsTable(text: string): string | null {
  if (/=MATCH\s*\(|MATCH\s*\(\s*\)\s*function/i.test(text)) return null;
  if (!/(?:match\b|list\s*[-–]?\s*(?:i|1)|column\s*[-–]?\s*a)/i.test(text)) return null;

  const lines = text
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length < 6) return null;

  // Separate optional trailing prompt line like "Match the points under Column A with those under Column B."
  let outro = '';
  if (lines.length > 5 && /^(?:Match the|Select the correct|Which of)/i.test(lines[lines.length - 1]!)) {
    outro = lines.pop()!;
  }

  // Separate leading intro sentence(s) before column headers
  let headerStartIdx = 0;
  if (
    /^Match\b/i.test(lines[0]!) ||
    /:$/.test(lines[0]!) ||
    (lines[0]!.endsWith('.') && lines[0]!.length > 25)
  ) {
    headerStartIdx = 1;
    // Handle 2-line intro before headers if present
    if (headerStartIdx < lines.length - 4 && lines[1]!.endsWith(':') && lines[1]!.length > 30) {
      headerStartIdx = 2;
    }
  }

  const intro = lines.slice(0, headerStartIdx).join('\n');
  const body = lines.slice(headerStartIdx);
  if (body.length < 5) return null;

  // Variant 1: Split Column-major (Col A + 4 items, then Col B + 4 items)
  const splitColBIdx = body.findIndex(
    (l, idx) => idx >= 3 && /^(?:Column|List)\s*[-–]?\s*(?:B|II|2)\b/i.test(l)
  );
  if (splitColBIdx >= 4 && splitColBIdx < body.length - 2) {
    const colAHeader = body[0]!;
    const leftItems = body.slice(1, splitColBIdx);
    const colBHeader = body[splitColBIdx]!;
    const rightItems = body.slice(splitColBIdx + 1);
    if (leftItems.length >= 3 && leftItems.length === rightItems.length) {
      const table = buildMarkdownTable(
        [colAHeader, colBHeader],
        leftItems.map((l, i) => [l, rightItems[i]!])
      );
      return [intro, table, outro].filter(Boolean).join('\n\n');
    }
  }

  // Determine the two column headers at top of body
  let h1 = body[0]!;
  let h2 = body[1]!;
  if (!isMatchLeftHeader(h1) && !/list|column|header|feature|award|region|source|author|language/i.test(h2)) {
    // Allow any 2 header lines right above labeled pairs (e.g. "Dance" / "social/religious context")
    const looksPaired =
      body.length >= 8 &&
      (MATCH_INLINE_LABEL_RE.test(body[2]!) || MATCH_LABEL_ONLY_RE.test(body[2]!));
    if (!looksPaired) return null;
  }

  if (h1.toLowerCase().replace(/\s+/g, '') === h2.toLowerCase().replace(/\s+/g, '')) {
    h2 = h2.replace(/A\b/i, 'B');
  }

  const cells = body.slice(2);
  if (cells.length < 4) return null;

  // Variant 2: Label-on-own-line alternating (`(a)`, `Bauxite`, `(i)`, `Lohardaga`, ...)
  if (
    cells.length >= 12 &&
    cells.length % 4 === 0 &&
    MATCH_LABEL_ONLY_RE.test(cells[0]!) &&
    !MATCH_LABEL_ONLY_RE.test(cells[1]!) &&
    MATCH_LABEL_ONLY_RE.test(cells[2]!) &&
    !MATCH_LABEL_ONLY_RE.test(cells[3]!)
  ) {
    const rows: string[][] = [];
    let valid = true;
    for (let i = 0; i < cells.length; i += 4) {
      if (!MATCH_LABEL_ONLY_RE.test(cells[i]!) || !MATCH_LABEL_ONLY_RE.test(cells[i + 2]!)) {
        valid = false;
        break;
      }
      rows.push([`${cells[i]} ${cells[i + 1]}`, `${cells[i + 2]} ${cells[i + 3]}`]);
    }
    if (valid && rows.length >= 3) {
      const table = buildMarkdownTable([h1, h2], rows);
      return [intro, table, outro].filter(Boolean).join('\n\n');
    }
  }

  // Variant 3: Inline `label value` alternating (`A. Second Schedule`, `1. Forms of Oaths...`, ...)
  if (cells.length >= 6 && cells.length % 2 === 0) {
    const allInline = cells.every((c) => MATCH_INLINE_LABEL_RE.test(c));
    if (allInline) {
      const rows: string[][] = [];
      for (let i = 0; i < cells.length; i += 2) {
        rows.push([cells[i]!, cells[i + 1]!]);
      }
      if (rows.length >= 3) {
        const table = buildMarkdownTable([h1, h2], rows);
        return [intro, table, outro].filter(Boolean).join('\n\n');
      }
    }
  }

  return null;
}

const DATA_VALUE_CELL_RE =
  /^(?:₹\s*)?-?\d[\d,]*(?:\.\d+)?(?:\s*%|\s*km|\s*lakhs?)?$|^\d+\s*:\s*\d+$/i;

function isIntroSentence(line: string): boolean {
  if (/^Table\s*[-–]/i.test(line)) return true;
  if (line.length > 35 && (/[.:?]$/.test(line) || /\bthe table\b/i.test(line))) {
    return true;
  }
  return false;
}

function isQuestionSentence(line: string): boolean {
  if (line.endsWith('?')) return true;
  if (
    line.length > 28 &&
    /^(?:What|Which|Find|Calculate|Determine|Total|Number of|Ratio of|Difference between|Average|If the|In how many|How much)\b/i.test(
      line
    )
  ) {
    return true;
  }
  return false;
}

function tryConvertDataTable(text: string): string | null {
  if (TABLE_PROSE_EXCLUSION_RE.test(text)) return null;

  const lines = text
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length < 7) return null;

  let startIdx = 0;
  while (startIdx < lines.length - 5 && isIntroSentence(lines[startIdx]!)) {
    startIdx++;
  }

  let endIdx = lines.length;
  while (endIdx > startIdx + 4 && isQuestionSentence(lines[endIdx - 1]!)) {
    endIdx--;
  }

  const intro = lines.slice(0, startIdx).join('\n\n');
  const outro = lines.slice(endIdx).join('\n\n');
  const block = lines.slice(startIdx, endIdx);

  if (block.length < 6) return null;
  // Require explicit question or table-intro context so prose lists aren't mistakenly converted
  const hasTableContext =
    /\btable\b|\bdistribution\b|\bmarks\b|\bbudget\b|\bsales\b|\bprofit\b|\bschool/i.test(intro) ||
    /\bpercent|average|ratio|difference|total|median|mode\b/i.test(outro);
  if (!hasTableContext) return null;

  // Special Case: 3-tier Literacy table (`State`, `Percentage literate`, `Gender`, `Literate`, `Illiterate`, `M : F`, `M : F`, rows x 4)
  if (
    block.length >= 15 &&
    block[0] === 'State' &&
    block[2] === 'Gender' &&
    block[5] === 'M : F' &&
    block[6] === 'M : F'
  ) {
    const dataCells = block.slice(7);
    if (dataCells.length >= 8 && dataCells.length % 4 === 0) {
      const headers = [
        block[0]!,
        block[1]!,
        `${block[3]!} (${block[5]!})`,
        `${block[4]!} (${block[6]!})`,
      ];
      const rows: string[][] = [];
      for (let i = 0; i < dataCells.length; i += 4) {
        rows.push(dataCells.slice(i, i + 4));
      }
      const table = buildMarkdownTable(headers, rows);
      return [intro, table, outro].filter(Boolean).join('\n\n');
    }
  }

  // Infer uniform column count by matching header split directly:
  // Either `headerCount === colCount` (standard header) or `headerCount === colCount + 1` (1 group banner + subheaders)
  for (const colCount of [6, 5, 4, 3, 2]) {
    for (const splitIdx of [colCount, ...(colCount >= 3 ? [colCount + 1] : [])]) {
      if (block.length < splitIdx + colCount * 2) continue;

      const headerLines = block.slice(0, splitIdx);
      const dataLines = block.slice(splitIdx);
      if (dataLines.length % colCount !== 0) continue;
      if (headerLines.some((h) => DATA_VALUE_CELL_RE.test(h))) continue;

      let validRows = true;
      const rows: string[][] = [];
      for (let i = 0; i < dataLines.length; i += colCount) {
        const row = dataLines.slice(i, i + colCount);
        const valueCellsValid = row.slice(1).every((c) => DATA_VALUE_CELL_RE.test(c));
        if (!valueCellsValid) {
          validRows = false;
          break;
        }
        rows.push(row);
      }
      if (!validRows || rows.length < 2) continue;

      let finalHeaders: string[] | null = null;
      if (headerLines.length === colCount) {
        finalHeaders = headerLines;
      } else if (headerLines.length === colCount + 1 && colCount >= 3) {
        // Merged banner over value columns or parenthetical scale note under row header
        const [h0, h1, ...subs] = headerLines;
        if (/^\(|^Marks\b/i.test(h0!)) {
          const note = h0!.startsWith('(') ? h0! : `(${h0!})`;
          finalHeaders = [`${h1!} ${note}`, ...subs];
        } else if (/^\(|^Marks\b/i.test(h1!)) {
          const note = h1!.startsWith('(') ? h1! : `(${h1!})`;
          finalHeaders = [`${h0!} ${note}`, ...subs];
        } else {
          const firstIsBanner =
            /^(?:Fruits|Subject|Subjects|Earnings)$/i.test(h0!) &&
            /^(?:Shops?|Students?|Schools?|Days?)$/i.test(h1!);
          const rowHeader = firstIsBanner ? h1! : h0!;
          const groupNoun = (firstIsBanner ? h0! : h1!).replace(/s$/i, '');
          finalHeaders = [rowHeader, ...subs.map((s) => `${groupNoun} ${s}`)];
        }
      }

      if (finalHeaders && finalHeaders.length === colCount) {
        const table = buildMarkdownTable(finalHeaders, rows);
        return [intro, table, outro].filter(Boolean).join('\n\n');
      }
    }
  }

  return null;
}

/**
 * Normalizes complete scraped tables and Match-the-Columns blocks into Markdown
 * pipe tables while leaving non-tabular questions untouched.
 */
export function normalizeEmbeddedTables(text: string): string {
  if (!text || hasMarkdownTable(text)) return text;

  const freqResult = tryConvertFrequencyTable(text);
  if (freqResult) return freqResult;

  const matchResult = tryConvertMatchColumnsTable(text);
  if (matchResult) return matchResult;

  const dataResult = tryConvertDataTable(text);
  if (dataResult) return dataResult;

  return text;
}

/**
 * Detects truncated/incomplete scraped table, matrix, or Match-the-Columns stems
 * so broken upstream scrapes are excluded cleanly from the active PYQ bank.
 */
export function isBrokenTableOrMatchQuestion(rawStem: string, cleanStem: string): boolean {
  const rawTrimmed = (rawStem || '').trim();
  const cleanTrimmed = (cleanStem || '').trim();

  if (TRUNCATED_SCRAPE_RE.test(rawTrimmed) || TRUNCATED_SCRAPE_RE.test(cleanTrimmed)) {
    return true;
  }

  if (hasMarkdownTable(cleanTrimmed)) {
    return false;
  }

  if (TABLE_PROSE_EXCLUSION_RE.test(cleanTrimmed)) {
    return false;
  }

  const lower = cleanTrimmed.toLowerCase();

  // Reject table/matrix stems that never yielded a Markdown table
  if (
    /\b(?:the table given below|table given below|the below table|study the below table|given in the table|the table shows|marks of \d+ students)\b/.test(
      lower
    )
  ) {
    return true;
  }

  // Reject Class Interval / Frequency distribution prompts missing complete data rows
  if (
    (/\bclass interval\b/.test(lower) || /\bfrequency\b/.test(lower)) &&
    /\b(?:find the mode|find the median|find the mean)\b/.test(lower)
  ) {
    return true;
  }

  // Reject incomplete "Match List/Columns" stems truncated before having at least 3 paired items
  if (
    /\b(?:match list|match the columns|match column)\b/.test(lower) ||
    (/(?:list\s*[-–]?\s*i|column\s*[-–]?\s*a)/i.test(lower) && /\bmatch\b/.test(lower))
  ) {
    return true;
  }

  // Reject ends-mid-list labels like "(i)", "i.", "F1" on match prompts
  if (/(?:\n|^)(?:\([ivxa-d1-4]+\)|[ivxa-d]\.|F\d+|J|L\nP)\s*$/i.test(cleanTrimmed)) {
    return true;
  }

  return false;
}

/**
 * Renders question stems containing GFM Markdown pipe tables into semantic
 * styled HTML `<table>` elements + `<div>` paragraphs for HTML/Print-PDF export.
 */
export function renderQuestionTextAsHtml(
  text: string,
  escapeHtml: (value: string) => string
): string {
  if (!text) return '';
  const lines = text.split(/\r?\n/);
  const blocks: string[] = [];
  let textBuf: string[] = [];

  const splitRow = (line: string) => {
    const trimmed = line.trim();
    const noStart = trimmed.startsWith('|') ? trimmed.slice(1) : trimmed;
    const noEnd = noStart.endsWith('|') ? noStart.slice(0, -1) : noStart;
    return noEnd.split('|').map((c) => c.trim());
  };

  const flushText = () => {
    const joined = textBuf.join('\n').trim();
    if (joined) {
      blocks.push(
        `<p style="margin:0 0 8px;font-weight:600;white-space:pre-wrap;">${escapeHtml(joined)}</p>`
      );
    }
    textBuf = [];
  };

  let i = 0;
  while (i < lines.length) {
    const line = lines[i] ?? '';
    const next = lines[i + 1] ?? '';

    if (line.trim().startsWith('|') && line.trim().includes('|') && i + 2 < lines.length) {
      const headers = splitRow(line);
      const sepCells = splitRow(next);
      const isSep =
        headers.length >= 2 &&
        next.trim().startsWith('|') &&
        sepCells.length === headers.length &&
        sepCells.every((c) => /^:?-{3,}:?$/.test(c));

      if (isSep) {
        flushText();
        const rows: string[][] = [];
        let j = i + 2;
        while (j < lines.length) {
          const rowLine = (lines[j] ?? '').trim();
          if (!rowLine.startsWith('|')) break;
          const cells = splitRow(rowLine);
          if (cells.length === 0) break;
          rows.push(Array.from({ length: headers.length }, (_, idx) => cells[idx] ?? '—'));
          j++;
        }
        if (rows.length > 0) {
          const thHtml = headers
            .map(
              (h) =>
                `<th style="text-align:left;padding:7px 10px;border:1px solid #cbd5e1;background:#f1f5f9;font-weight:700;color:#0f172a;">${escapeHtml(h)}</th>`
            )
            .join('');
          const trHtml = rows
            .map(
              (r, rIdx) =>
                `<tr style="background:${rIdx % 2 === 1 ? '#f8fafc' : '#ffffff'};">${r
                  .map(
                    (c, cIdx) =>
                      `<td style="padding:7px 10px;border:1px solid #cbd5e1;color:#1e293b;font-weight:${cIdx === 0 ? '600' : '400'};">${escapeHtml(c)}</td>`
                  )
                  .join('')}</tr>`
            )
            .join('');
          blocks.push(
            `<div style="margin:10px 0;overflow-x:auto;"><table style="width:100%;border-collapse:collapse;font-size:13px;font-variant-numeric:tabular-nums;"><thead><tr>${thHtml}</tr></thead><tbody>${trHtml}</tbody></table></div>`
          );
          i = j;
          continue;
        }
      }
    }

    textBuf.push(line);
    i++;
  }

  flushText();
  return blocks.join('');
}
