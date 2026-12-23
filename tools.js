/* ============================================================
   Zynora — Built-in Exact Solvers & Utilities
   Safe recursive-descent math parser (no eval!), unit converter,
   date/time solver, finance/health calculators, number analyzer,
   and developer utilities (JSON / Base64).
   ============================================================ */

(function (global) {
  'use strict';

  function formatNum(n) {
    if (!Number.isFinite(n)) return String(n);
    if (Math.abs(n) !== 0 && (Math.abs(n) >= 1e13 || Math.abs(n) < 1e-8)) {
      return n.toExponential(6).replace(/\.?0+e/, 'e');
    }
    const rounded = Math.round(n * 1e10) / 1e10;
    return rounded.toLocaleString('en-US', { maximumFractionDigits: 10 });
  }

  // Safe recursive-descent math evaluator
  function evaluateMath(rawExpr) {
    let expr = String(rawExpr)
      .replace(/×/g, '*')
      .replace(/÷/g, '/')
      .replace(/[−–]/g, '-')
      .replace(/\bpi\b|π/gi, `(${Math.PI})`)
      .replace(/\be\b/g, `(${Math.E})`)
      .replace(/(\d+(?:\.\d+)?)\s*%\s*of\s*(-?\d+(?:\.\d+)?)/gi, '(($1/100)*$2)')
      .replace(/\^/g, '**')
      .replace(/\b(\d+(?:\.\d+)?)\s*%/g, '($1/100)')
      .replace(/,/g, '');

    // Tokenize
    const tokens = [];
    let i = 0;
    while (i < expr.length) {
      const ch = expr[i];
      if (/\s/.test(ch)) { i++; continue; }
      if (/[0-9.]/.test(ch)) {
        let num = '';
        while (i < expr.length && /[0-9.]/.test(expr[i])) num += expr[i++];
        if ((num.match(/\./g) || []).length > 1) throw new Error('Invalid number');
        tokens.push({ type: 'num', value: parseFloat(num) });
        continue;
      }
      if (/[a-zA-Z]/.test(ch)) {
        let id = '';
        while (i < expr.length && /[a-zA-Z]/.test(expr[i])) id += expr[i++];
        tokens.push({ type: 'fn', value: id.toLowerCase() });
        continue;
      }
      if (ch === '*' && expr[i + 1] === '*') {
        tokens.push({ type: 'op', value: '**' });
        i += 2;
        continue;
      }
      if ('+-*/()!'.includes(ch)) {
        tokens.push({ type: ch === '(' || ch === ')' ? ch : 'op', value: ch });
        i++;
        continue;
      }
      throw new Error('Unexpected character: ' + ch);
    }

    if (tokens.length === 0) throw new Error('Empty expression');

    let pos = 0;
    const peek = () => tokens[pos];
    const consume = () => tokens[pos++];

    function factorial(n) {
      if (n < 0 || !Number.isInteger(n) || n > 170) throw new Error('Factorial requires integer 0–170');
      let r = 1;
      for (let k = 2; k <= n; k++) r *= k;
      return r;
    }

    const FUNCS = {
      sqrt: x => Math.sqrt(x),
      cbrt: x => Math.cbrt(x),
      abs: x => Math.abs(x),
      round: x => Math.round(x),
      floor: x => Math.floor(x),
      ceil: x => Math.ceil(x),
      sin: x => Math.sin(x),
      cos: x => Math.cos(x),
      tan: x => Math.tan(x),
      sind: x => Math.sin(x * Math.PI / 180),
      cosd: x => Math.cos(x * Math.PI / 180),
      tand: x => Math.tan(x * Math.PI / 180),
      asin: x => Math.asin(x),
      acos: x => Math.acos(x),
      atan: x => Math.atan(x),
      ln: x => Math.log(x),
      log: x => Math.log10(x),
      log2: x => Math.log2(x),
      exp: x => Math.exp(x)
    };

    function parseExpr() {
      let left = parseTerm();
      while (peek() && peek().type === 'op' && (peek().value === '+' || peek().value === '-')) {
        const op = consume().value;
        const right = parseTerm();
        left = op === '+' ? left + right : left - right;
      }
      return left;
    }

    function parseTerm() {
      let left = parsePower();
      while (peek() && peek().type === 'op' && (peek().value === '*' || peek().value === '/')) {
        const op = consume().value;
        const right = parsePower();
        if (op === '/' && right === 0) throw new Error('Division by zero');
        left = op === '*' ? left * right : left / right;
      }
      return left;
    }

    function parsePower() {
      let base = parseUnary();
      if (peek() && peek().type === 'op' && peek().value === '**') {
        consume();
        const exp = parsePower();
        return Math.pow(base, exp);
      }
      return base;
    }

    function parseUnary() {
      if (peek() && peek().type === 'op' && peek().value === '-') {
        consume();
        return -parseUnary();
      }
      if (peek() && peek().type === 'op' && peek().value === '+') {
        consume();
        return parseUnary();
      }
      return parsePostfix();
    }

    function parsePostfix() {
      let val = parsePrimary();
      while (peek() && peek().type === 'op' && peek().value === '!') {
        consume();
        val = factorial(val);
      }
      return val;
    }

    function parsePrimary() {
      const t = peek();
      if (!t) throw new Error('Incomplete expression');
      if (t.type === 'num') {
        consume();
        return t.value;
      }
      if (t.type === 'fn') {
        consume();
        const fn = FUNCS[t.value];
        if (!fn) throw new Error('Unknown function: ' + t.value);
        if (!peek() || peek().type !== '(') throw new Error('Expected "(" after ' + t.value);
        consume();
        const arg = parseExpr();
        if (!peek() || peek().type !== ')') throw new Error('Missing closing ")"');
        consume();
        return fn(arg);
      }
      if (t.type === '(') {
        consume();
        const val = parseExpr();
        if (!peek() || peek().type !== ')') throw new Error('Missing closing ")"');
        consume();
        return val;
      }
      throw new Error('Invalid token');
    }

    const result = parseExpr();
    if (pos !== tokens.length) throw new Error('Unexpected trailing tokens');
    if (typeof result !== 'number' || Number.isNaN(result)) throw new Error('Math error');
    return result;
  }

  function tryMath(query) {
    const original = query.trim();
    const q = original
      .replace(/^(?:what\s+is|calculate|compute|solve|evaluate|find|=)\s+/i, '')
      .replace(/\?+$/, '')
      .trim();

    // Natural phrasing: "square root of X"
    const sqrtMatch = q.match(/^square\s+root\s+of\s+(-?[\d.,]+)$/i);
    if (sqrtMatch) {
      const v = parseFloat(sqrtMatch[1].replace(/,/g, ''));
      if (v >= 0) {
        const res = Math.sqrt(v);
        return buildCalcResult(`√${formatNum(v)}`, res, `The square root of **${formatNum(v)}** is **${formatNum(res)}**.`);
      }
    }

    // Percentage change: "percent change from A to B"
    const pctChange = q.match(/percent(?:age)?\s+(?:change|increase|decrease)\s+from\s+(-?[\d.,]+)\s+to\s+(-?[\d.,]+)/i);
    if (pctChange) {
      const a = parseFloat(pctChange[1].replace(/,/g, ''));
      const b = parseFloat(pctChange[2].replace(/,/g, ''));
      if (a !== 0) {
        const diff = b - a;
        const pct = (diff / Math.abs(a)) * 100;
        const dir = diff >= 0 ? 'increase' : 'decrease';
        return buildCalcResult(
          `${formatNum(a)} → ${formatNum(b)}`,
          `${diff >= 0 ? '+' : ''}${formatNum(pct)}%`,
          `From **${formatNum(a)}** to **${formatNum(b)}** is a **${formatNum(Math.abs(pct))}% ${dir}** (absolute difference: \`${diff >= 0 ? '+' : ''}${formatNum(diff)}\`).`
        );
      }
    }

    // Direct expression detection: must contain digits and an operator/function/percent
    const looksLikeMath =
      /^[\d\s+\-*/^().,%×÷−–!a-zπ]+$/i.test(q) &&
      /\d/.test(q) &&
      (/[+\-*/^×÷−–!%]/.test(q) || /\b(sqrt|cbrt|sin|cos|tan|sind|cosd|tand|asin|acos|atan|log|ln|log2|abs|round|floor|ceil|exp)\s*\(/i.test(q) || /\bof\b/i.test(q)) &&
      !/\b(19|20)\d{2}\s*-\s*(19|20)\d{2}\b/.test(q); // avoid year ranges

    if (!looksLikeMath) return null;
    // Reject normal sentences with unknown words
    const words = q.match(/[a-zA-Z]+/g) || [];
    const allowedWords = new Set(['of','pi','e','sqrt','cbrt','abs','round','floor','ceil','sin','cos','tan','sind','cosd','tand','asin','acos','atan','ln','log','log2','exp']);
    if (words.some(w => !allowedWords.has(w.toLowerCase()))) return null;

    try {
      const value = evaluateMath(q);
      return buildCalcResult(q, formatNum(value), `The calculated result is **${formatNum(value)}**.`);
    } catch {
      return null;
    }
  }

  function buildCalcResult(expr, resultStr, markdown) {
    return {
      markdown,
      sourceLabel: 'Math Solver',
      widget: { type: 'calc', expr, result: String(resultStr) },
      sources: [],
      followUps: ['Convert 100 km to miles', 'What is 20% of 350?', 'is 97 prime'],
      entity: {
        title: 'Math Engine',
        subtitle: 'Exact Built-in Calculator',
        summary: `Evaluated expression: ${expr} = ${resultStr}`,
        facts: [
          { label: 'Expression', value: expr },
          { label: 'Result', value: String(resultStr) },
          { label: 'Engine', value: 'Safe Recursive-Descent Parser' }
        ],
        related: ['Physical constants', 'is 2027 prime', 'convert 100 km to miles']
      }
    };
  }

  // Unit Converter
  const UNIT_DEFS = {
    length: {
      base: 'm',
      units: {
        m: 1, meter: 1, meters: 1, metre: 1, metres: 1,
        km: 1000, kilometer: 1000, kilometers: 1000, kilometre: 1000, kilometres: 1000,
        cm: 0.01, centimeter: 0.01, centimeters: 0.01,
        mm: 0.001, millimeter: 0.001, millimeters: 0.001,
        mi: 1609.344, mile: 1609.344, miles: 1609.344,
        yd: 0.9144, yard: 0.9144, yards: 0.9144,
        ft: 0.3048, foot: 0.3048, feet: 0.3048,
        in: 0.0254, inch: 0.0254, inches: 0.0254,
        nm: 1852, nmi: 1852
      }
    },
    mass: {
      base: 'kg',
      units: {
        kg: 1, kilogram: 1, kilograms: 1, kilo: 1, kilos: 1,
        g: 0.001, gram: 0.001, grams: 0.001,
        mg: 1e-6, milligram: 1e-6, milligrams: 1e-6,
        lb: 0.45359237, lbs: 0.45359237, pound: 0.45359237, pounds: 0.45359237,
        oz: 0.028349523125, ounce: 0.028349523125, ounces: 0.028349523125,
        t: 1000, tonne: 1000, tonnes: 1000, ton: 907.18474, tons: 907.18474
      }
    },
    volume: {
      base: 'l',
      units: {
        l: 1, liter: 1, liters: 1, litre: 1, litres: 1,
        ml: 0.001, milliliter: 0.001, milliliters: 0.001,
        gal: 3.785411784, gallon: 3.785411784, gallons: 3.785411784,
        qt: 0.946352946, quart: 0.946352946, quarts: 0.946352946,
        cup: 0.2365882365, cups: 0.2365882365,
        floz: 0.0295735296
      }
    },
    speed: {
      base: 'm/s',
      units: {
        'm/s': 1, mps: 1,
        'km/h': 1 / 3.6, kmh: 1 / 3.6, kph: 1 / 3.6,
        mph: 0.44704, 'mi/h': 0.44704,
        knot: 0.514444, knots: 0.514444
      }
    },
    data: {
      base: 'b',
      units: {
        b: 1, byte: 1, bytes: 1,
        kb: 1024, mb: 1024 ** 2, gb: 1024 ** 3, tb: 1024 ** 4, pb: 1024 ** 5
      }
    },
    time: {
      base: 's',
      units: {
        s: 1, sec: 1, secs: 1, second: 1, seconds: 1,
        min: 60, mins: 60, minute: 60, minutes: 60,
        h: 3600, hr: 3600, hrs: 3600, hour: 3600, hours: 3600,
        day: 86400, days: 86400,
        week: 604800, weeks: 604800,
        year: 31557600, years: 31557600
      }
    },
    area: {
      base: 'sqm',
      units: {
        sqm: 1, m2: 1,
        sqkm: 1e6, km2: 1e6,
        sqft: 0.09290304, ft2: 0.09290304,
        acre: 4046.8564224, acres: 4046.8564224,
        hectare: 10000, hectares: 10000, ha: 10000
      }
    }
  };

  function normTempUnit(u) {
    const k = u.toLowerCase().replace(/^°/, '');
    if (['c', 'celsius', 'centigrade'].includes(k)) return 'C';
    if (['f', 'fahrenheit'].includes(k)) return 'F';
    if (['k', 'kelvin'].includes(k)) return 'K';
    return null;
  }

  function tryUnitConvert(query) {
    const m = query.trim().match(/^(?:convert\s+|what\s+is\s+)?(-?[\d.,]+)\s*(°?[a-zA-Z/²2]+)\s+(?:to|in|into|as)\s+(°?[a-zA-Z/²2]+)\??$/i);
    if (!m) return null;

    const val = parseFloat(m[1].replace(/,/g, ''));
    const fromRaw = m[2].replace(/²/, '2');
    const toRaw = m[3].replace(/²/, '2');
    const from = fromRaw.toLowerCase();
    const to = toRaw.toLowerCase();

    // Temperature
    const tFrom = normTempUnit(fromRaw);
    const tTo = normTempUnit(toRaw);
    if (tFrom && tTo) {
      let c = val;
      if (tFrom === 'F') c = (val - 32) * 5 / 9;
      if (tFrom === 'K') c = val - 273.15;
      let out = c;
      if (tTo === 'F') out = (c * 9 / 5) + 32;
      if (tTo === 'K') out = c + 273.15;
      const expr = `${formatNum(val)}°${tFrom} → °${tTo}`;
      const res = `${formatNum(out)}°${tTo}`;
      return {
        markdown: `**${formatNum(val)} °${tFrom}** equals **${formatNum(out)} °${tTo}**.\n\n| Scale | Value |\n| --- | --- |\n| Celsius | ${formatNum(c)} °C |\n| Fahrenheit | ${formatNum(c * 9 / 5 + 32)} °F |\n| Kelvin | ${formatNum(c + 273.15)} K |`,
        sourceLabel: 'Unit Converter',
        widget: { type: 'calc', expr, result: res },
        sources: [],
        followUps: ['Convert 100 C to F', 'Convert 10 km to miles', 'Convert 150 lbs to kg']
      };
    }

    for (const [cat, def] of Object.entries(UNIT_DEFS)) {
      if (def.units[from] !== undefined && def.units[to] !== undefined) {
        const baseVal = val * def.units[from];
        const out = baseVal / def.units[to];
        const expr = `${formatNum(val)} ${fromRaw} → ${toRaw}`;
        const res = `${formatNum(out)} ${toRaw}`;
        return {
          markdown: `**${formatNum(val)} ${fromRaw}** = **${formatNum(out)} ${toRaw}**\n\n*Category:* ${cat.charAt(0).toUpperCase() + cat.slice(1)}`,
          sourceLabel: 'Unit Converter',
          widget: { type: 'calc', expr, result: res },
          sources: [],
          followUps: ['Convert 50 miles to km', 'Convert 2.5 kg to lbs', 'Convert 1024 MB to GB']
        };
      }
    }
    return null;
  }

  // Date, Time & Countdown solver
  function tryDateTime(query) {
    const q = query.trim().toLowerCase();
    const now = new Date();
    const dateOpts = { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' };

    if (/^(what('?s|\s+is)\s+the\s+)?(current\s+)?(time|date|day)(\s+is\s+it|\s+today|\s+now)?\??$/.test(q) || /^today'?s\s+date\??$/.test(q)) {
      const timeStr = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
      const dateStr = now.toLocaleDateString(undefined, dateOpts);
      const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Local Time';
      const startOfYear = new Date(now.getFullYear(), 0, 1);
      const dayOfYear = Math.floor((now - startOfYear) / 86400000) + 1;
      const isLeap = (now.getFullYear() % 4 === 0 && now.getFullYear() % 100 !== 0) || now.getFullYear() % 400 === 0;
      const nextNY = new Date(now.getFullYear() + 1, 0, 1);
      const daysLeft = Math.ceil((nextNY - now) / 86400000);

      return {
        markdown: `### Current Date & Time\n\n- **Date:** ${dateStr}\n- **Time:** ${timeStr}\n- **Time Zone:** \`${tz}\`\n- **Day of Year:** #${dayOfYear} (${daysLeft} days until ${now.getFullYear() + 1})\n- **Leap Year:** ${isLeap ? 'Yes' : 'No'}`,
        sourceLabel: 'Clock & Calendar',
        widget: { type: 'calc', expr: dateStr, result: timeStr },
        sources: [],
        followUps: ['How many days until New Year?', 'Weather in London', 'Tell me about Time zones']
      };
    }

    if (/days\s+(until|left\s+until|to)\s+new\s+year/i.test(q)) {
      const nextNY = new Date(now.getFullYear() + 1, 0, 1);
      const days = Math.ceil((nextNY - now) / 86400000);
      return {
        markdown: `There are **${days} days** remaining until **January 1, ${now.getFullYear() + 1}**.`,
        sourceLabel: 'Clock & Calendar',
        widget: { type: 'calc', expr: `Today → Jan 1, ${now.getFullYear() + 1}`, result: `${days} days` },
        sources: []
      };
    }

    return null;
  }

  // Number analyzer: prime check, factors, base conversion
  function tryNumberFacts(query) {
    const primeMatch = query.trim().match(/^is\s+(\d+)\s+(?:a\s+)?prime(?:\s+number)?\??$/i);
    if (primeMatch) {
      const n = parseInt(primeMatch[1], 10);
      if (n <= 1e10) {
        let isPrime = n > 1;
        let smallestFactor = null;
        if (n > 1) {
          for (let d = 2; d * d <= n; d++) {
            if (n % d === 0) {
              isPrime = false;
              smallestFactor = d;
              break;
            }
          }
        }
        const extra = `\n\n- **Binary:** \`${n.toString(2)}\`\n- **Hexadecimal:** \`0x${n.toString(16).toUpperCase()}\`\n- **Octal:** \`${n.toString(8)}\``;
        return {
          markdown: isPrime
            ? `Yes — **${n.toLocaleString()}** is a **prime number** (only divisible by 1 and ${n.toLocaleString()}).${extra}`
            : `No — **${n.toLocaleString()}** is **not prime**. Its smallest divisor greater than 1 is **${smallestFactor}** (\`${n} = ${smallestFactor} × ${n / smallestFactor}\`).${extra}`,
          sourceLabel: 'Number Analyzer',
          widget: { type: 'calc', expr: `Primality check: ${n}`, result: isPrime ? 'PRIME' : `÷ ${smallestFactor}` },
          sources: []
        };
      }
    }

    const baseMatch = query.trim().match(/^(?:convert\s+)?(\d+)\s+(?:to|in)\s+(binary|hex|hexadecimal|octal)\??$/i);
    if (baseMatch) {
      const n = parseInt(baseMatch[1], 10);
      const target = baseMatch[2].toLowerCase();
      const map = {
        binary: n.toString(2),
        hex: '0x' + n.toString(16).toUpperCase(),
        hexadecimal: '0x' + n.toString(16).toUpperCase(),
        octal: '0o' + n.toString(8)
      };
      return {
        markdown: `**${n.toLocaleString()}** in **${target}** is \`${map[target]}\`.\n\n| Base | Representation |\n| --- | --- |\n| Decimal (10) | \`${n}\` |\n| Binary (2) | \`${n.toString(2)}\` |\n| Octal (8) | \`${n.toString(8)}\` |\n| Hexadecimal (16) | \`${n.toString(16).toUpperCase()}\` |`,
        sourceLabel: 'Number Analyzer',
        widget: { type: 'calc', expr: `${n} → ${target}`, result: map[target] },
        sources: []
      };
    }

    return null;
  }

  // Developer utilities: JSON pretty print & Base64 encode/decode
  function tryDevTools(query) {
    const q = query.trim();
    const b64Enc = q.match(/^base64\s+encode\s+(.+)$/i);
    if (b64Enc) {
      try {
        const out = btoa(unescape(encodeURIComponent(b64Enc[1])));
        return {
          markdown: `### Base64 Encoded\n\`\`\`text\n${out}\n\`\`\``,
          sourceLabel: 'Developer Tool',
          sources: []
        };
      } catch { return null; }
    }
    const b64Dec = q.match(/^base64\s+decode\s+(.+)$/i);
    if (b64Dec) {
      try {
        const out = decodeURIComponent(escape(atob(b64Dec[1].trim())));
        return {
          markdown: `### Base64 Decoded\n\`\`\`text\n${out}\n\`\`\``,
          sourceLabel: 'Developer Tool',
          sources: []
        };
      } catch {
        return {
          markdown: 'That string does not appear to be valid Base64.',
          sourceLabel: 'Developer Tool',
          sources: []
        };
      }
    }
    if (/^format\s+json\s+/i.test(q)) {
      const raw = q.replace(/^format\s+json\s+/i, '');
      try {
        const pretty = JSON.stringify(JSON.parse(raw), null, 2);
        return {
          markdown: `### Formatted JSON (Valid)\n\`\`\`json\n${pretty}\n\`\`\``,
          sourceLabel: 'Developer Tool',
          sources: []
        };
      } catch (err) {
        return {
          markdown: `### Invalid JSON\nError: \`${err.message}\``,
          sourceLabel: 'Developer Tool',
          sources: []
        };
      }
    }
    return null;
  }

  function tryAllTools(query) {
    return (
      tryDateTime(query) ||
      tryUnitConvert(query) ||
      tryNumberFacts(query) ||
      tryDevTools(query) ||
      tryMath(query)
    );
  }

  global.Zynora = global.Zynora || {};
  global.Zynora.Tools = {
    tryAllTools,
    evaluateMath,
    formatNum
  };
})(window);
