/* ============================================================
   Zynora — Universal Live Knowledge & Multilingual AI Engine
   ChatGPT-style conversational assistant supporting ALL languages,
   greetings & small talk, live breaking news & current updates,
   real-time weather/crypto/currency, universal encyclopedia,
   exact built-in solvers, and optional LLM + Live RAG.
   ============================================================ */

(function (global) {
  'use strict';

  const CACHE = new Map();

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  // Safe Markdown Renderer with tables, code blocks, links, lists, headings
  function renderMarkdown(md) {
    if (!md) return '';
    const codeBlocks = [];
    let text = String(md).replace(/```([a-zA-Z0-9_-]*)\n([\s\S]*?)```/g, (_, lang, code) => {
      const idx = codeBlocks.length;
      const safeLang = escapeHtml(lang || 'text');
      const safeCode = escapeHtml(code.replace(/\n$/, ''));
      codeBlocks.push(
        `<div class="code-block-wrap"><div class="code-block-header"><span>${safeLang}</span><button type="button" class="copy-code-btn">Copy</button></div><pre><code>${safeCode}</code></pre></div>`
      );
      return `@@CODEBLOCK_${idx}@@`;
    });

    text = escapeHtml(text);

    const inline = (line) => line
      .replace(/`([^`]+)`/g, '<code>$1</code>')
      .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>')
      .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
      .replace(/\*([^*\n]+)\*/g, '<em>$1</em>');

    const lines = text.split('\n');
    const out = [];
    let inUl = false;
    let inOl = false;
    let i = 0;

    const closeLists = () => {
      if (inUl) { out.push('</ul>'); inUl = false; }
      if (inOl) { out.push('</ol>'); inOl = false; }
    };

    while (i < lines.length) {
      const line = lines[i];
      const trimmed = line.trim();

      if (!trimmed) { closeLists(); i++; continue; }

      const cbMatch = trimmed.match(/^@@CODEBLOCK_(\d+)@@$/);
      if (cbMatch) {
        closeLists();
        out.push(codeBlocks[Number(cbMatch[1])]);
        i++;
        continue;
      }

      if (/^---+$/.test(trimmed)) {
        closeLists();
        out.push('<hr>');
        i++;
        continue;
      }

      const hMatch = trimmed.match(/^(#{1,4})\s+(.+)$/);
      if (hMatch) {
        closeLists();
        const lvl = Math.min(4, Math.max(2, hMatch[1].length));
        out.push(`<h${lvl}>${inline(hMatch[2])}</h${lvl}>`);
        i++;
        continue;
      }

      if (trimmed.includes('|') && i + 1 < lines.length && /^\s*\|?[\s:-]+\|[\s|:-]+\|?\s*$/.test(lines[i + 1])) {
        closeLists();
        const parseCells = (row) => row.trim().replace(/^\||\|$/g, '').split('|').map(c => inline(c.trim()));
        const headers = parseCells(lines[i]);
        i += 2;
        const rows = [];
        while (i < lines.length && lines[i].trim().includes('|')) {
          rows.push(parseCells(lines[i]));
          i++;
        }
        let tbl = '<div class="md-table-wrap"><table><thead><tr>';
        headers.forEach(h => { tbl += `<th>${h}</th>`; });
        tbl += '</tr></thead><tbody>';
        rows.forEach(r => {
          tbl += '<tr>';
          headers.forEach((_, ci) => { tbl += `<td>${r[ci] || ''}</td>`; });
          tbl += '</tr>';
        });
        tbl += '</tbody></table></div>';
        out.push(tbl);
        continue;
      }

      if (trimmed.startsWith('&gt; ')) {
        closeLists();
        out.push(`<blockquote>${inline(trimmed.slice(5))}</blockquote>`);
        i++;
        continue;
      }

      if (/^[-*•]\s+/.test(trimmed)) {
        if (inOl) { out.push('</ol>'); inOl = false; }
        if (!inUl) { out.push('<ul>'); inUl = true; }
        out.push(`<li>${inline(trimmed.replace(/^[-*•]\s+/, ''))}</li>`);
        i++;
        continue;
      }

      if (/^\d+\.\s+/.test(trimmed)) {
        if (inUl) { out.push('</ul>'); inUl = false; }
        if (!inOl) { out.push('<ol>'); inOl = true; }
        out.push(`<li>${inline(trimmed.replace(/^\d+\.\s+/, ''))}</li>`);
        i++;
        continue;
      }

      closeLists();
      const paraLines = [trimmed];
      i++;
      while (i < lines.length) {
        const nxt = lines[i].trim();
        if (!nxt || /^#{1,4}\s+/.test(nxt) || /^[-*•]\s+/.test(nxt) || /^\d+\.\s+/.test(nxt) || nxt.startsWith('&gt; ') || /^---+$/.test(nxt) || /^@@CODEBLOCK_\d+@@$/.test(nxt) || nxt.includes('|')) {
          break;
        }
        paraLines.push(nxt);
        i++;
      }
      out.push(`<p>${inline(paraLines.join(' '))}</p>`);
    }

    closeLists();
    return out.join('\n');
  }

  async function fetchJson(url, timeoutMs = 8000, signal) {
    const cacheKey = url;
    if (CACHE.has(cacheKey)) {
      const entry = CACHE.get(cacheKey);
      if (Date.now() - entry.ts < 5 * 60 * 1000) return entry.data;
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    const onAbort = () => controller.abort();
    if (signal) signal.addEventListener('abort', onAbort, { once: true });

    try {
      const res = await fetch(url, { signal: controller.signal });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      CACHE.set(cacheKey, { ts: Date.now(), data });
      return data;
    } finally {
      clearTimeout(timer);
      if (signal) signal.removeEventListener('abort', onAbort);
    }
  }

  function cleanTopicQuery(raw) {
    return raw
      .trim()
      .replace(/[?!.]+$/g, '')
      .replace(/^(?:hey\s+zynora[,\s]+|please\s+|can\s+you\s+|could\s+you\s+|would\s+you\s+|tell\s+me\s+)/i, '')
      .replace(/^(?:everything\s+about|all\s+about|about|explain(?:\s+to\s+me)?|describe|what\s+is(?:\s+a|\s+an|\s+the)?|what\s+are(?:\s+the)?|what\s+was(?:\s+the)?|what\s+does|who\s+is(?:\s+the)?|who\s+was(?:\s+the)?|who\s+are(?:\s+the)?|where\s+is(?:\s+the)?|when\s+was(?:\s+the)?|when\s+did|why\s+is|why\s+does|why\s+do|how\s+does|how\s+do|how\s+is|how\s+did|how\s+to|give\s+me\s+(?:info|information)\s+(?:on|about)|overview\s+of|history\s+of|facts\s+about|info\s+on|search\s+for|look\s+up)\s+/i, '')
      .replace(/\s+(?:work|mean|in\s+simple\s+terms|simply|briefly|in\s+detail|for\s+beginners|overview|like\s+i'?m\s+5|eli5)$/i, '')
      .trim();
  }

  // Weather WMO code mapping
  const WMO = {
    0: ['Clear sky', '☀️'],
    1: ['Mainly clear', '🌤️'],
    2: ['Partly cloudy', '⛅'],
    3: ['Overcast', '☁️'],
    45: ['Fog', '🌫️'],
    48: ['Depositing rime fog', '🌫️'],
    51: ['Light drizzle', '🌦️'],
    53: ['Moderate drizzle', '🌦️'],
    55: ['Dense drizzle', '🌧️'],
    61: ['Slight rain', '🌧️'],
    63: ['Moderate rain', '🌧️'],
    65: ['Heavy rain', '🌧️'],
    71: ['Slight snow', '🌨️'],
    73: ['Moderate snow', '🌨️'],
    75: ['Heavy snow', '❄️'],
    80: ['Light showers', '🌦️'],
    81: ['Moderate showers', '🌧️'],
    82: ['Violent showers', '⛈️'],
    95: ['Thunderstorm', '⛈️'],
    96: ['Thunderstorm w/ hail', '⛈️'],
    99: ['Severe thunderstorm', '⛈️']
  };

  // ---------------- Specialized Fetchers ----------------

  async function fetchWeather(city, signal) {
    const geoUrl = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(city)}&count=1&language=en&format=json`;
    const geo = await fetchJson(geoUrl, 7000, signal);
    if (!geo.results || !geo.results.length) return null;

    const loc = geo.results[0];
    const wxUrl = `https://api.open-meteo.com/v1/forecast?latitude=${loc.latitude}&longitude=${loc.longitude}&current=temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,wind_speed_10m&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=auto&forecast_days=4`;
    const wx = await fetchJson(wxUrl, 7000, signal);
    const cur = wx.current;
    const [cond, emoji] = WMO[cur.weather_code] || ['Conditions', '🌡️'];
    const place = [loc.name, loc.admin1, loc.country].filter(Boolean).join(', ');
    const days = wx.daily.time.map((dateStr, i) => {
      const [dCond, dEmoji] = WMO[wx.daily.weather_code[i]] || ['Forecast', '🌡️'];
      const dLabel = i === 0 ? 'Today' : new Date(dateStr + 'T12:00:00').toLocaleDateString(undefined, { weekday: 'short' });
      return {
        label: dLabel,
        emoji: dEmoji,
        cond: dCond,
        high: Math.round(wx.daily.temperature_2m_max[i]),
        low: Math.round(wx.daily.temperature_2m_min[i]),
        rain: wx.daily.precipitation_probability_max?.[i] ?? 0
      };
    });

    const fTemp = Math.round(cur.temperature_2m * 9 / 5 + 32);
    const markdown = `### Weather in ${place}\n\nCurrently **${cond}** at **${Math.round(cur.temperature_2m)}°C** (${fTemp}°F), feeling like **${Math.round(cur.apparent_temperature)}°C** with **${cur.relative_humidity_2m}% humidity** and winds at **${Math.round(cur.wind_speed_10m)} km/h**.`;

    return {
      markdown,
      sourceLabel: 'Open-Meteo Live Weather',
      widget: {
        type: 'weather',
        place, emoji, cond,
        tempC: Math.round(cur.temperature_2m),
        tempF: fTemp,
        feelsLike: Math.round(cur.apparent_temperature),
        humidity: cur.relative_humidity_2m,
        wind: Math.round(cur.wind_speed_10m),
        days
      },
      sources: [{ title: 'Open-Meteo Forecast API', url: 'https://open-meteo.com/' }],
      followUps: [`Tell me about ${loc.name}`, `Latest news about ${loc.name}`, 'Weather in London'],
      entity: {
        title: place,
        subtitle: `Live Weather · ${cond}`,
        summary: `Current temperature ${Math.round(cur.temperature_2m)}°C (${fTemp}°F). Forecast high today ${days[0].high}°C / low ${days[0].low}°C.`,
        facts: [
          { label: 'Coordinates', value: `${loc.latitude.toFixed(2)}°, ${loc.longitude.toFixed(2)}°` },
          { label: 'Timezone', value: wx.timezone },
          { label: 'Humidity', value: `${cur.relative_humidity_2m}%` },
          { label: 'Wind Speed', value: `${Math.round(cur.wind_speed_10m)} km/h` },
          { label: 'Rain Chance', value: `${days[0].rain}%` }
        ],
        related: [loc.name, loc.country].filter(Boolean)
      }
    };
  }

  async function fetchDictionary(word, signal) {
    const clean = word.trim().toLowerCase().replace(/[^a-z'-]/g, '');
    if (!clean) return null;
    const url = `https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(clean)}`;
    const data = await fetchJson(url, 6500, signal);
    if (!Array.isArray(data) || !data.length) return null;

    const entry = data[0];
    const phonetic = entry.phonetic || (entry.phonetics || []).find(p => p.text)?.text || '';
    const lines = [`### ${entry.word}${phonetic ? ` \`${phonetic}\`` : ''}`];
    const allSyns = new Set();
    const allAnts = new Set();

    entry.meanings.slice(0, 4).forEach(m => {
      lines.push(`\n#### *${m.partOfSpeech}*`);
      m.definitions.slice(0, 3).forEach((d, idx) => {
        lines.push(`${idx + 1}. ${d.definition}`);
        if (d.example) lines.push(`   > *"${d.example}"*`);
        (d.synonyms || []).forEach(s => allSyns.add(s));
        (d.antonyms || []).forEach(a => allAnts.add(a));
      });
      (m.synonyms || []).forEach(s => allSyns.add(s));
      (m.antonyms || []).forEach(a => allAnts.add(a));
    });

    if (allSyns.size) lines.push(`\n**Synonyms:** ${Array.from(allSyns).slice(0, 8).join(', ')}`);
    if (allAnts.size) lines.push(`**Antonyms:** ${Array.from(allAnts).slice(0, 6).join(', ')}`);
    if (entry.origin) lines.push(`\n**Etymology:** ${entry.origin}`);

    return {
      markdown: lines.join('\n'),
      sourceLabel: 'Dictionary API',
      sources: [{ title: `Wiktionary: ${entry.word}`, url: `https://en.wiktionary.org/wiki/${encodeURIComponent(entry.word)}` }],
      followUps: [`Tell me more about ${entry.word}`, 'define ubiquitous', 'define pragmatism'],
      entity: {
        title: entry.word,
        subtitle: `Dictionary Entry${phonetic ? ' · ' + phonetic : ''}`,
        summary: entry.meanings[0]?.definitions[0]?.definition || '',
        facts: [
          { label: 'Parts of Speech', value: entry.meanings.map(m => m.partOfSpeech).join(', ') },
          { label: 'Synonyms', value: allSyns.size ? Array.from(allSyns).slice(0, 4).join(', ') : '—' }
        ],
        related: Array.from(allSyns).slice(0, 4).map(s => `define ${s}`)
      }
    };
  }

  async function fetchCountry(name, signal) {
    const clean = name.trim();
    if (!clean) return null;
    const url = `https://restcountries.com/v3.1/name/${encodeURIComponent(clean)}?fullText=false`;
    const list = await fetchJson(url, 6500, signal);
    if (!Array.isArray(list) || !list.length) return null;

    const c = list.find(x => x.name.common.toLowerCase() === clean.toLowerCase()) ||
              list.find(x => x.name.official.toLowerCase() === clean.toLowerCase()) ||
              list[0];

    const capital = (c.capital || ['—']).join(', ');
    const pop = c.population ? c.population.toLocaleString('en-US') : '—';
    const area = c.area ? `${c.area.toLocaleString('en-US')} km²` : '—';
    const langs = c.languages ? Object.values(c.languages).join(', ') : '—';
    const currs = c.currencies
      ? Object.values(c.currencies).map(cu => `${cu.name}${cu.symbol ? ` (${cu.symbol})` : ''}`).join(', ')
      : '—';
    const tz = (c.timezones || ['—']).slice(0, 3).join(', ');
    const region = [c.subregion, c.region].filter(Boolean).join(', ');

    const markdown = `### ${c.name.common} (${c.name.official})\n\n| Fact | Details |\n| --- | --- |\n| **Capital** | ${capital} |\n| **Population** | ${pop} |\n| **Area** | ${area} |\n| **Region** | ${region} |\n| **Languages** | ${langs} |\n| **Currency** | ${currs} |\n| **Time Zone(s)** | ${tz} |\n| **Driving Side** | ${c.car?.side || '—'} |`;

    return {
      markdown,
      sourceLabel: 'REST Countries',
      widget: {
        type: 'country',
        name: c.name.common,
        official: c.name.official,
        flag: c.flags?.svg || c.flags?.png || '',
        region, capital, pop
      },
      sources: [
        { title: `Wikipedia: ${c.name.common}`, url: `https://en.wikipedia.org/wiki/${encodeURIComponent(c.name.common)}` },
        { title: 'REST Countries Data', url: 'https://restcountries.com/' }
      ],
      followUps: [`Weather in ${c.capital?.[0] || c.name.common}`, `Latest news about ${c.name.common}`, `History of ${c.name.common}`],
      entity: {
        title: c.name.common,
        subtitle: region,
        image: c.flags?.png || c.flags?.svg,
        summary: `${c.name.official} is located in ${region}, with its capital at ${capital} and a population of roughly ${pop}.`,
        facts: [
          { label: 'Capital', value: capital },
          { label: 'Population', value: pop },
          { label: 'Area', value: area },
          { label: 'Currency', value: currs },
          { label: 'Languages', value: langs }
        ],
        related: [`History of ${c.name.common}`, `Latest news about ${c.name.common}`, `Weather in ${c.capital?.[0] || c.name.common}`],
        wikiTitle: c.name.common
      }
    };
  }

  async function fetchBook(query, signal) {
    const url = `https://openlibrary.org/search.json?q=${encodeURIComponent(query)}&limit=3`;
    const data = await fetchJson(url, 7000, signal);
    if (!data.docs || !data.docs.length) return null;

    const top = data.docs[0];
    const authors = (top.author_name || ['Unknown author']).join(', ');
    const year = top.first_publish_year || '—';
    const pages = top.number_of_pages_median || '—';
    const subjects = (top.subject || []).slice(0, 6).join(', ');
    const cover = top.cover_i ? `https://covers.openlibrary.org/b/id/${top.cover_i}-M.jpg` : null;

    const lines = [
      `### 📖 ${top.title}`,
      `**Author(s):** ${authors}  \n**First Published:** ${year} · **Editions:** ${top.edition_count || 1} · **Pages (median):** ${pages}`,
    ];
    if (subjects) lines.push(`\n**Themes & Subjects:** ${subjects}`);
    if (data.docs.length > 1) {
      lines.push('\n#### Other Matching Titles');
      data.docs.slice(1, 3).forEach(b => {
        lines.push(`- **${b.title}** by ${(b.author_name || ['Unknown']).join(', ')} (${b.first_publish_year || '—'})`);
      });
    }

    const workUrl = top.key ? `https://openlibrary.org${top.key}` : 'https://openlibrary.org/';
    return {
      markdown: lines.join('\n'),
      sourceLabel: 'OpenLibrary Books',
      sources: [{ title: `OpenLibrary: ${top.title}`, url: workUrl }],
      followUps: [`Tell me about ${top.title}`, `Who is ${authors.split(',')[0]}?`],
      entity: {
        title: top.title,
        subtitle: `Book by ${authors}`,
        image: cover,
        summary: `First published in ${year}. ${subjects ? 'Covers ' + subjects + '.' : ''}`,
        facts: [
          { label: 'Author(s)', value: authors },
          { label: 'Published', value: String(year) },
          { label: 'Editions', value: String(top.edition_count || 1) },
          { label: 'Pages', value: String(pages) }
        ],
        related: [top.title, authors.split(',')[0]].filter(Boolean)
      }
    };
  }

  async function fetchPubChem(compound, signal) {
    const url = `https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/name/${encodeURIComponent(compound)}/property/MolecularFormula,MolecularWeight,IUPACName/JSON`;
    const data = await fetchJson(url, 6000, signal);
    return data?.PropertyTable?.Properties?.[0] || null;
  }

  // Multilingual Wikipedia Fetcher — queries user's language edition directly!
  async function fetchWikipedia(query, depth = 'balanced', signal, wikiLang = 'en') {
    const langHost = `${wikiLang}.wikipedia.org`;
    const searchUrl = `https://${langHost}/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(query)}&srlimit=5&format=json&origin=*`;
    const searchData = await fetchJson(searchUrl, 8000, signal);
    const results = searchData?.query?.search;
    if (!results || !results.length) return null;

    const topTitle = results[0].title;
    const summaryUrl = `https://${langHost}/api/rest_v1/page/summary/${encodeURIComponent(topTitle)}`;
    const extractChars = depth === 'concise' ? 600 : depth === 'detailed' ? 2800 : 1450;
    const extractUrl = `https://${langHost}/w/api.php?action=query&prop=extracts|pageimages&exintro=${depth === 'detailed' ? '0' : '1'}&explaintext=1&exchars=${extractChars}&piprop=thumbnail&pithumbsize=500&titles=${encodeURIComponent(topTitle)}&redirects=1&format=json&origin=*`;

    const [summary, extData] = await Promise.all([
      fetchJson(summaryUrl, 7500, signal).catch(() => null),
      fetchJson(extractUrl, 8000, signal).catch(() => null)
    ]);

    const pages = extData?.query?.pages ? Object.values(extData.query.pages) : [];
    const page = pages[0];
    const fullExtract = page?.extract || summary?.extract || '';
    if (!fullExtract && !summary?.extract) return null;

    const title = summary?.title || page?.title || topTitle;
    const desc = summary?.description ? `*${summary.description}*\n\n` : '';
    const cleaned = fullExtract
      .replace(/===+\s*([^=]+?)\s*===+/g, '\n\n#### $1\n')
      .replace(/==\s*([^=]+?)\s*==/g, '\n\n### $1\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim();

    let markdown = `### ${title}\n${desc}${cleaned}`;
    if (depth === 'concise' && summary?.extract) {
      markdown = `### ${title}\n${desc}${summary.extract}`;
    }

    // Conversational ChatGPT-style quick key takeaways when in balanced/detailed mode
    const wikiUrl = summary?.content_urls?.desktop?.page || `https://${langHost}/wiki/${encodeURIComponent(title)}`;
    const thumb = summary?.thumbnail?.source || page?.thumbnail?.source || null;
    const relatedTitles = results.slice(1, 5).map(r => r.title);

    const sources = [{ title: `Wikipedia (${wikiLang.toUpperCase()}): ${title}`, url: wikiUrl }];
    relatedTitles.slice(0, 2).forEach(rt => {
      sources.push({ title: rt, url: `https://${langHost}/wiki/${encodeURIComponent(rt)}` });
    });

    const followUps = wikiLang === 'en'
      ? [
          depth === 'concise' ? `Explain ${title} in detail` : `Summarize ${title} briefly`,
          `Latest news about ${title}`,
          ...relatedTitles.slice(0, 1).map(rt => `Tell me about ${rt}`)
        ]
      : relatedTitles.slice(0, 3);

    return {
      markdown,
      wikiLang,
      sourceLabel: `Wikipedia (${wikiLang.toUpperCase()})`,
      sources,
      followUps,
      entity: {
        title,
        subtitle: summary?.description || 'Encyclopedia Entry',
        image: thumb,
        summary: summary?.extract || cleaned.slice(0, 280),
        facts: [
          { label: 'Source', value: `Wikipedia (${wikiLang.toUpperCase()})` },
          { label: 'Topic', value: title },
          ...(summary?.type ? [{ label: 'Entry Type', value: summary.type }] : [])
        ],
        related: relatedTitles,
        wikiTitle: title,
        wikiLang,
        url: wikiUrl
      }
    };
  }

  async function fetchFullArticle(title, wikiLang = 'en') {
    const url = `https://${wikiLang}.wikipedia.org/w/api.php?action=query&prop=extracts|pageimages&explaintext=1&piprop=thumbnail&pithumbsize=420&titles=${encodeURIComponent(title)}&redirects=1&format=json&origin=*`;
    const data = await fetchJson(url, 10000);
    const pages = data?.query?.pages ? Object.values(data.query.pages) : [];
    const p = pages[0];
    if (!p || !p.extract) throw new Error('Article content unavailable.');
    return {
      title: p.title,
      image: p.thumbnail?.source || null,
      text: p.extract,
      url: `https://${wikiLang}.wikipedia.org/wiki/${encodeURIComponent(p.title)}`
    };
  }

  async function fetchComparison(a, b, depth, signal, wikiLang = 'en') {
    const [resA, resB] = await Promise.all([
      fetchWikipedia(a, 'concise', signal, wikiLang).catch(() => null),
      fetchWikipedia(b, 'concise', signal, wikiLang).catch(() => null)
    ]);
    if (!resA && !resB) return null;
    if (!resA) return resB;
    if (!resB) return resA;

    const shortA = (resA.entity.summary || '').slice(0, 240).replace(/\n/g, ' ');
    const shortB = (resB.entity.summary || '').slice(0, 240).replace(/\n/g, ' ');

    const markdown = [
      `### ${resA.entity.title} vs. ${resB.entity.title}`,
      '',
      `| Aspect | ${resA.entity.title} | ${resB.entity.title} |`,
      `| --- | --- | --- |`,
      `| **Category** | ${resA.entity.subtitle || '—'} | ${resB.entity.subtitle || '—'} |`,
      `| **Overview** | ${shortA}${shortA.length >= 240 ? '…' : ''} | ${shortB}${shortB.length >= 240 ? '…' : ''} |`,
      '',
      `#### About ${resA.entity.title}`,
      resA.entity.summary,
      '',
      `#### About ${resB.entity.title}`,
      resB.entity.summary
    ].join('\n');

    return {
      markdown,
      wikiLang,
      sourceLabel: 'Multi-Source Comparison',
      sources: [...resA.sources.slice(0, 1), ...resB.sources.slice(0, 1)],
      followUps: [`Deep dive into ${resA.entity.title}`, `Deep dive into ${resB.entity.title}`],
      entity: resA.entity
    };
  }

  function buildElementAnswer(el) {
    const markdown = `### ${el.name} (${el.symbol}) — Element #${el.number}\n\n| Property | Value |\n| --- | --- |\n| **Atomic Number** | ${el.number} |\n| **Symbol** | \`${el.symbol}\` |\n| **Atomic Mass** | ${el.mass} u |\n| **Category** | ${el.category} |\n| **Standard Phase** | ${el.phase} |\n| **Group / Period** | Group ${el.group}, Period ${el.period} |`;

    return {
      markdown,
      sourceLabel: 'Periodic Table',
      widget: { type: 'element', element: el },
      sources: [{ title: `Wikipedia: ${el.name}`, url: `https://en.wikipedia.org/wiki/${encodeURIComponent(el.name)}` }],
      followUps: [`More about ${el.name}`, `Element ${Math.min(118, el.number + 1)}`, `Element ${Math.max(1, el.number - 1)}`],
      entity: {
        title: `${el.name} (${el.symbol})`,
        subtitle: `${el.category} · Atomic #${el.number}`,
        summary: `${el.name} is chemical element #${el.number} with atomic mass ${el.mass} u. It is a ${el.category.toLowerCase()} in period ${el.period}, group ${el.group} (${el.phase.toLowerCase()} at standard conditions).`,
        facts: [
          { label: 'Atomic Number', value: String(el.number) },
          { label: 'Atomic Mass', value: `${el.mass} u` },
          { label: 'Category', value: el.category },
          { label: 'Phase', value: el.phase }
        ],
        related: [`Tell me about ${el.name}`, 'Physical constants'],
        wikiTitle: el.name
      }
    };
  }

  function buildOfflineAnswer(topic) {
    const lines = [`### ${topic.title}`, `*${topic.category} · Built-in Knowledge Base*`, '', topic.summary, ''];
    topic.details.forEach(d => lines.push(`- ${d}`));
    return {
      markdown: lines.join('\n'),
      sourceLabel: 'Built-in Encyclopedia',
      sources: [{ title: `Wikipedia: ${topic.title}`, url: `https://en.wikipedia.org/wiki/${encodeURIComponent(topic.title)}` }],
      followUps: topic.related.slice(0, 3).map(r => `Tell me about ${r}`),
      entity: {
        title: topic.title,
        subtitle: topic.category,
        summary: topic.summary.replace(/\*\*/g, ''),
        facts: [
          { label: 'Domain', value: topic.category },
          { label: 'Source', value: 'Built-in Knowledge Base' }
        ],
        related: topic.related,
        wikiTitle: topic.title
      }
    };
  }

  async function fetchAutocomplete(prefix, langCode = 'en') {
    if (!prefix || prefix.trim().length < 2) return [];
    const wikiLang = global.Zynora.I18n?.getLangInfo(langCode)?.wiki || 'en';
    const url = `https://${wikiLang}.wikipedia.org/w/api.php?action=opensearch&search=${encodeURIComponent(prefix.trim())}&limit=6&namespace=0&format=json&origin=*`;
    try {
      const data = await fetchJson(url, 3500);
      const titles = data[1] || [];
      const descs = data[2] || [];
      return titles.map((t, i) => ({ title: t, desc: descs[i] || '' }));
    } catch {
      return [];
    }
  }

  // ---------------- Optional LLM + Live RAG + Multilingual ----------------

  async function callLLM(settings, prompt, ragContext, history, signal, targetLang = 'en', images = []) {
    const mode = settings.engineMode;
    const langName = global.Zynora.I18n?.getLangInfo(targetLang)?.name || 'English';
    const nowStr = new Date().toLocaleString('en-US', {
      weekday: 'long', year: 'numeric', month: 'long', day: 'numeric',
      hour: '2-digit', minute: '2-digit', timeZoneName: 'short'
    });

    const systemPrompt = [
      `You are Zynora, a warm, friendly, highly intelligent AI assistant (similar to ChatGPT).`,
      `Current live date & time: ${nowStr}.`,
      `IMPORTANT LANGUAGE RULE: Always reply naturally in **${langName}** (${targetLang}).`,
      `Greet users warmly when they say hi/hello, keep conversations natural and supportive, and answer any topic accurately with clean Markdown (headings, bullet points, tables, and code blocks when useful).`,
      settings.depth === 'concise' ? 'Keep your answer brief, clear, and direct.' :
      settings.depth === 'detailed' ? 'Provide a thorough, structured, in-depth explanation with examples.' :
      'Provide a clear, balanced, conversational, well-structured answer.',
      ragContext ? `\nLive verified knowledge & current updates retrieved just now:\n---\n${ragContext}\n---` : ''
    ].join('\n');

    const recent = (history || []).slice(-8).map(m => ({
      role: m.role === 'assistant' ? 'assistant' : 'user',
      content: m.text || m.markdown || ''
    }));

    if (mode === 'gemini') {
      const model = settings.apiModel || 'gemini-2.5-flash';
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(settings.apiKey)}`;
      const userParts = [{ text: prompt }];
      if (Array.isArray(images) && images.length) {
        images.forEach(img => {
          const m = String(img.dataUrl || '').match(/^data:([^;]+);base64,(.+)$/);
          if (m) userParts.push({ inlineData: { mimeType: m[1], data: m[2] } });
        });
      }
      const contents = [
        ...recent.map(m => ({ role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: m.content }] })),
        { role: 'user', parts: userParts }
      ];
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ systemInstruction: { parts: [{ text: systemPrompt }] }, contents }),
        signal
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error?.message || `Gemini HTTP ${res.status}`);
      }
      const data = await res.json();
      return data.candidates?.[0]?.content?.parts?.[0]?.text || 'No response received.';
    }

    const defaultBase = mode === 'openrouter' ? 'https://openrouter.ai/api/v1'
      : mode === 'ollama' ? 'http://localhost:11434/v1'
      : 'https://api.openai.com/v1';
    const base = (settings.apiBase || defaultBase).replace(/\/$/, '');
    const model = settings.apiModel || (mode === 'ollama' ? 'llama3.2' : 'gpt-4o-mini');
    const headers = { 'Content-Type': 'application/json' };
    if (settings.apiKey) headers['Authorization'] = `Bearer ${settings.apiKey}`;

    let userContent = prompt;
    if (Array.isArray(images) && images.length) {
      userContent = [
        { type: 'text', text: prompt || 'Please analyze this image in detail.' },
        ...images.map(img => ({ type: 'image_url', image_url: { url: img.dataUrl } }))
      ];
    }

    const res = await fetch(`${base}/chat/completions`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        model,
        messages: [
          { role: 'system', content: systemPrompt },
          ...recent,
          { role: 'user', content: userContent }
        ]
      }),
      signal
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error?.message || `API HTTP ${res.status}`);
    }
    const data = await res.json();
    return data.choices?.[0]?.message?.content || 'No response received.';
  }

  // ---------------- Multilingual News & Intent Helpers ----------------

  function extractNewsIntent(q) {
    // Multilingual news words
    if (/(செய்திகள்|இன்றைய செய்தி|ताज़ा खबर|आज की खबर|ताजा खबर|समाचार|noticias de hoy|últimas noticias|actualités|dernières nouvelles|nachrichten|aktuelle nachrichten|notícias de hoje|أخبار اليوم|أحدث الأخبار|最新新闻|今日新闻|最新ニュース|今日のニュース|최신 뉴스|오늘 뉴스|свежие новости|новости сегодня)/i.test(q)) {
      return { isNews: true, topic: '' };
    }
    if (/^(what('?s|\s+is)\s+)?(on\s+this\s+day|happened\s+today\s+in\s+history|today\s+in\s+history)\??$/i.test(q)) {
      return { isOnThisDay: true };
    }
    const topicNews = q.match(/(?:latest|current|recent|breaking|today'?s?|new|live)\s+(?:news|updates?|events?|developments?|headlines?|happening)\s+(?:about|on|for|in|regarding|of)\s+(.+)$/i)
      || q.match(/(?:news|updates?)\s+(?:about|on|for|in|from)\s+(.+)$/i);
    if (topicNews) {
      return { isNews: true, topic: topicNews[1].replace(/[?!.]+$/g, '').trim() };
    }
    if (/\b(latest\s+news|breaking\s+news|today'?s?\s+news|current\s+(?:news|updates?|events?|affairs)|live\s+updates?|what(?:'s|\s+is)\s+happening\s+(?:today|now|in\s+the\s+world)|trending\s+(?:now|today|topics?|news)|world\s+news|tech\s+news|ai\s+news|sports?\s+news|business\s+news|science\s+news)\b/i.test(q)) {
      let topic = '';
      if (/\b(ai|tech|technology)\b/i.test(q)) topic = 'technology';
      else if (/\bsports?\b/i.test(q)) topic = 'sports';
      else if (/\bbusiness\b/i.test(q)) topic = 'business';
      else if (/\bscience\b/i.test(q)) topic = 'science';
      return { isNews: true, topic };
    }
    return null;
  }

  // Wrap/translate output smoothly if user is chatting in a non-English language
  async function localizeResult(result, targetLang, signal) {
    if (!result || targetLang === 'en' || !global.Zynora.I18n) return result;
    // Skip translation if content was already fetched natively in target language
    if (result.nativeLang === targetLang || result.wikiLang === targetLang) {
      return { ...result, lang: targetLang };
    }
    try {
      const translatedMd = await global.Zynora.I18n.translateText(result.markdown, 'en', targetLang, signal);
      return {
        ...result,
        markdown: translatedMd,
        lang: targetLang
      };
    } catch {
      return { ...result, lang: targetLang };
    }
  }

  // ---------------- Master Question Router ----------------

  async function answerQuestion(rawQuery, options = {}) {
    const query = rawQuery.trim();
    const {
      depth = 'balanced',
      settings = {},
      history = [],
      lastTopic = '',
      conversationLang = null,
      images = [],
      aspectRatio = '1:1',
      signal,
      onStatus
    } = options;

    const I18n = global.Zynora.I18n;
    const Live = global.Zynora.Live;
    const Media = global.Zynora.Media;

    // 1. Detect language (manual override wins; else detect from message; else keep conversation language!)
    const detected = I18n ? I18n.detectLanguage(query) : 'en';
    const targetLang = (settings.language && settings.language !== 'auto')
      ? settings.language
      : (detected || conversationLang || 'en');
    const langInfo = I18n ? I18n.getLangInfo(targetLang) : { code: 'en', name: 'English', wiki: 'en' };

    if (onStatus) onStatus(I18n ? I18n.getCopy(targetLang).thinking : 'Thinking...');

    // 1b. AI Image Generation intent (like ChatGPT image creator!)
    if (Media && !(images && images.length)) {
      const imgPrompt = Media.parseImageGenIntent(query);
      if (imgPrompt) {
        if (onStatus) onStatus('Creating your AI image...');
        let enPrompt = imgPrompt;
        if (targetLang !== 'en' && I18n && !/^[a-zA-Z0-9\s.,?!'"-]+$/.test(imgPrompt)) {
          enPrompt = await I18n.translateChunk(imgPrompt, targetLang, 'en', signal).catch(() => imgPrompt);
        }
        const imgData = await Media.generateImage(enPrompt, settings, aspectRatio);
        return {
          markdown: `Here is your AI-generated image for **"${imgPrompt}"**! You can download it, regenerate a new variation, or click **Edit Photo** to adjust filters, crop, draw, or add text.`,
          sourceLabel: imgData.provider,
          lang: targetLang,
          detectedLang: targetLang,
          widget: {
            type: 'ai_image',
            url: imgData.url,
            prompt: enPrompt,
            displayPrompt: imgPrompt,
            aspect: aspectRatio,
            seed: imgData.seed,
            provider: imgData.provider
          },
          sources: [],
          followUps: [`Generate an image of ${imgPrompt} at sunset`, `Generate a cyberpunk wallpaper`, 'Open Photo Editor']
        };
      }
    }

    // 1c. Attached image analysis (Multimodal LLM Vision when connected, else Smart Local Analysis!)
    if (images && images.length && Media) {
      const hasVisionLLM = settings.engineMode && settings.engineMode !== 'live' && settings.engineMode !== 'ollama' && Boolean(settings.apiKey);
      if (hasVisionLLM) {
        try {
          if (onStatus) onStatus('Analyzing your image with AI Vision...');
          const llmText = await callLLM({ ...settings, depth }, query || 'Describe and analyze this image clearly.', '', history, signal, targetLang, images);
          return {
            markdown: llmText,
            sourceLabel: `${settings.engineMode.toUpperCase()} Vision · ${langInfo.native}`,
            lang: targetLang,
            detectedLang: targetLang,
            sources: [],
            followUps: ['Generate a similar image', 'Give tips to improve this photo']
          };
        } catch (err) {
          if (err.name === 'AbortError') throw err;
        }
      }
      // Instant local image inspection + one-click Photo Editor Studio widget
      const info = await Media.analyzeImageLocally(images[0].dataUrl, images[0].name);
      const md = [
        `### 🖼️ Photo Received — **${info.fileName}**`,
        '',
        `| Property | Value |`,
        `| --- | --- |`,
        `| **Dimensions** | ${info.width} × ${info.height} px (${info.orientation}) |`,
        `| **Aspect Ratio** | ${info.ratio} |`,
        `| **Lighting / Tone** | ${info.tone} (${info.brightness}% brightness) |`,
        '',
        `You can click **Edit in Photo Studio** below to adjust brightness/contrast/filters, crop, rotate, draw, or add text — or connect a **Gemini / OpenAI** API key in **Settings** for full AI visual Q&A!`
      ].join('\n');
      return {
        markdown: md,
        sourceLabel: 'Zynora Photo Studio',
        lang: targetLang,
        detectedLang: targetLang,
        widget: {
          type: 'photo_info',
          src: images[0].dataUrl,
          palette: info.palette,
          name: info.fileName
        },
        sources: [],
        followUps: ['Generate an image of a futuristic city', 'Tips for better photo lighting']
      };
    }

    // 2. Greetings & friendly ChatGPT-style small talk (instant, multilingual!)
    const smallTalk = I18n ? I18n.matchSmallTalk(query, targetLang) : null;
    if (smallTalk) {
      let replyText = smallTalk.text;
      if (smallTalk.needsTranslate && targetLang !== 'en') {
        replyText = await I18n.translateText(replyText, 'en', targetLang, signal).catch(() => replyText);
      }
      return {
        markdown: replyText,
        sourceLabel: `Zynora · ${langInfo.native}`,
        lang: targetLang,
        detectedLang: targetLang,
        sources: [],
        followUps: smallTalk.followUps || []
      };
    }

    // 3. Conversational ChatGPT-style follow-up handling
    let effectiveQuery = query;
    let effectiveDepth = depth;
    if (/^(tell\s+me\s+more|more\s+details|explain\s+further|go\s+deeper|elaborate|continue|details?)\b/i.test(query) && lastTopic) {
      effectiveQuery = lastTopic;
      effectiveDepth = 'detailed';
    } else if (/^(summarize|short\s+version|in\s+short|tl;?dr|briefly|explain\s+simply|eli5|like\s+i'?m\s+5)\b/i.test(query) && lastTopic) {
      effectiveQuery = lastTopic;
      effectiveDepth = 'concise';
    }

    // 4. For non-English queries with no English keywords, create an English query variant for tools/APIs
    let englishQuery = effectiveQuery;
    if (targetLang !== 'en' && I18n && !/^[a-zA-Z0-9\s.,?!+\-*/^%()$:]+$/.test(effectiveQuery)) {
      englishQuery = await I18n.translateChunk(effectiveQuery, targetLang, 'en', signal).catch(() => effectiveQuery);
    }

    // 5. Exact built-in tools (math, units, date/time, primes, base conversion, dev tools)
    const toolResult = global.Zynora.Tools.tryAllTools(effectiveQuery)
      || (englishQuery !== effectiveQuery ? global.Zynora.Tools.tryAllTools(englishQuery) : null);
    if (toolResult) {
      return await localizeResult(toolResult, targetLang, signal);
    }

    // 6. Optional LLM Mode (ChatGPT-grade reasoning + live RAG + live news!)
    const useLLM = settings.engineMode && settings.engineMode !== 'live' &&
      (settings.engineMode === 'ollama' || Boolean(settings.apiKey));

    let ragResult = null;
    if (!useLLM || settings.useRAG !== false) {
      ragResult = await resolveLiveKnowledge(effectiveQuery, englishQuery, effectiveDepth, targetLang, langInfo.wiki, signal, onStatus);
    }

    if (useLLM) {
      try {
        // Also fetch live headlines if user asked something time-sensitive
        let ragContext = ragResult ? `${ragResult.sourceLabel}:\n${ragResult.markdown.slice(0, 2600)}` : '';
        if (!ragContext && Live && /\b(today|now|latest|current|recent|2025|2026|news|update|price|score|winner)\b/i.test(englishQuery)) {
          const live = await Live.getLatestNews(englishQuery, targetLang, signal).catch(() => null);
          if (live) {
            ragContext = `Live Updates:\n${live.markdown.slice(0, 2200)}`;
            ragResult = live;
          }
        }
        const llmText = await callLLM({ ...settings, depth: effectiveDepth }, query, ragContext, history, signal, targetLang);
        return {
          markdown: llmText,
          sourceLabel: `${settings.engineMode.toUpperCase()} · ${langInfo.native}${ragResult ? ' + Live' : ''}`,
          lang: targetLang,
          detectedLang: targetLang,
          sources: ragResult?.sources || [],
          widget: ragResult?.widget || null,
          followUps: ragResult?.followUps || [],
          entity: ragResult?.entity || null
        };
      } catch (err) {
        if (err.name === 'AbortError') throw err;
        if (ragResult) {
          const localized = await localizeResult(ragResult, targetLang, signal);
          return {
            ...localized,
            markdown: `> **Note:** Connected LLM returned an error (\`${err.message}\`). Showing live results instead.\n\n${localized.markdown}`
          };
        }
        return {
          markdown: `### Could not reach LLM Provider\nError: \`${err.message}\`\n\nSwitch back to **Universal Live Knowledge** in Settings or check your API key.`,
          sourceLabel: 'Engine Notice',
          lang: targetLang,
          sources: []
        };
      }
    }

    if (ragResult) {
      return await localizeResult(ragResult, targetLang, signal);
    }

    // 7. Helpful multilingual fallback
    const fallbackEn = `I couldn't find an exact match for **"${query}"** right now.\n\nTry asking in a slightly different way, or try:\n- *"What's today's latest news?"*\n- *"Weather in Chennai / London / Tokyo"*\n- *"100 USD to INR"* or *"Bitcoin price today"*\n- *"define resilience"* or *"element Gold"*\n- Or connect a free **Gemini / OpenAI / Ollama** API key in **Settings** for full open-ended ChatGPT reasoning!`;
    let fallbackOut = fallbackEn;
    if (targetLang !== 'en' && I18n) {
      fallbackOut = await I18n.translateText(fallbackEn, 'en', targetLang, signal).catch(() => fallbackEn);
    }
    return {
      markdown: fallbackOut,
      sourceLabel: `Zynora · ${langInfo.native}`,
      lang: targetLang,
      detectedLang: targetLang,
      sources: [],
      followUps: I18n ? I18n.getCopy(targetLang).followUps : []
    };
  }

  async function resolveLiveKnowledge(query, englishQuery, depth, targetLang, wikiLang, signal, onStatus) {
    const Live = global.Zynora.Live;
    const q = englishQuery.trim();

    // A. Live Current Updates / Breaking News / Trending / On This Day
    const newsIntent = extractNewsIntent(query) || extractNewsIntent(q);
    if (newsIntent && Live) {
      if (onStatus) onStatus('Fetching live breaking news & current updates...');
      if (newsIntent.isOnThisDay) {
        const otd = await Live.getOnThisDay(targetLang, signal).catch(() => null);
        if (otd) return otd;
      } else {
        const news = await Live.getLatestNews(newsIntent.topic, targetLang, signal).catch(() => null);
        if (news) return news;
      }
    }

    // B. Live Crypto Prices (Bitcoin, Ethereum, Solana, etc.)
    if (Live) {
      const crypto = await Live.tryCryptoPrice(q, signal).catch(() => null);
      if (crypto) return crypto;
    }

    // C. Live Currency Exchange Rates (100 USD to INR, EUR to GBP, etc.)
    if (Live) {
      const fx = await Live.tryCurrencyConvert(q, signal).catch(() => null);
      if (fx) return fx;
    }

    // D. Live Weather intent
    const wxMatch = q.match(/^(?:what(?:'s|\s+is)\s+the\s+)?(?:live\s+|current\s+|today'?s?\s+)?(?:weather|forecast|temperature|climate)(?:\s+like)?\s+(?:in|for|at|of)\s+(.+)$/i)
      || q.match(/^(.+?)\s+(?:weather|forecast|temperature)(?:\s+today|\s+now)?\??$/i);
    if (wxMatch) {
      const city = wxMatch[1].replace(/[?!.]+$/g, '').trim();
      if (city.length >= 2 && city.length <= 50) {
        const wx = await fetchWeather(city, signal).catch(() => null);
        if (wx) return wx;
      }
    }

    // E. Dictionary intent
    const defMatch = q.match(/^(?:define|definition\s+of|meaning\s+of|synonyms?\s+for|what\s+does\s+(.+?)\s+mean)\s*(.*)$/i);
    if (defMatch) {
      const word = (defMatch[1] || defMatch[2] || '').replace(/[?!."' ]+/g, ' ').trim();
      if (word && word.split(/\s+/).length <= 2) {
        const dict = await fetchDictionary(word, signal).catch(() => null);
        if (dict) return dict;
      }
    }

    // F. Periodic Table element intent
    const elMatch = q.match(/^(?:element|atomic\s+number|periodic\s+table)\s+(.+)$/i);
    if (elMatch) {
      const el = global.Zynora.Knowledge.findElement(elMatch[1].replace(/[?!.]+$/g, ''));
      if (el) return buildElementAnswer(el);
    }

    // G. Comparison intent ("X vs Y", "Compare X and Y")
    const cmpMatch = q.match(/^(?:compare\s+)?(.+?)\s+(?:vs\.?|versus|compared\s+to)\s+(.+)$/i) ||
                     q.match(/^compare\s+(.+?)\s+(?:and|with|to)\s+(.+)$/i);
    if (cmpMatch) {
      const a = cleanTopicQuery(cmpMatch[1]);
      const b = cleanTopicQuery(cmpMatch[2]);
      if (a && b && a.length < 60 && b.length < 60) {
        const cmp = await fetchComparison(a, b, depth, signal, wikiLang).catch(() => null);
        if (cmp) return cmp;
      }
    }

    // H. Book intent
    const bookMatch = q.match(/^(?:book|novel|summary\s+of\s+book)\s+(.+)$/i);
    if (bookMatch) {
      const bk = await fetchBook(bookMatch[1].replace(/[?!.]+$/g, ''), signal).catch(() => null);
      if (bk) return bk;
    }

    // I. Capital / Population / Country info
    const capMatch = q.match(/^(?:what\s+is\s+the\s+)?(?:capital|population|currency|languages?|flag)\s+of\s+(.+)$/i);
    if (capMatch) {
      const countryQ = capMatch[1].replace(/[?!.]+$/g, '').trim();
      const country = await fetchCountry(countryQ, signal).catch(() => null);
      if (country) return country;
      const fallback = global.Zynora.Knowledge.findCapitalFallback(countryQ);
      if (fallback) {
        return {
          markdown: `The capital of **${fallback.country}** is **${fallback.capital}**.`,
          sourceLabel: 'Built-in World Atlas',
          sources: [{ title: `Wikipedia: ${fallback.country}`, url: `https://en.wikipedia.org/wiki/${encodeURIComponent(fallback.country)}` }],
          followUps: [`Tell me about ${fallback.country}`, `Weather in ${fallback.capital}`]
        };
      }
    }

    // J. Country overview if short query matches country name
    const cleaned = cleanTopicQuery(q);
    if (cleaned.split(/\s+/).length <= 3) {
      const exactCountry = await fetchCountry(cleaned, signal).catch(() => null);
      if (exactCountry && exactCountry.entity.title.toLowerCase() === cleaned.toLowerCase()) {
        const wiki = await fetchWikipedia(cleaned, 'concise', signal, 'en').catch(() => null);
        if (wiki?.entity?.summary) {
          exactCountry.markdown = `${wiki.entity.summary}\n\n${exactCountry.markdown}`;
          exactCountry.sources = [...wiki.sources.slice(0, 1), ...exactCountry.sources];
        }
        return exactCountry;
      }
    }

    // K. Chemical compound lookup
    const chemMatch = q.match(/^(?:chemical\s+formula\s+(?:of|for)|formula\s+(?:of|for)|molecule|compound)\s+(.+)$/i);
    if (chemMatch) {
      const cname = chemMatch[1].replace(/[?!.]+$/g, '').trim();
      const [chem, wiki] = await Promise.all([
        fetchPubChem(cname, signal).catch(() => null),
        fetchWikipedia(cname, 'concise', signal, 'en').catch(() => null)
      ]);
      if (chem) {
        const extra = wiki ? `\n\n${wiki.entity.summary}` : '';
        return {
          markdown: `### ${cname}\n\n| Property | Value |\n| --- | --- |\n| **Molecular Formula** | \`${chem.MolecularFormula}\` |\n| **Molecular Weight** | ${chem.MolecularWeight} g/mol |\n| **IUPAC Name** | ${chem.IUPACName || '—'} |${extra}`,
          sourceLabel: 'PubChem + Encyclopedia',
          sources: wiki?.sources || [],
          followUps: [`Tell me about ${cname}`, 'element Carbon', 'element Oxygen'],
          entity: wiki?.entity || { title: cname, subtitle: `Formula: ${chem.MolecularFormula}`, summary: `Molecular weight ${chem.MolecularWeight} g/mol`, facts: [] }
        };
      }
    }

    // L. Native-language Wikipedia first (if user writes in Tamil, Hindi, Spanish, etc.!)
    if (wikiLang && wikiLang !== 'en') {
      const nativeWiki = await fetchWikipedia(query, depth, signal, wikiLang).catch(() => null);
      if (nativeWiki) return nativeWiki;
    }

    // M. English Wikipedia Universal Encyclopedia (will auto-translate back to targetLang if needed!)
    const wikiRes = await fetchWikipedia(cleaned || q, depth, signal, 'en').catch(() => null);
    if (wikiRes) return wikiRes;

    if (cleaned && cleaned !== q) {
      const wikiRaw = await fetchWikipedia(q, depth, signal, 'en').catch(() => null);
      if (wikiRaw) return wikiRaw;
    }

    // N. Live web/news fallback for brand-new topics not yet on Wikipedia!
    if (Live) {
      const recentFallback = await Live.getLatestNews(cleaned || q, targetLang, signal).catch(() => null);
      if (recentFallback) return recentFallback;
    }

    // O. Dictionary fallback for single words
    if (cleaned && cleaned.split(/\s+/).length === 1) {
      const dict = await fetchDictionary(cleaned, signal).catch(() => null);
      if (dict) return dict;
    }

    // P. Curated offline KB fallback
    const offlineTopic = global.Zynora.Knowledge.findOfflineTopic(q) ||
                         global.Zynora.Knowledge.findOfflineTopic(cleaned);
    if (offlineTopic) return buildOfflineAnswer(offlineTopic);

    const elFallback = global.Zynora.Knowledge.findElement(cleaned);
    if (elFallback) return buildElementAnswer(elFallback);

    return null;
  }

  global.Zynora = global.Zynora || {};
  global.Zynora.Engine = {
    answerQuestion,
    fetchAutocomplete,
    fetchFullArticle,
    callLLM,
    renderMarkdown,
    escapeHtml
  };
})(window);
