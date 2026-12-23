/* ============================================================
   Zynora — Real-Time Current Updates, News, Crypto & Currency
   Fetches live, up-to-the-minute world news, trending topics,
   on-this-day events, live currency exchange rates, and live
   cryptocurrency prices using free, zero-key CORS-enabled APIs.
   ============================================================ */

(function (global) {
  'use strict';

  const LIVE_CACHE = new Map();

  async function fetchJsonCached(url, ttlMs = 120000, timeoutMs = 8000, signal) {
    const hit = LIVE_CACHE.get(url);
    if (hit && Date.now() - hit.ts < ttlMs) return hit.data;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    const onAbort = () => controller.abort();
    if (signal) signal.addEventListener('abort', onAbort, { once: true });

    try {
      const res = await fetch(url, { signal: controller.signal });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      LIVE_CACHE.set(url, { ts: Date.now(), data });
      return data;
    } finally {
      clearTimeout(timer);
      if (signal) signal.removeEventListener('abort', onAbort);
    }
  }

  function timeAgo(dateInput) {
    const ts = typeof dateInput === 'number' ? dateInput * 1000 : Date.parse(dateInput);
    if (isNaN(ts)) return '';
    const diff = Math.max(0, Math.floor((Date.now() - ts) / 1000));
    if (diff < 60) return 'just now';
    if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
    if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
    return `${Math.floor(diff / 86400)}d ago`;
  }

  // Strip HTML tags from Wikipedia news snippets
  function stripHtml(html) {
    return String(html || '').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
  }

  // 1. Wikipedia Featured Feed (In the News + Most Read Trending + On This Day)
  async function fetchWikiFeaturedFeed(langCode = 'en', signal) {
    const now = new Date();
    const y = now.getUTCFullYear();
    const m = String(now.getUTCMonth() + 1).padStart(2, '0');
    const d = String(now.getUTCDate()).padStart(2, '0');
    const wikiLang = (global.Zynora.I18n?.getLangInfo(langCode)?.wiki) || 'en';

    const url = `https://${wikiLang}.wikipedia.org/api/rest_v1/feed/featured/${y}/${m}/${d}`;
    try {
      return await fetchJsonCached(url, 300000, 7500, signal);
    } catch {
      if (wikiLang !== 'en') {
        const enUrl = `https://en.wikipedia.org/api/rest_v1/feed/featured/${y}/${m}/${d}`;
        return await fetchJsonCached(enUrl, 300000, 7500, signal);
      }
      throw new Error('Wiki feed unavailable');
    }
  }

  // 2. RSS-to-JSON live breaking news (Google News / BBC World / Tech / Science / Sports)
  async function fetchRssNews(feedUrl, limit = 6, signal) {
    const url = `https://api.rss2json.com/v1/api.json?rss_url=${encodeURIComponent(feedUrl)}`;
    const data = await fetchJsonCached(url, 180000, 7500, signal);
    if (data?.status !== 'ok' || !Array.isArray(data.items)) return [];
    return data.items.slice(0, limit).map(it => ({
      title: stripHtml(it.title),
      url: it.link,
      source: data.feed?.title?.replace(/ - Google News|BBC News - /gi, '').trim() || 'News',
      time: timeAgo(it.pubDate),
      desc: stripHtml(it.description || '').slice(0, 140)
    }));
  }

  // 3. Hacker News Algolia Live API (Real-time tech, AI, science & world stories)
  async function fetchHackerNews(query = '', limit = 6, signal) {
    const base = query
      ? `https://hn.algolia.com/api/v1/search_by_date?query=${encodeURIComponent(query)}&tags=story&hitsPerPage=${limit}`
      : `https://hn.algolia.com/api/v1/search?tags=front_page&hitsPerPage=${limit}`;
    const data = await fetchJsonCached(base, 120000, 6500, signal);
    return (data?.hits || [])
      .filter(h => h.title && (h.url || h.objectID))
      .map(h => ({
        title: h.title,
        url: h.url || `https://news.ycombinator.com/item?id=${h.objectID}`,
        source: 'Hacker News',
        time: timeAgo(h.created_at),
        points: h.points || 0
      }));
  }

  // Master Current News & Updates Aggregator
  async function getLatestNews(topic = '', langCode = 'en', signal) {
    const cleanTopic = (topic || '').trim();
    const todayStr = new Date().toLocaleDateString(undefined, {
      weekday: 'long', year: 'numeric', month: 'long', day: 'numeric'
    });

    const isTech = /\b(tech|technology|ai|artificial intelligence|software|coding|programming|startup|apple|google|openai|microsoft|tesla|crypto|space|spacex)\b/i.test(cleanTopic);
    const isSports = /\b(sport|sports|cricket|football|soccer|nba|tennis|f1|olympics)\b/i.test(cleanTopic);
    const isBiz = /\b(business|economy|finance|market|stock|stocks|shares|inflation)\b/i.test(cleanTopic);
    const isSci = /\b(science|space|nasa|astronomy|physics|health|medicine|climate)\b/i.test(cleanTopic);

    const rssTarget = cleanTopic
      ? `https://news.google.com/rss/search?q=${encodeURIComponent(cleanTopic)}&hl=en-US&gl=US&ceid=US:en`
      : isTech ? 'https://feeds.bbci.co.uk/news/technology/rss.xml'
      : isSports ? 'https://feeds.bbci.co.uk/sport/rss.xml'
      : isBiz ? 'https://feeds.bbci.co.uk/news/business/rss.xml'
      : isSci ? 'https://feeds.bbci.co.uk/news/science_and_environment/rss.xml'
      : 'https://feeds.bbci.co.uk/news/world/rss.xml';

    const [rssRes, hnRes, wikiRes] = await Promise.allSettled([
      fetchRssNews(rssTarget, 6, signal),
      (cleanTopic || isTech || !rssTarget.includes('sport'))
        ? fetchHackerNews(cleanTopic, 5, signal)
        : Promise.resolve([]),
      !cleanTopic ? fetchWikiFeaturedFeed(langCode, signal) : Promise.resolve(null)
    ]);

    const rssItems = rssRes.status === 'fulfilled' ? rssRes.value : [];
    const hnItems = hnRes.status === 'fulfilled' ? hnRes.value : [];
    const wikiFeed = wikiRes.status === 'fulfilled' ? wikiRes.value : null;

    const wikiNews = (wikiFeed?.news || []).slice(0, 5).map(n => ({
      text: stripHtml(n.story),
      url: n.links?.[0]?.content_urls?.desktop?.page || ''
    }));
    const trending = (wikiFeed?.mostread?.articles || []).slice(0, 6).map(a => ({
      title: a.titles?.normalized || a.title?.replace(/_/g, ' '),
      views: a.views,
      url: a.content_urls?.desktop?.page || ''
    }));

    const hasAnything = rssItems.length || hnItems.length || wikiNews.length || trending.length;
    if (!hasAnything) return null;

    const heading = cleanTopic
      ? `Live Updates: ${cleanTopic}`
      : `Today's Live News & Global Updates`;

    const lines = [`### 📰 ${heading}`, `*Live snapshot as of ${todayStr}*\n`];
    const sources = [];
    const cardItems = [];

    if (rssItems.length) {
      lines.push('#### Breaking Headlines');
      rssItems.slice(0, 6).forEach((it, idx) => {
        const meta = [it.source, it.time].filter(Boolean).join(' · ');
        lines.push(`${idx + 1}. **[${it.title}](${it.url})**${meta ? ` — *${meta}*` : ''}`);
        cardItems.push({ title: it.title, source: it.source, time: it.time, url: it.url });
        if (idx < 3) sources.push({ title: it.source + ': ' + it.title.slice(0, 32), url: it.url });
      });
      lines.push('');
    }

    if (wikiNews.length) {
      lines.push('#### World Events (Wikipedia In the News)');
      wikiNews.forEach(w => {
        lines.push(`- ${w.text}${w.url ? ` ([Source](${w.url}))` : ''}`);
      });
      lines.push('');
    }

    if (hnItems.length && (isTech || cleanTopic || !rssItems.length)) {
      lines.push(cleanTopic ? '#### Latest Tech & Web Discussions' : '#### Trending in Tech & AI');
      hnItems.slice(0, 5).forEach(h => {
        const meta = [h.time, h.points ? `${h.points} pts` : ''].filter(Boolean).join(' · ');
        lines.push(`- [${h.title}](${h.url})${meta ? ` — *${meta}*` : ''}`);
      });
      lines.push('');
    }

    if (trending.length && !cleanTopic) {
      lines.push('#### Trending Topics People Are Reading Right Now');
      lines.push(trending.map(t => t.url ? `[${t.title}](${t.url})` : t.title).join(' · '));
    }

    return {
      markdown: lines.join('\n').trim(),
      sourceLabel: 'Live News Feed',
      widget: cardItems.length ? { type: 'news', heading, items: cardItems.slice(0, 5), date: todayStr } : null,
      sources: sources.length ? sources : [{ title: 'Wikipedia Current Events', url: 'https://en.wikipedia.org/wiki/Portal:Current_events' }],
      followUps: cleanTopic
        ? [`Explain ${cleanTopic}`, `Latest AI news`, `World news today`]
        : ['Latest AI & tech news', 'Bitcoin price today', 'On this day in history', 'Weather in New York'],
      entity: {
        title: heading,
        subtitle: `Live Updates · ${todayStr}`,
        summary: rssItems[0]?.title || wikiNews[0]?.text || 'Real-time curated headlines and trending topics.',
        facts: [
          { label: 'Updated', value: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) },
          { label: 'Headlines', value: String(rssItems.length + wikiNews.length + hnItems.length) },
          { label: 'Sources', value: 'BBC / Google News / Wikipedia / HN' }
        ],
        related: trending.slice(0, 4).map(t => t.title)
      }
    };
  }

  // On This Day historical events
  async function getOnThisDay(langCode = 'en', signal) {
    const feed = await fetchWikiFeaturedFeed(langCode, signal);
    const events = (feed?.onthisday || []).slice(0, 7);
    if (!events.length) return null;

    const dateLabel = new Date().toLocaleDateString(undefined, { month: 'long', day: 'numeric' });
    const lines = [`### 📅 On This Day in History — ${dateLabel}\n`];
    events.forEach(ev => {
      lines.push(`- **${ev.year}:** ${ev.text}`);
    });

    return {
      markdown: lines.join('\n'),
      sourceLabel: 'Wikipedia On This Day',
      sources: [{ title: `Wikipedia: ${dateLabel}`, url: `https://en.wikipedia.org/wiki/${encodeURIComponent(dateLabel)}` }],
      followUps: ["What's today's latest news?", 'Tell me about World War II', 'Weather in London']
    };
  }

  // 4. Live Crypto Prices (CoinGecko free CORS API)
  const CRYPTO_MAP = {
    bitcoin: 'bitcoin', btc: 'bitcoin',
    ethereum: 'ethereum', eth: 'ethereum',
    solana: 'solana', sol: 'solana',
    dogecoin: 'dogecoin', doge: 'dogecoin',
    xrp: 'ripple', ripple: 'ripple',
    cardano: 'cardano', ada: 'cardano',
    bnb: 'binancecoin', binance: 'binancecoin',
    litecoin: 'litecoin', ltc: 'litecoin',
    polkadot: 'polkadot', dot: 'polkadot',
    avalanche: 'avalanche-2', avax: 'avalanche-2',
    polygon: 'matic-network', matic: 'matic-network',
    chainlink: 'chainlink', link: 'chainlink',
    tron: 'tron', trx: 'tron',
    shiba: 'shiba-inu', shib: 'shiba-inu'
  };

  async function tryCryptoPrice(query, signal) {
    const q = query.trim().toLowerCase();
    const match = q.match(/(?:price|rate|value|worth|current|live|today|how\s+much\s+is)\b.*?\b(bitcoin|btc|ethereum|eth|solana|sol|dogecoin|doge|xrp|ripple|cardano|ada|bnb|litecoin|ltc|polkadot|dot|avalanche|avax|polygon|matic|chainlink|link|tron|trx|shiba|shib)\b/)
      || q.match(/^\b(bitcoin|btc|ethereum|eth|solana|sol|dogecoin|doge|xrp|ripple|cardano|ada|bnb|litecoin|ltc|polkadot|dot)\s*(?:price|rate|value|usd|inr|eur|today)?\??$/);
    if (!match) return null;

    const coinKey = match[1];
    const coinId = CRYPTO_MAP[coinKey];
    if (!coinId) return null;

    const url = `https://api.coingecko.com/api/v3/simple/price?ids=${coinId}&vs_currencies=usd,eur,inr&include_24hr_change=true`;
    const data = await fetchJsonCached(url, 60000, 6500, signal);
    const info = data?.[coinId];
    if (!info) return null;

    const displayName = coinId.replace(/-/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
    const usd = Number(info.usd);
    const eur = Number(info.eur);
    const inr = Number(info.inr);
    const chg = Number(info.usd_24h_change || 0);
    const chgStr = `${chg >= 0 ? '+' : ''}${chg.toFixed(2)}%`;

    return {
      markdown: `### ₿ Live ${displayName} Price\n\n| Currency | Live Price |\n| --- | --- |\n| **USD ($)** | **$${usd.toLocaleString('en-US', { maximumFractionDigits: usd < 1 ? 6 : 2 })}** |\n| **EUR (€)** | €${eur.toLocaleString('en-US', { maximumFractionDigits: eur < 1 ? 6 : 2 })} |\n| **INR (₹)** | ₹${inr.toLocaleString('en-IN', { maximumFractionDigits: inr < 1 ? 4 : 2 })} |\n| **24h Change** | **${chgStr}** |`,
      sourceLabel: 'CoinGecko Live Crypto',
      widget: {
        type: 'crypto',
        name: displayName,
        usd: '$' + usd.toLocaleString('en-US', { maximumFractionDigits: usd < 1 ? 6 : 2 }),
        inr: '₹' + inr.toLocaleString('en-IN', { maximumFractionDigits: inr < 1 ? 4 : 2 }),
        eur: '€' + eur.toLocaleString('en-US', { maximumFractionDigits: eur < 1 ? 6 : 2 }),
        change: chgStr,
        positive: chg >= 0
      },
      sources: [{ title: `CoinGecko: ${displayName}`, url: `https://www.coingecko.com/en/coins/${coinId}` }],
      followUps: ['Ethereum price today', 'Solana price today', '100 USD to INR', 'Latest crypto news']
    };
  }

  // 5. Live Currency Exchange Converter (open.er-api.com free CORS API)
  const CURR_ALIAS = {
    usd: 'USD', dollar: 'USD', dollars: 'USD', us: 'USD',
    inr: 'INR', rupee: 'INR', rupees: 'INR', rs: 'INR',
    eur: 'EUR', euro: 'EUR', euros: 'EUR',
    gbp: 'GBP', pound: 'GBP', pounds: 'GBP',
    jpy: 'JPY', yen: 'JPY',
    cny: 'CNY', yuan: 'CNY', rmb: 'CNY',
    aud: 'AUD', cad: 'CAD', chf: 'CHF', sgd: 'SGD',
    aed: 'AED', dirham: 'AED', sar: 'SAR', riyal: 'SAR',
    krw: 'KRW', won: 'KRW', brl: 'BRL', mxn: 'MXN',
    rub: 'RUB', zar: 'ZAR', try: 'TRY', thb: 'THB',
    myr: 'MYR', idr: 'IDR', php: 'PHP', pkr: 'PKR',
    bdt: 'BDT', lkr: 'LKR', npr: 'NPR', nzd: 'NZD',
    hkd: 'HKD', sek: 'SEK', nok: 'NOK', dkk: 'DKK', pln: 'PLN'
  };

  async function tryCurrencyConvert(query, signal) {
    const q = query.trim();
    const m = q.match(/^(?:convert\s+|what\s+is\s+|how\s+much\s+is\s+)?([\d.,]+)?\s*([a-zA-Z]{2,8})\s+(?:to|in|into|rate\s+in|exchange\s+rate\s+to)\s+([a-zA-Z]{2,8})(?:\s+today|\s+now|\s+rate)?\??$/i);
    if (!m) return null;

    const amount = m[1] ? parseFloat(m[1].replace(/,/g, '')) : 1;
    const from = CURR_ALIAS[m[2].toLowerCase()];
    const to = CURR_ALIAS[m[3].toLowerCase()];
    if (!from || !to || from === to || !Number.isFinite(amount)) return null;

    const url = `https://open.er-api.com/v6/latest/${from}`;
    const data = await fetchJsonCached(url, 300000, 6500, signal);
    const rate = data?.rates?.[to];
    if (!rate) return null;

    const out = amount * rate;
    const outStr = out.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const rateStr = rate.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 4 });

    return {
      markdown: `### 💱 Live Currency Conversion\n\n**${amount.toLocaleString('en-US')} ${from}** = **${outStr} ${to}**\n\n- **Live Rate:** \`1 ${from} = ${rateStr} ${to}\`\n- **Updated:** ${data.time_last_update_utc ? new Date(data.time_last_update_utc).toLocaleDateString() : 'Today'}`,
      sourceLabel: 'Live Exchange Rates',
      widget: { type: 'calc', expr: `${amount.toLocaleString('en-US')} ${from} → ${to}`, result: `${outStr} ${to}` },
      sources: [{ title: 'ExchangeRate-API (Open)', url: 'https://www.exchangerate-api.com/' }],
      followUps: [`1 ${to} to ${from}`, '100 USD to EUR', 'Bitcoin price today']
    };
  }

  global.Zynora = global.Zynora || {};
  global.Zynora.Live = {
    getLatestNews,
    getOnThisDay,
    tryCryptoPrice,
    tryCurrencyConvert,
    fetchWikiFeaturedFeed,
    fetchHackerNews
  };
})(window);
