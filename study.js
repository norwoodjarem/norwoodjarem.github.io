const play = document.querySelector('#play');
play.addEventListener('click', () => {
  const frame = document.createElement('iframe');
  frame.title = 'The Most Important Lessons in Investing by Ben Felix';
  frame.src = 'https://www.youtube.com/embed/MOjS2zuQMdo?start=330&autoplay=1';
  frame.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
  frame.referrerPolicy = 'strict-origin-when-cross-origin';
  frame.allowFullscreen = true;
  play.replaceWith(frame);
  frame.focus();
});

const workbook = document.querySelector('#workbook');
const cards = document.querySelector('#cards');
const heading = document.querySelector('#company');
const source = 'https://public.tableau.com/views/SP500ComponentPerformanceDashboard/SP500';
const cellText = cell => String(cell?.formattedValue ?? cell?.value ?? '').trim();

async function readDetails(sheet) {
  const reader = await sheet.getSummaryDataReaderAsync(100, {ignoreSelection: true});
  try {
    const table = await reader.getPageAsync(0);
    const names = table.columns.map(column => column.fieldName);
    const category = names.findIndex(name => /category|measure names/i.test(name));
    const value = names.findIndex(name => /^(value|text|measure values)$|\((value|text)\)/i.test(name));
    if (category < 0) return [];
    const other = names.findIndex((name, i) => i !== category && !/pivot|count of|number of records/i.test(name));
    const index = value >= 0 ? value : other;
    if (index < 0) return [];
    return table.data.map(row => [cellText(row[category]), cellText(row[index])]);
  } finally {
    await reader.releaseAsync();
  }
}

function showMetrics(pairs) {
  const ticker = pairs.find(([key]) => /ticker|symbol/i.test(key))?.[1];
  const company = pairs.find(([key]) => /company name|component name|^name$/i.test(key))?.[1];
  heading.textContent = [company, ticker].filter(Boolean).join(' · ') || 'Company financials';
  const metrics = pairs.filter(([key,value]) => value && /revenu|sales|price|change|dividend|yield|ratio|p\s*\/\s*e|volume|market cap|earnings/i.test(key));
  if (!metrics.length) {
    cards.textContent = 'Select one ticker to view its financial details in the workbook below.';
    return;
  }
  cards.replaceChildren(...metrics.map(([key,value]) => {
    const card = document.createElement('div');
    card.className = 'metric';
    card.dataset.tone = /revenu|sales/i.test(key) ? 'sales' : /price|ratio|p\s*\/\s*e/i.test(key) ? 'value' : 'change';
    const label = document.createElement('small');
    label.textContent = key;
    const number = document.createElement('strong');
    number.textContent = value;
    card.append(label, number);
    return card;
  }));
}

async function connect() {
  const {TableauViz, TableauEventType} = await import('https://public.tableau.com/javascripts/api/tableau.embedding.3.latest.min.js');
  const viz = new TableauViz();
  viz.src = source;
  viz.toolbar = 'bottom';
  viz.hideTabs = true;
  viz.setAttribute('iframe-attr-loading','lazy');
  let revision = 0;
  let timer;
  function queueRefresh() {
    const current = ++revision;
    clearTimeout(timer);
    timer = setTimeout(async () => {
      const sheets = viz.workbook.activeSheet.worksheets.filter(sheet => /^Basic\b/i.test(sheet.name));
      const result = await Promise.allSettled(sheets.map(readDetails));
      if (current !== revision) return;
      showMetrics(result.flatMap(item => item.status === 'fulfilled' ? item.value : []));
    }, 250);
  }
  for (const type of [TableauEventType.FirstInteractive, TableauEventType.MarkSelectionChanged, TableauEventType.FilterChanged, TableauEventType.ParameterChanged, TableauEventType.SummaryDataChanged]) {
    if (type) viz.addEventListener(type, queueRefresh);
  }
  viz.addEventListener(TableauEventType.VizLoadError, () => {
    cards.textContent = 'Explore company financials in the embedded workbook below.';
    const fallback = document.createElement('iframe');
    fallback.title = 'S&P 500 component performance dashboard';
    fallback.src = source+'?:showVizHome=no&:embed=true';
    workbook.replaceChildren(fallback);
  });
  workbook.replaceChildren(viz);
}
connect().catch(() => { cards.textContent = 'Explore company financials in the embedded workbook below.'; });
