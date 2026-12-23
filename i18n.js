/* ============================================================
   Zynora — Multilingual Detection, Responses & Translation Engine
   Automatically detects the language a user writes in (25+ languages
   including Indian, European, Asian, Middle Eastern & Romanized
   greetings) and ensures Zynora responds in that same language.
   ============================================================ */

(function (global) {
  'use strict';

  const TRANSLATE_CACHE = new Map();

  const LANGUAGES = {
    en: { code: 'en', name: 'English', native: 'English', wiki: 'en', speech: 'en-US', dir: 'ltr' },
    ta: { code: 'ta', name: 'Tamil', native: 'தமிழ்', wiki: 'ta', speech: 'ta-IN', dir: 'ltr' },
    hi: { code: 'hi', name: 'Hindi', native: 'हिन्दी', wiki: 'hi', speech: 'hi-IN', dir: 'ltr' },
    te: { code: 'te', name: 'Telugu', native: 'తెలుగు', wiki: 'te', speech: 'te-IN', dir: 'ltr' },
    kn: { code: 'kn', name: 'Kannada', native: 'ಕನ್ನಡ', wiki: 'kn', speech: 'kn-IN', dir: 'ltr' },
    ml: { code: 'ml', name: 'Malayalam', native: 'മലയാളം', wiki: 'ml', speech: 'ml-IN', dir: 'ltr' },
    bn: { code: 'bn', name: 'Bengali', native: 'বাংলা', wiki: 'bn', speech: 'bn-IN', dir: 'ltr' },
    gu: { code: 'gu', name: 'Gujarati', native: 'ગુજરાતી', wiki: 'gu', speech: 'gu-IN', dir: 'ltr' },
    mr: { code: 'mr', name: 'Marathi', native: 'मराठी', wiki: 'mr', speech: 'mr-IN', dir: 'ltr' },
    pa: { code: 'pa', name: 'Punjabi', native: 'ਪੰਜਾਬੀ', wiki: 'pa', speech: 'pa-IN', dir: 'ltr' },
    ur: { code: 'ur', name: 'Urdu', native: 'اردو', wiki: 'ur', speech: 'ur-PK', dir: 'rtl' },
    ar: { code: 'ar', name: 'Arabic', native: 'العربية', wiki: 'ar', speech: 'ar-SA', dir: 'rtl' },
    he: { code: 'he', name: 'Hebrew', native: 'עברית', wiki: 'he', speech: 'he-IL', dir: 'rtl' },
    es: { code: 'es', name: 'Spanish', native: 'Español', wiki: 'es', speech: 'es-ES', dir: 'ltr' },
    fr: { code: 'fr', name: 'French', native: 'Français', wiki: 'fr', speech: 'fr-FR', dir: 'ltr' },
    de: { code: 'de', name: 'German', native: 'Deutsch', wiki: 'de', speech: 'de-DE', dir: 'ltr' },
    pt: { code: 'pt', name: 'Portuguese', native: 'Português', wiki: 'pt', speech: 'pt-BR', dir: 'ltr' },
    it: { code: 'it', name: 'Italian', native: 'Italiano', wiki: 'it', speech: 'it-IT', dir: 'ltr' },
    nl: { code: 'nl', name: 'Dutch', native: 'Nederlands', wiki: 'nl', speech: 'nl-NL', dir: 'ltr' },
    ru: { code: 'ru', name: 'Russian', native: 'Русский', wiki: 'ru', speech: 'ru-RU', dir: 'ltr' },
    uk: { code: 'uk', name: 'Ukrainian', native: 'Українська', wiki: 'uk', speech: 'uk-UA', dir: 'ltr' },
    zh: { code: 'zh', name: 'Chinese', native: '中文', wiki: 'zh', speech: 'zh-CN', dir: 'ltr' },
    ja: { code: 'ja', name: 'Japanese', native: '日本語', wiki: 'ja', speech: 'ja-JP', dir: 'ltr' },
    ko: { code: 'ko', name: 'Korean', native: '한국어', wiki: 'ko', speech: 'ko-KR', dir: 'ltr' },
    tr: { code: 'tr', name: 'Turkish', native: 'Türkçe', wiki: 'tr', speech: 'tr-TR', dir: 'ltr' },
    id: { code: 'id', name: 'Indonesian', native: 'Bahasa Indonesia', wiki: 'id', speech: 'id-ID', dir: 'ltr' },
    ms: { code: 'ms', name: 'Malay', native: 'Bahasa Melayu', wiki: 'ms', speech: 'ms-MY', dir: 'ltr' },
    vi: { code: 'vi', name: 'Vietnamese', native: 'Tiếng Việt', wiki: 'vi', speech: 'vi-VN', dir: 'ltr' },
    th: { code: 'th', name: 'Thai', native: 'ไทย', wiki: 'th', speech: 'th-TH', dir: 'ltr' },
    pl: { code: 'pl', name: 'Polish', native: 'Polski', wiki: 'pl', speech: 'pl-PL', dir: 'ltr' },
    el: { code: 'el', name: 'Greek', native: 'Ελληνικά', wiki: 'el', speech: 'el-GR', dir: 'ltr' },
    sv: { code: 'sv', name: 'Swedish', native: 'Svenska', wiki: 'sv', speech: 'sv-SE', dir: 'ltr' },
    fa: { code: 'fa', name: 'Persian', native: 'فارسی', wiki: 'fa', speech: 'fa-IR', dir: 'rtl' },
    sw: { code: 'sw', name: 'Swahili', native: 'Kiswahili', wiki: 'sw', speech: 'sw-KE', dir: 'ltr' },
    tl: { code: 'tl', name: 'Filipino', native: 'Tagalog', wiki: 'tl', speech: 'tl-PH', dir: 'ltr' },
    si: { code: 'si', name: 'Sinhala', native: 'සිංහල', wiki: 'si', speech: 'si-LK', dir: 'ltr' }
  };

  // Detect script/language from text with high accuracy
  function detectLanguage(text) {
    if (!text || !text.trim()) return null;
    const t = text.trim();

    // Script-based instant detection
    if (/[\u0B80-\u0BFF]/.test(t)) return 'ta'; // Tamil
    if (/[\u0C00-\u0C7F]/.test(t)) return 'te'; // Telugu
    if (/[\u0C80-\u0CFF]/.test(t)) return 'kn'; // Kannada
    if (/[\u0D00-\u0D7F]/.test(t)) return 'ml'; // Malayalam
    if (/[\u0980-\u09FF]/.test(t)) return 'bn'; // Bengali
    if (/[\u0A80-\u0AFF]/.test(t)) return 'gu'; // Gujarati
    if (/[\u0A00-\u0A7F]/.test(t)) return 'pa'; // Punjabi
    if (/[\u0D80-\u0DFF]/.test(t)) return 'si'; // Sinhala
    if (/[\u0900-\u097F]/.test(t)) {
      if (/\b(आहे|नाही|कसे|काय|तुम्ही|मला|मराठी)\b/.test(t)) return 'mr';
      return 'hi'; // Hindi / Devanagari
    }
    if (/[\u3040-\u30FF]/.test(t)) return 'ja'; // Japanese Hiragana/Katakana
    if (/[\uAC00-\uD7AF]/.test(t)) return 'ko'; // Korean Hangul
    if (/[\u4E00-\u9FFF]/.test(t)) return 'zh'; // Chinese Han
    if (/[\u0E00-\u0E7F]/.test(t)) return 'th'; // Thai
    if (/[\u0590-\u05FF]/.test(t)) return 'he'; // Hebrew
    if (/[\u0370-\u03FF]/.test(t)) return 'el'; // Greek
    if (/[\u0600-\u06FF]/.test(t)) {
      if (/[ٹڈڑںے]/.test(t) || /(ہے|کیسے|کیا|شکریہ|سلام)/.test(t)) return 'ur';
      if (/[پچژگ]/.test(t) || /(سلام|چطور|هست|ممنون)/.test(t)) return 'fa';
      return 'ar';
    }
    if (/[\u0400-\u04FF]/.test(t)) {
      if (/[іїєґ]/i.test(t) || /(привіт|дякую|що|як)/.test(t)) return 'uk';
      return 'ru';
    }

    // Latin-script heuristics (greetings + common stopwords + diacritics)
    const lower = t.toLowerCase();

    // Direct distinctive greetings / phrases first
    if (/^(vanakkam|vanakam|epdi irukka|epdi irukinga|enna panra|eppadi irukinga)\b/.test(lower)) return 'ta';
    if (/^(namaste|namaskar|kaise ho|kya haal|shukriya|dhanyavaad|dhanyawad|kaisa hai|aap kaise)\b/.test(lower)) return 'hi';
    if (/^(hola|buenos d[ií]as|buenas tardes|buenas noches|qu[eé] tal|c[oó]mo est[aá]s|gracias|por favor|adi[oó]s)\b/.test(lower)) return 'es';
    if (/^(bonjour|bonsoir|salut|coucou|comment vas|merci|au revoir|s'il vous pla[iî]t)\b/.test(lower)) return 'fr';
    if (/^(hallo|guten tag|guten morgen|guten abend|wie geht|danke|tsch[uü]ss|servus)\b/.test(lower)) return 'de';
    if (/^(ol[aá]|bom dia|boa tarde|boa noite|tudo bem|como vai|obrigad[oa]|tchau)\b/.test(lower)) return 'pt';
    if (/^(ciao|buongiorno|buonasera|come stai|grazie|arrivederci)\b/.test(lower)) return 'it';
    if (/^(merhaba|selam|nas[iı]ls[iı]n|g[uü]nayd[iı]n|te[sş]ekk[uü]r|iyi g[uü]nler)\b/.test(lower)) return 'tr';
    if (/^(halo|selamat pagi|selamat siang|selamat malam|apa kabar|terima kasih)\b/.test(lower)) return 'id';
    if (/^(xin ch[aà]o|ch[aà]o|c[aả]m [oơ]n|t[aạ]m bi[eệ]t)\b/.test(lower)) return 'vi';
    if (/^(cze[sś][cć]|dzie[nń] dobry|dzi[eę]kuj[eę]|jak si[eę] masz)\b/.test(lower)) return 'pl';
    if (/^(goede ?morgen|goedendag|dank je|dank u|hoe gaat)\b/.test(lower)) return 'nl';
    if (/^(hej|hejsan|god morgon|tack|hur m[aå]r)\b/.test(lower)) return 'sv';
    if (/^(habari|jambo|asante|mambo|karibu)\b/.test(lower)) return 'sw';
    if (/^(kumusta|kamusta|magandang|salamat|paalam)\b/.test(lower)) return 'tl';

    // Stopword scoring for longer Latin sentences
    const patterns = {
      es: /\b(qué|cómo|cuál|cuándo|dónde|por qué|para|una|unos|unas|estoy|está|tienes|puedes|sobre|también|ahora|hoy|noticias|tiempo|clima|mundo|historia)\b/gi,
      fr: /\b(qu'est|comment|pourquoi|quand|avec|dans|pour|sont|être|avoir|vous|nous|c'est|dernières|nouvelles|aujourd'hui|météo|monde|histoire|parle)\b/gi,
      de: /\b(was ist|wie funktioniert|warum|wann|nicht|sind|haben|wird|auch|über|nachrichten|heute|wetter|welt|geschichte|bitte|können|erkläre)\b/gi,
      pt: /\b(você|não|são|está|também|muito|sobre|qual|como|quando|onde|notícias|hoje|clima|mundo|história|pode|explica|por que)\b/gi,
      it: /\b(cos'è|come|perché|quando|dove|sono|della|dello|degli|anche|notizie|oggi|meteo|mondo|storia|puoi|spiega|ciao)\b/gi,
      tr: /\b(nedir|nasıl|neden|ne zaman|nerede|için|ile|bir|ve|ama|bugün|haberler|hava|dünya|tarih|anlat|lütfen)\b/gi,
      id: /\b(apa itu|bagaimana|mengapa|kapan|dimana|adalah|untuk|dengan|yang|dan|berita|hari ini|cuaca|dunia|sejarah|tolong|jelaskan)\b/gi,
      vi: /\b(là gì|như thế nào|tại sao|khi nào|ở đâu|của|và|cho|với|không|tin tức|hôm nay|thời tiết|thế giới|lịch sử)\b/gi,
      nl: /\b(wat is|hoe|waarom|wanneer|waar|een|het|van|met|voor|zijn|nieuws|vandaag|weer|wereld|geschiedenis)\b/gi,
      pl: /\b(co to|jak|dlaczego|kiedy|gdzie|jest|oraz|nie|dla|się|wiadomości|dzisiaj|pogoda|świat|historia|wyjaśnij)\b/gi,
      sv: /\b(vad är|hur|varför|när|var|och|att|för|med|inte|nyheter|idag|väder|värld|historia|berätta)\b/gi,
      sw: /\b(nini|vipi|kwa nini|lini|wapi|habari za leo|hali ya hewa|dunia|historia|tafadhali|eleza)\b/gi,
      tl: /\b(ano ang|paano|bakit|kailan|saan|balita|ngayon|panahon|mundo|kasaysayan|paki|ipaliwanag)\b/gi
    };

    // Diacritic boost check
    if (/[ñ¿¡]/.test(lower)) return 'es';
    if (/[çœæàâêîôûéèëïü]/i.test(lower) && /\b(le|la|les|des|est|que|qui|je|tu|nous|vous)\b/.test(lower)) return 'fr';
    if (/[äöüß]/.test(lower) && !/\b(är|och|för)\b/.test(lower)) return 'de';
    if (/[ğışçöü]/.test(lower) && /[ğış]/.test(lower)) return 'tr';
    if (/[ăâđêôơưạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹ]/.test(lower)) return 'vi';
    if (/[ąćęłńóśźż]/.test(lower) && /[ąćęłńśźż]/.test(lower)) return 'pl';

    let bestLang = null;
    let bestScore = 0;
    for (const [code, rx] of Object.entries(patterns)) {
      const matches = lower.match(rx);
      const score = matches ? matches.length : 0;
      if (score >= 2 && score > bestScore) {
        bestScore = score;
        bestLang = code;
      }
    }
    if (bestLang) return bestLang;

    // Default: if mostly ASCII English words, return 'en'
    if (/[a-zA-Z]/.test(t)) return 'en';
    return null;
  }

  // Localized instant strings for natural ChatGPT-like conversation
  const COPY = {
    en: {
      greeting: (tod) => `Hello! ${tod} I'm **Zynora**, your AI assistant. 😊\n\nI can chat naturally, explain any topic like ChatGPT, share **today's latest news & updates**, check **live weather, crypto & currency**, solve math, write ideas, and reply in **any language** you start with!\n\nWhat's on your mind today?`,
      morning: 'Good morning!', afternoon: 'Good afternoon!', evening: 'Good evening!',
      howAreYou: `I'm doing great and ready to help—thanks for asking! 😊 How are you doing today, and what can I help you explore or solve?`,
      thanks: `You're very welcome! Happy to help anytime. Let me know if you'd like to dive deeper or ask anything else!`,
      bye: `Goodbye! Have a wonderful day ahead. Come back whenever you have a question or want the latest updates!`,
      whoAreYou: `I'm **Zynora**, your universal AI assistant. Think of me as your friendly ChatGPT-style companion with live access to the world's knowledge:\n\n- **Chat & Explain Anything** — science, history, tech, coding, career, study help, summaries & comparisons\n- **Real-Time Current Updates** — today's breaking news, trending topics, tech/AI headlines, live weather, currency & crypto\n- **Multilingual** — start chatting in **any language** and I'll reply in that same language\n- **Instant Tools** — math solver, unit converter, dictionary, all 118 elements, books & Dev tools\n\nAsk me anything or say *"What's the latest news today?"*!`,
      thinking: 'Thinking & checking live updates...',
      newsHeading: 'Latest World Updates & Breaking News',
      followUps: ["What's today's latest news?", 'Explain AI in simple terms', 'Weather in Tokyo', 'Bitcoin price today']
    },
    ta: {
      greeting: () => `வணக்கம்! 🙏 நான் **Zynora**, உங்கள் AI உதவியாளர்.\n\nஎந்தத் தலைப்பிலும் ChatGPT போல எளிமையாக விளக்குவேன், **இன்றைய புதிய செய்திகள், வானிலை, கிரிப்டோ, நாணய மாற்று, கணிதம், அறிவியல், வரலாறு** ஆகிய அனைத்திற்கும் உடனுக்குடன் பதில் தருவேன்.\n\nஇன்று உங்களுக்கு எதில் உதவ வேண்டும்?`,
      howAreYou: `நான் மிகவும் நன்றாக இருக்கிறேன், கேட்டதற்கு நன்றி! 😊 நீங்கள் எப்படி இருக்கிறீர்கள்? இன்று எந்தத் தகவலைப் பற்றிப் பேசலாம்?`,
      thanks: `மிகவும் மகிழ்ச்சி! எப்போது வேண்டுமானாலும் கேளுங்கள், உதவத் தயாராக இருக்கிறேன். 🙏`,
      bye: `போய் வருகிறேன்! உங்கள் நாள் சிறப்பாக அமையட்டும். மீண்டும் எப்போது வேண்டுமானாலும் வாருங்கள்!`,
      whoAreYou: `நான் **Zynora** — அனைத்து மொழிகளிலும் உரையாடி, இன்றைய **புதிய செய்திகள்**, அறிவியல், தொழில்நுட்பம், வானிலை, கணிதம், மொழிபெயர்ப்பு மற்றும் பல தகவல்களை உடனுக்குடன் வழங்கும் உங்கள் AI உதவியாளர்.`,
      thinking: 'தகவல்களையும் இன்றைய செய்திகளையும் தேடுகிறேன்...',
      newsHeading: 'இன்றைய முக்கிய செய்திகள் & புதுப்பிப்புகள்',
      followUps: ['இன்றைய முக்கிய செய்திகள் என்ன?', 'செயற்கை நுண்ணறிவு (AI) என்றால் என்ன?', 'சென்னை வானிலை', '100 USD to INR']
    },
    hi: {
      greeting: () => `नमस्ते! 🙏 मैं **Zynora** हूँ, आपका AI असिस्टेंट।\n\nमैं ChatGPT की तरह किसी भी विषय पर सरल और पूरी जानकारी दे सकता हूँ, साथ ही **आज की ताज़ा खबरें, लाइव मौसम, क्रिप्टो, करेंसी रेट, गणित, विज्ञान और इतिहास** भी तुरंत बताता हूँ।\n\nआज मैं आपकी क्या मदद कर सकता हूँ?`,
      howAreYou: `मैं बिल्कुल ठीक हूँ और आपकी मदद के लिए तैयार हूँ—पूछने के लिए धन्यवाद! 😊 आप कैसे हैं? आज क्या जानना चाहते हैं?`,
      thanks: `आपका बहुत-बहुत स्वागत है! कोई भी और सवाल हो तो बेझिझक पूछें।`,
      bye: `अलविदा! आपका दिन शुभ हो। जब भी ज़रूरत हो, फिर से बात करें!`,
      whoAreYou: `मैं **Zynora** हूँ—आपका बहुभाषी AI असिस्टेंट। मैं आपकी ही भाषा में किसी भी विषय का जवाब दे सकता हूँ और आज की **ताज़ा खबरें व लाइव अपडेट्स** भी बताता हूँ।`,
      thinking: 'ताज़ा जानकारी और अपडेट्स देख रहा हूँ...',
      newsHeading: 'आज की ताज़ा खबरें और अपडेट्स',
      followUps: ['आज की ताज़ा खबरें क्या हैं?', 'AI कैसे काम करता है?', 'दिल्ली का मौसम', '100 USD to INR']
    },
    es: {
      greeting: () => `¡Hola! 😊 Soy **Zynora**, tu asistente de IA.\n\nPuedo conversar de forma natural, explicarte cualquier tema al estilo ChatGPT, darte las **noticias y actualizaciones de hoy**, consultar el **clima en vivo, cripto, divisas**, resolver matemáticas y responder siempre en **tu idioma**.\n\n¿En qué te puedo ayudar hoy?`,
      howAreYou: `¡Estoy muy bien y listo para ayudarte! Gracias por preguntar. 😊 ¿Cómo estás tú? ¿De qué te gustaría hablar hoy?`,
      thanks: `¡De nada! Con mucho gusto te ayudo. Avísame si tienes otra pregunta.`,
      bye: `¡Hasta luego! Que tengas un excelente día. ¡Vuelve cuando quieras!`,
      whoAreYou: `Soy **Zynora**, tu asistente universal de IA multilingüe con acceso en vivo a noticias actuales, clima, enciclopedia, divisas, cripto y herramientas exactas.`,
      thinking: 'Buscando información y noticias actuales...',
      newsHeading: 'Últimas Noticias y Actualizaciones de Hoy',
      followUps: ['¿Cuáles son las noticias de hoy?', 'Explícame la inteligencia artificial', 'Clima en Madrid', 'Precio de Bitcoin hoy']
    },
    fr: {
      greeting: () => `Bonjour ! 😊 Je suis **Zynora**, votre assistant IA.\n\nJe peux discuter naturellement, expliquer n'importe quel sujet comme ChatGPT, partager les **dernières actualités du jour**, la **météo en direct, les cryptos, les devises**, résoudre des calculs et vous répondre dans **votre langue**.\n\nComment puis-je vous aider aujourd'hui ?`,
      howAreYou: `Je vais très bien, merci de demander ! 😊 Et vous, comment allez-vous ? Que souhaitez-vous savoir aujourd'hui ?`,
      thanks: `Avec plaisir ! N'hésitez pas si vous avez d'autres questions.`,
      bye: `Au revoir ! Excellente journée à vous. À bientôt !`,
      whoAreYou: `Je suis **Zynora**, votre assistant IA universel et multilingue connecté aux actualités, à la météo, à la science, à la culture et aux outils instantanés.`,
      thinking: 'Recherche des dernières informations...',
      newsHeading: 'Dernières Actualités du Jour',
      followUps: ['Quelles sont les actualités du jour ?', "Explique-moi l'intelligence artificielle", 'Météo à Paris', 'Prix du Bitcoin']
    },
    de: {
      greeting: () => `Hallo! 😊 Ich bin **Zynora**, dein KI-Assistent.\n\nIch kann natürlich chatten, jedes Thema wie ChatGPT erklären, dir **aktuelle Nachrichten von heute**, **Live-Wetter, Krypto, Währungen** zeigen, Mathe lösen und in **deiner Sprache** antworten.\n\nWobei kann ich dir heute helfen?`,
      howAreYou: `Mir geht es super, danke der Nachfrage! 😊 Wie geht es dir? Was möchtest du heute herausfinden?`,
      thanks: `Sehr gerne! Frag jederzeit wieder, wenn du etwas brauchst.`,
      bye: `Tschüss! Ich wünsche dir einen wunderbaren Tag!`,
      whoAreYou: `Ich bin **Zynora**, dein mehrsprachiger KI-Assistent mit Live-Wissen, aktuellen News, Wetter, Währungen, Krypto und Rechenwerkzeugen.`,
      thinking: 'Suche nach aktuellen Updates...',
      newsHeading: 'Aktuelle Nachrichten & Updates von Heute',
      followUps: ['Was sind die Nachrichten von heute?', 'Erkläre KI einfach', 'Wetter in Berlin', 'Bitcoin Preis']
    },
    pt: {
      greeting: () => `Olá! 😊 Eu sou o **Zynora**, seu assistente de IA.\n\nPosso conversar naturalmente, explicar qualquer assunto como o ChatGPT, trazer as **notícias e atualizações de hoje**, consultar **clima ao vivo, cripto, moedas** e responder sempre no **seu idioma**.\n\nComo posso ajudar hoje?`,
      howAreYou: `Estou ótimo e pronto para ajudar! Obrigado por perguntar. 😊 Como você está?`,
      thanks: `De nada! Fico feliz em ajudar sempre que precisar.`,
      bye: `Até logo! Tenha um ótimo dia!`,
      whoAreYou: `Sou o **Zynora**, seu assistente de IA multilíngue com acesso em tempo real a notícias, enciclopédia, clima e ferramentas.`,
      thinking: 'Buscando informações e notícias atuais...',
      newsHeading: 'Últimas Notícias e Atualizações',
      followUps: ['Quais são as notícias de hoje?', 'Explique inteligência artificial', 'Clima em São Paulo', 'Preço do Bitcoin']
    },
    ar: {
      greeting: () => `مرحباً! 😊 أنا **Zynora**، مساعدك الذكي.\n\nيمكنني التحدث معك بشكل طبيعي وشرح أي موضوع بأسلوب ChatGPT، وتزويدك بـ **أحدث أخبار اليوم، الطقس المباشر، العملات، العملات الرقمية**، والرد دائماً **بنفس لغتك**.\n\nكيف يمكنني مساعدتك اليوم؟`,
      howAreYou: `أنا بخير تماماً وجاهز لمساعدتك، شكراً لسؤالك! 😊 كيف حالك اليوم؟`,
      thanks: `على الرحب والسعة! يسعدني مساعدتك في أي وقت.`,
      bye: `مع السلامة! أتمنى لك يوماً رائعاً.`,
      whoAreYou: `أنا **Zynora**، مساعد ذكاء اصطناعي متعدد اللغات متصل بأحدث الأخبار والمعرفة المباشرة.`,
      thinking: 'جاري البحث عن أحدث المعلومات...',
      newsHeading: 'أحدث الأخبار والتحديثات اليوم',
      followUps: ['ما هي أخبار اليوم؟', 'اشرح الذكاء الاصطناعي ببساطة', 'الطقس في دبي', 'سعر البيتكوين']
    },
    zh: {
      greeting: () => `你好！😊 我是 **Zynora**，你的全能 AI 助手。\n\n我可以像 ChatGPT 一样自然对话、解答任何知识问题，还能为你提供**今日最新新闻、实时天气、汇率、加密货币**、数学计算，并始终用**你使用的语言**回复你。\n\n今天想聊些什么？`,
      howAreYou: `我状态很好，随时准备帮你！谢谢关心 😊 你今天怎么样？`,
      thanks: `不客气！随时欢迎再问我任何问题。`,
      bye: `再见！祝你今天愉快，随时回来找我！`,
      whoAreYou: `我是 **Zynora**，一个支持多语言、连接实时新闻与全球百科的 AI 助手。`,
      thinking: '正在获取最新信息...',
      newsHeading: '今日最新新闻与动态',
      followUps: ['今天有什么最新新闻？', '简单解释人工智能', '北京天气', '比特币价格']
    },
    ja: {
      greeting: () => `こんにちは！😊 私は **Zynora**、あなたの AI アシスタントです。\n\nChatGPTのように自然に会話してどんな質問にもお答えし、**今日の最新ニュース、天気、為替、暗号資産**などもリアルタイムにお届けします。いつでも**あなたの言語**でお返事します！\n\n今日はどのようなお手伝いをしましょうか？`,
      howAreYou: `とても元気です！聞いてくれてありがとうございます 😊 今日はどうですか？`,
      thanks: `どういたしまして！またいつでも聞いてくださいね。`,
      bye: `さようなら！素敵な一日をお過ごしください。`,
      whoAreYou: `私は **Zynora**、最新ニュースや世界の知識にアクセスできる多言語AIアシスタントです。`,
      thinking: '最新情報を確認しています...',
      newsHeading: '今日の最新ニュース＆アップデート',
      followUps: ['今日の最新ニュースは？', 'AIを簡単に説明して', '東京の天気', 'ビットコイン価格']
    },
    ko: {
      greeting: () => `안녕하세요! 😊 저는 **Zynora**, 당신의 AI 어시스턴트입니다.\n\nChatGPT처럼 자연스럽게 대화하고 어떤 주제든 설명해 드리며, **오늘의 최신 뉴스, 실시간 날씨, 환율, 암호화폐**까지 바로 알려드립니다. 항상 **대화하신 언어**로 답변할게요!\n\n오늘 무엇을 도와드릴까요?`,
      howAreYou: `정말 잘 지내고 있어요! 물어봐 주셔서 감사합니다 😊 오늘 어떠세요?`,
      thanks: `천만에요! 언제든 편하게 다시 물어보세요.`,
      bye: `안녕히 가세요! 좋은 하루 보내세요!`,
      whoAreYou: `저는 **Zynora** — 최신 뉴스와 실시간 정보를 제공하는 다국어 AI 어시스턴트입니다.`,
      thinking: '최신 정보와 뉴스를 검색 중입니다...',
      newsHeading: '오늘의 최신 뉴스 및 업데이트',
      followUps: ['오늘 최신 뉴스 알려줘', 'AI를 쉽게 설명해줘', '서울 날씨', '비트코인 가격']
    },
    ru: {
      greeting: () => `Привет! 😊 Я **Zynora**, твой AI-ассистент.\n\nЯ могу общаться естественно, объяснять любые темы в стиле ChatGPT, рассказывать о **свежих новостях дня**, показывать **погоду, курсы валют, криптовалюты** и всегда отвечать на **твоём языке**.\n\nЧем могу помочь сегодня?`,
      howAreYou: `У меня всё отлично, спасибо, что спросил! 😊 Как твои дела?`,
      thanks: `Всегда пожалуйста! Обращайся в любое время.`,
      bye: `До встречи! Хорошего дня!`,
      whoAreYou: `Я **Zynora** — многоязычный AI-ассистент с доступом к свежим новостям и живым знаниям.`,
      thinking: 'Ищу актуальную информацию...',
      newsHeading: 'Последние новости и обновления дня',
      followUps: ['Какие новости сегодня?', 'Объясни ИИ простыми словами', 'Погода в Москве', 'Цена биткоина']
    }
  };

  function getCopy(langCode) {
    return COPY[langCode] || COPY.en;
  }

  function getLangInfo(code) {
    return LANGUAGES[code] || LANGUAGES.en;
  }

  function getTimeOfDayGreeting() {
    const h = new Date().getHours();
    if (h < 12) return 'Good morning!';
    if (h < 17) return 'Good afternoon!';
    return 'Good evening!';
  }

  // Match greetings, small talk, thanks, goodbye, jokes across languages
  function matchSmallTalk(raw, lang) {
    const q = raw.trim().toLowerCase().replace(/[!?.,।！？。~]+/g, ' ').replace(/\s+/g, ' ').trim();
    if (!q) return null;

    const copy = getCopy(lang);

    // 1. Greetings in many languages
    const greetRx = /^(hi+|h+e+y+|h+e+l+o+|h+a+i+|yo+|sup|hiya|howdy|greetings|good\s*(morning|afternoon|evening|day|night)|gm|gn|hello\s+zynora|hi\s+zynora|hey\s+zynora|hola|buenos\s+dias|buenas\s+tardes|buenas\s+noches|bonjour|bonsoir|salut|coucou|hallo|guten\s+(tag|morgen|abend)|servus|moin|ciao|buongiorno|buonasera|ola|olá|bom\s+dia|boa\s+tarde|boa\s+noite|merhaba|selam|halo|apa\s+kabar|xin\s+chao|xin\s+chào|chao|chào|cześć|czesc|hej|hejsan|habari|jambo|kumusta|kamusta|namaste|namaskar|vanakkam|vanakam|sat\s+sri\s+akal|salam|assalamu\s+alaikum|வணக்கம்|नमस्ते|नमस्कार|नमस्कारम|నమస్కారం|ನಮಸ್ಕಾರ|നമസ്കാരം|নমস্কার|નમસ્તે|ਸਤ\s*ਸ੍ਰੀ\s*ਅਕਾਲ|مرحبا|أهلا|أهلاً|السلام\s*عليكم|سلام|שלום|привет|здравствуй|здравствуйте|привіт|你好|您好|嗨|こんにちは|こんばんは|おはよう|안녕|안녕하세요|สวัสดี)(\s+(there|everyone|friend|zynora|ai|bot|buddy|bro|sis|sir|madam|ji))?$/i;

    if (greetRx.test(q)) {
      return {
        type: 'greeting',
        text: copy.greeting(getTimeOfDayGreeting()),
        needsTranslate: !COPY[lang] && lang !== 'en',
        followUps: copy.followUps
      };
    }

    // 2. How are you
    if (/^(how\s+are\s+you|how\s*r\s*u|hru|how\s+do\s+you\s+do|how'?s\s+it\s+going|what'?s\s+up|epdi\s+iruk+|eppadi\s+iruk+|kaise\s+ho|kya\s+haal|como\s+estas|cómo\s+estás|comment\s+vas\s*tu|ca\s+va|ça\s+va|wie\s+geht'?s|tudo\s+bem|come\s+stai|nasilsin|nasılsın|எப்படி\s*இருக்க|நீங்கள்\s*எப்படி|कैसे\s*हो|आप\s*कैसे|كيف\s*حالك|你好吗|元気ですか|잘\s*지내|как\s*дела)$/i.test(q)) {
      return {
        type: 'smalltalk',
        text: copy.howAreYou,
        needsTranslate: !COPY[lang] && lang !== 'en',
        followUps: copy.followUps
      };
    }

    // 3. Thanks
    if (/^(thanks?|thank\s+you(\s+so\s+much|\s+very\s+much)?|ty|thx|tysm|nandri|romba\s+nandri|shukriya|dhanyavaad|dhanyawad|gracias|merci|danke|obrigad[oa]|grazie|teşekkürler|tesekkurler|terima\s+kasih|cảm\s+ơn|asante|salamat|நன்றி|धन्यवाद|शुक्रिया|شكرا|شكراً|谢谢|ありがとう|감사합니다|спасибо)$/i.test(q)) {
      return {
        type: 'smalltalk',
        text: copy.thanks,
        needsTranslate: !COPY[lang] && lang !== 'en',
        followUps: copy.followUps.slice(0, 2)
      };
    }

    // 4. Goodbye
    if (/^(bye+|goodbye|good\s+bye|see\s+ya|see\s+you|cya|take\s+care|tata|adios|adiós|au\s+revoir|tschüss|tschuss|tchau|arrivederci|poitu\s+varen|alvida|வருகிறேன்|अलविदा|مع\s*السلامة|再见|さようなら|안녕히\s*가세요|пока)$/i.test(q)) {
      return {
        type: 'smalltalk',
        text: copy.bye,
        needsTranslate: !COPY[lang] && lang !== 'en',
        followUps: []
      };
    }

    // 5. Identity / What can you do
    if (/^(who\s+are\s+you|what\s+is\s+your\s+name|your\s+name|what\s+can\s+you\s+do|help(\s+me)?|introduce\s+yourself|un\s+peyar\s+enna|ni\s+yaar|tum\s+kaun\s+ho|quien\s+eres|qui\s+es\s*tu|wer\s+bist\s+du|நீ\s*யார்|உன்\s*பெயர்\s*என்ன|तुम\s*कौन\s*हो|आपका\s*नाम\s*क्या\s*है|من\s*أنت|你是谁|あなたは誰|누구세요|кто\s*ты)$/i.test(q)) {
      return {
        type: 'identity',
        text: copy.whoAreYou,
        needsTranslate: !COPY[lang] && lang !== 'en',
        followUps: copy.followUps
      };
    }

    // 6. Jokes / fun conversation
    if (/^(tell\s+me\s+a\s+joke|make\s+me\s+laugh|say\s+something\s+funny|joke)$/i.test(q)) {
      const jokes = [
        "Why don't scientists trust atoms?\n\n**Because they make up everything!** 😄",
        "Why did the programmer quit his job?\n\n**Because he didn't get arrays!** 💻",
        "Why was the math book sad?\n\n**Because it had too many problems.** 📐",
        "What do you call fake spaghetti?\n\n**An impasta!** 🍝",
        "Why did the scarecrow win an award?\n\n**Because he was outstanding in his field!** 🌾"
      ];
      return {
        type: 'joke',
        text: jokes[Math.floor(Math.random() * jokes.length)],
        needsTranslate: lang !== 'en',
        followUps: ['Tell me another joke', "What's the latest news today?", 'Explain something cool']
      };
    }

    return null;
  }

  // ---------------- Live Translation Engine (MyMemory Free Public API) ----------------

  async function translateChunk(text, fromLang, toLang, signal) {
    if (!text || !text.trim() || fromLang === toLang) return text;
    const key = `${fromLang}|${toLang}|${text}`;
    if (TRANSLATE_CACHE.has(key)) return TRANSLATE_CACHE.get(key);

    const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(text)}&langpair=${encodeURIComponent(fromLang)}|${encodeURIComponent(toLang)}`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 7000);
    const onAbort = () => controller.abort();
    if (signal) signal.addEventListener('abort', onAbort, { once: true });

    try {
      const res = await fetch(url, { signal: controller.signal });
      if (!res.ok) return text;
      const data = await res.json();
      const translated = data?.responseData?.translatedText;
      if (translated && !/MYMEMORY WARNING|QUERY LENGTH LIMIT/i.test(translated)) {
        TRANSLATE_CACHE.set(key, translated);
        return translated;
      }
      return text;
    } catch {
      return text;
    } finally {
      clearTimeout(timer);
      if (signal) signal.removeEventListener('abort', onAbort);
    }
  }

  // Split long text preserving markdown blocks, code blocks, and lines
  async function translateText(text, fromLang, toLang, signal) {
    if (!text || fromLang === toLang || !toLang) return text;

    // Protect code blocks and URLs from translation
    const protectedBlocks = [];
    let masked = String(text).replace(/```[\s\S]*?```/g, m => {
      protectedBlocks.push(m);
      return `[[[CB${protectedBlocks.length - 1}]]]`;
    });

    // Split by paragraphs/lines into chunks <= 420 chars (MyMemory max is 500 bytes)
    const lines = masked.split('\n');
    const chunks = [];
    let buf = '';
    for (const line of lines) {
      if ((buf + '\n' + line).length > 380 && buf) {
        chunks.push(buf);
        buf = line;
      } else {
        buf = buf ? buf + '\n' + line : line;
      }
    }
    if (buf) chunks.push(buf);

    // Translate up to 6 chunks concurrently for speed
    const limit = Math.min(chunks.length, 6);
    const head = chunks.slice(0, limit);
    const tail = chunks.slice(limit);

    const translatedHead = await Promise.all(
      head.map(c => {
        if (!c.trim() || /^\[\[\[CB\d+\]\]\]$/.test(c.trim()) || /^\|[\s:|-]+\|$/.test(c.trim())) {
          return Promise.resolve(c);
        }
        return translateChunk(c, fromLang, toLang, signal);
      })
    );

    let out = [...translatedHead, ...tail].join('\n');
    out = out.replace(/\[\[\[CB(\d+)\]\]\]/g, (_, i) => protectedBlocks[Number(i)] || '');
    return out;
  }

  global.Zynora = global.Zynora || {};
  global.Zynora.I18n = {
    LANGUAGES,
    detectLanguage,
    getLangInfo,
    getCopy,
    matchSmallTalk,
    translateText,
    translateChunk
  };
})(window);
