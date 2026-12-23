/* ============================================================
   Zynora — Built-in Offline Knowledge Base & Datasets
   Provides instant, accurate fallback knowledge across domains,
   all 118 Periodic Table elements, world capitals, and starters.
   ============================================================ */

(function (global) {
  'use strict';

  const DOMAINS = [
    { label: 'Live News', icon: '📰', query: "What's today's latest news?" },
    { label: 'AI & Tech', icon: '🤖', query: 'Latest AI & tech news' },
    { label: 'Crypto', icon: '₿', query: 'Bitcoin price today' },
    { label: 'Currency', icon: '💱', query: '100 USD to INR' },
    { label: 'Science', icon: '⚛️', query: 'How does photosynthesis work?' },
    { label: 'Space', icon: '🚀', query: 'Tell me about Black holes' },
    { label: 'Geography', icon: '🌍', query: 'Tell me about India' },
    { label: 'Weather', icon: '🌤️', query: 'Weather in London' },
    { label: 'History', icon: '🏛️', query: 'On this day in history' },
    { label: 'Chemistry', icon: '🧪', query: 'element Carbon' },
    { label: 'Words', icon: '📖', query: 'define ephemeral' },
    { label: 'Math', icon: '📐', query: 'sqrt(144) + 15% of 200' }
  ];

  const STARTER_PROMPTS = [
    'Hi Zynora',
    'வணக்கம்',
    'नमस्ते',
    'Hola',
    "What's today's latest news?",
    'Bitcoin price today',
    '100 USD to INR',
    'Weather in Chennai',
    'Compare Earth vs Mars',
    'On this day in history'
  ];

  // Compact representation of all 118 elements:
  // [atomicNumber, symbol, name, atomicMass, category, phase, group, period]
  const ELEMENTS_RAW = [
    [1,'H','Hydrogen',1.008,'Reactive Nonmetal','Gas',1,1],
    [2,'He','Helium',4.0026,'Noble Gas','Gas',18,1],
    [3,'Li','Lithium',6.94,'Alkali Metal','Solid',1,2],
    [4,'Be','Beryllium',9.0122,'Alkaline Earth Metal','Solid',2,2],
    [5,'B','Boron',10.81,'Metalloid','Solid',13,2],
    [6,'C','Carbon',12.011,'Reactive Nonmetal','Solid',14,2],
    [7,'N','Nitrogen',14.007,'Reactive Nonmetal','Gas',15,2],
    [8,'O','Oxygen',15.999,'Reactive Nonmetal','Gas',16,2],
    [9,'F','Fluorine',18.998,'Halogen','Gas',17,2],
    [10,'Ne','Neon',20.180,'Noble Gas','Gas',18,2],
    [11,'Na','Sodium',22.990,'Alkali Metal','Solid',1,3],
    [12,'Mg','Magnesium',24.305,'Alkaline Earth Metal','Solid',2,3],
    [13,'Al','Aluminium',26.982,'Post-Transition Metal','Solid',13,3],
    [14,'Si','Silicon',28.085,'Metalloid','Solid',14,3],
    [15,'P','Phosphorus',30.974,'Reactive Nonmetal','Solid',15,3],
    [16,'S','Sulfur',32.06,'Reactive Nonmetal','Solid',16,3],
    [17,'Cl','Chlorine',35.45,'Halogen','Gas',17,3],
    [18,'Ar','Argon',39.948,'Noble Gas','Gas',18,3],
    [19,'K','Potassium',39.098,'Alkali Metal','Solid',1,4],
    [20,'Ca','Calcium',40.078,'Alkaline Earth Metal','Solid',2,4],
    [21,'Sc','Scandium',44.956,'Transition Metal','Solid',3,4],
    [22,'Ti','Titanium',47.867,'Transition Metal','Solid',4,4],
    [23,'V','Vanadium',50.942,'Transition Metal','Solid',5,4],
    [24,'Cr','Chromium',51.996,'Transition Metal','Solid',6,4],
    [25,'Mn','Manganese',54.938,'Transition Metal','Solid',7,4],
    [26,'Fe','Iron',55.845,'Transition Metal','Solid',8,4],
    [27,'Co','Cobalt',58.933,'Transition Metal','Solid',9,4],
    [28,'Ni','Nickel',58.693,'Transition Metal','Solid',10,4],
    [29,'Cu','Copper',63.546,'Transition Metal','Solid',11,4],
    [30,'Zn','Zinc',65.38,'Transition Metal','Solid',12,4],
    [31,'Ga','Gallium',69.723,'Post-Transition Metal','Solid',13,4],
    [32,'Ge','Germanium',72.630,'Metalloid','Solid',14,4],
    [33,'As','Arsenic',74.922,'Metalloid','Solid',15,4],
    [34,'Se','Selenium',78.971,'Reactive Nonmetal','Solid',16,4],
    [35,'Br','Bromine',79.904,'Halogen','Liquid',17,4],
    [36,'Kr','Krypton',83.798,'Noble Gas','Gas',18,4],
    [37,'Rb','Rubidium',85.468,'Alkali Metal','Solid',1,5],
    [38,'Sr','Strontium',87.62,'Alkaline Earth Metal','Solid',2,5],
    [39,'Y','Yttrium',88.906,'Transition Metal','Solid',3,5],
    [40,'Zr','Zirconium',91.224,'Transition Metal','Solid',4,5],
    [41,'Nb','Niobium',92.906,'Transition Metal','Solid',5,5],
    [42,'Mo','Molybdenum',95.95,'Transition Metal','Solid',6,5],
    [43,'Tc','Technetium',98,'Transition Metal','Solid',7,5],
    [44,'Ru','Ruthenium',101.07,'Transition Metal','Solid',8,5],
    [45,'Rh','Rhodium',102.91,'Transition Metal','Solid',9,5],
    [46,'Pd','Palladium',106.42,'Transition Metal','Solid',10,5],
    [47,'Ag','Silver',107.87,'Transition Metal','Solid',11,5],
    [48,'Cd','Cadmium',112.41,'Transition Metal','Solid',12,5],
    [49,'In','Indium',114.82,'Post-Transition Metal','Solid',13,5],
    [50,'Sn','Tin',118.71,'Post-Transition Metal','Solid',14,5],
    [51,'Sb','Antimony',121.76,'Metalloid','Solid',15,5],
    [52,'Te','Tellurium',127.60,'Metalloid','Solid',16,5],
    [53,'I','Iodine',126.90,'Halogen','Solid',17,5],
    [54,'Xe','Xenon',131.29,'Noble Gas','Gas',18,5],
    [55,'Cs','Caesium',132.91,'Alkali Metal','Solid',1,6],
    [56,'Ba','Barium',137.33,'Alkaline Earth Metal','Solid',2,6],
    [57,'La','Lanthanum',138.91,'Lanthanide','Solid',3,6],
    [58,'Ce','Cerium',140.12,'Lanthanide','Solid',3,6],
    [59,'Pr','Praseodymium',140.91,'Lanthanide','Solid',3,6],
    [60,'Nd','Neodymium',144.24,'Lanthanide','Solid',3,6],
    [61,'Pm','Promethium',145,'Lanthanide','Solid',3,6],
    [62,'Sm','Samarium',150.36,'Lanthanide','Solid',3,6],
    [63,'Eu','Europium',151.96,'Lanthanide','Solid',3,6],
    [64,'Gd','Gadolinium',157.25,'Lanthanide','Solid',3,6],
    [65,'Tb','Terbium',158.93,'Lanthanide','Solid',3,6],
    [66,'Dy','Dysprosium',162.50,'Lanthanide','Solid',3,6],
    [67,'Ho','Holmium',164.93,'Lanthanide','Solid',3,6],
    [68,'Er','Erbium',167.26,'Lanthanide','Solid',3,6],
    [69,'Tm','Thulium',168.93,'Lanthanide','Solid',3,6],
    [70,'Yb','Ytterbium',173.05,'Lanthanide','Solid',3,6],
    [71,'Lu','Lutetium',174.97,'Lanthanide','Solid',3,6],
    [72,'Hf','Hafnium',178.49,'Transition Metal','Solid',4,6],
    [73,'Ta','Tantalum',180.95,'Transition Metal','Solid',5,6],
    [74,'W','Tungsten',183.84,'Transition Metal','Solid',6,6],
    [75,'Re','Rhenium',186.21,'Transition Metal','Solid',7,6],
    [76,'Os','Osmium',190.23,'Transition Metal','Solid',8,6],
    [77,'Ir','Iridium',192.22,'Transition Metal','Solid',9,6],
    [78,'Pt','Platinum',195.08,'Transition Metal','Solid',10,6],
    [79,'Au','Gold',196.97,'Transition Metal','Solid',11,6],
    [80,'Hg','Mercury',200.59,'Transition Metal','Liquid',12,6],
    [81,'Tl','Thallium',204.38,'Post-Transition Metal','Solid',13,6],
    [82,'Pb','Lead',207.2,'Post-Transition Metal','Solid',14,6],
    [83,'Bi','Bismuth',208.98,'Post-Transition Metal','Solid',15,6],
    [84,'Po','Polonium',209,'Post-Transition Metal','Solid',16,6],
    [85,'At','Astatine',210,'Halogen','Solid',17,6],
    [86,'Rn','Radon',222,'Noble Gas','Gas',18,6],
    [87,'Fr','Francium',223,'Alkali Metal','Solid',1,7],
    [88,'Ra','Radium',226,'Alkaline Earth Metal','Solid',2,7],
    [89,'Ac','Actinium',227,'Actinide','Solid',3,7],
    [90,'Th','Thorium',232.04,'Actinide','Solid',3,7],
    [91,'Pa','Protactinium',231.04,'Actinide','Solid',3,7],
    [92,'U','Uranium',238.03,'Actinide','Solid',3,7],
    [93,'Np','Neptunium',237,'Actinide','Solid',3,7],
    [94,'Pu','Plutonium',244,'Actinide','Solid',3,7],
    [95,'Am','Americium',243,'Actinide','Solid',3,7],
    [96,'Cm','Curium',247,'Actinide','Solid',3,7],
    [97,'Bk','Berkelium',247,'Actinide','Solid',3,7],
    [98,'Cf','Californium',251,'Actinide','Solid',3,7],
    [99,'Es','Einsteinium',252,'Actinide','Solid',3,7],
    [100,'Fm','Fermium',257,'Actinide','Solid',3,7],
    [101,'Md','Mendelevium',258,'Actinide','Solid',3,7],
    [102,'No','Nobelium',259,'Actinide','Solid',3,7],
    [103,'Lr','Lawrencium',266,'Actinide','Solid',3,7],
    [104,'Rf','Rutherfordium',267,'Transition Metal','Solid',4,7],
    [105,'Db','Dubnium',268,'Transition Metal','Solid',5,7],
    [106,'Sg','Seaborgium',269,'Transition Metal','Solid',6,7],
    [107,'Bh','Bohrium',270,'Transition Metal','Solid',7,7],
    [108,'Hs','Hassium',277,'Transition Metal','Solid',8,7],
    [109,'Mt','Meitnerium',278,'Transition Metal','Solid',9,7],
    [110,'Ds','Darmstadtium',281,'Transition Metal','Solid',10,7],
    [111,'Rg','Roentgenium',282,'Transition Metal','Solid',11,7],
    [112,'Cn','Copernicium',285,'Transition Metal','Solid',12,7],
    [113,'Nh','Nihonium',286,'Post-Transition Metal','Solid',13,7],
    [114,'Fl','Flerovium',289,'Post-Transition Metal','Solid',14,7],
    [115,'Mc','Moscovium',290,'Post-Transition Metal','Solid',15,7],
    [116,'Lv','Livermorium',293,'Post-Transition Metal','Solid',16,7],
    [117,'Ts','Tennessine',294,'Halogen','Solid',17,7],
    [118,'Og','Oganesson',294,'Noble Gas','Solid',18,7]
  ];

  const ELEMENTS = ELEMENTS_RAW.map(e => ({
    number: e[0],
    symbol: e[1],
    name: e[2],
    mass: e[3],
    category: e[4],
    phase: e[5],
    group: e[6],
    period: e[7]
  }));

  function findElement(query) {
    if (!query) return null;
    const q = query.trim().toLowerCase().replace(/\baluminum\b/, 'aluminium').replace(/\bcesium\b/, 'caesium');
    const num = /^\d+$/.test(q) ? parseInt(q, 10) : NaN;
    if (!isNaN(num) && num >= 1 && num <= 118) {
      return ELEMENTS[num - 1];
    }
    return ELEMENTS.find(el =>
      el.name.toLowerCase() === q ||
      el.symbol.toLowerCase() === q
    ) || null;
  }

  // Offline quick-reference constants & curated encyclopedia entries
  const OFFLINE_TOPICS = [
    {
      title: 'Speed of light',
      keywords: ['speed of light', 'light speed', 'c constant'],
      category: 'Physics',
      summary: 'The speed of light in a vacuum (denoted **c**) is exactly **299,792,458 meters per second** (about **300,000 km/s** or **186,282 miles/s**).',
      details: [
        'It is a fundamental universal constant and the maximum speed at which information, energy, or matter can travel through space.',
        'Sunlight takes approximately **8 minutes and 20 seconds** to reach Earth.',
        'Since 1983, the **meter** itself has been defined by the distance light travels in vacuum in 1/299,792,458 of a second.',
        'Light slows down when passing through media like water (~225,000 km/s) or glass (~200,000 km/s).'
      ],
      related: ['Special relativity', 'Electromagnetic spectrum', 'Light-year', 'Albert Einstein']
    },
    {
      title: 'Quantum computing',
      keywords: ['quantum computing', 'quantum computer', 'qubit'],
      category: 'Technology & Physics',
      summary: '**Quantum computing** harnesses quantum-mechanical phenomena—primarily **superposition** and **entanglement**—to process information using **qubits** instead of classical bits.',
      details: [
        '**Classical bit:** Strictly `0` or `1`. **Qubit:** Can exist in a complex superposition of `0` and `1` simultaneously until measured.',
        '**Entanglement:** Links qubits so the state of one instantly correlates with the state of another, unlocking massive parallel state spaces.',
        '**Key applications:** Molecular & drug simulation, cryptography (e.g., Shor\'s algorithm), optimization problems, and materials science.',
        '**Current challenge:** Qubits are fragile and prone to **decoherence**, requiring extreme cooling and quantum error correction.'
      ],
      related: ['Quantum mechanics', 'Superposition', 'Cryptography', 'Artificial intelligence']
    },
    {
      title: 'Artificial intelligence',
      keywords: ['artificial intelligence', 'what is ai', 'machine learning', 'large language model', 'llm'],
      category: 'Computer Science',
      summary: '**Artificial Intelligence (AI)** is the field of computer science dedicated to creating systems capable of performing tasks that typically require human intelligence—such as reasoning, learning, perception, language understanding, and decision-making.',
      details: [
        '**Machine Learning (ML):** Systems learn statistical patterns from data instead of relying only on hard-coded rules.',
        '**Deep Learning:** Uses multi-layered neural networks inspired by biological brains for vision, speech, and language.',
        '**Large Language Models (LLMs):** Built on the **Transformer** architecture, trained on massive text corpora to predict and generate coherent language, code, and reasoning.',
        '**Core ethics topics:** Bias mitigation, factual reliability (hallucinations), privacy, safety, and human oversight.'
      ],
      related: ['Neural network', 'Transformer (deep learning)', 'Natural language processing', 'Alan Turing']
    },
    {
      title: 'Photosynthesis',
      keywords: ['photosynthesis', 'how do plants make food'],
      category: 'Biology',
      summary: '**Photosynthesis** is the biochemical process by which plants, algae, and cyanobacteria convert light energy into chemical energy stored in **glucose**, releasing **oxygen** as a byproduct.',
      details: [
        'Overall equation: `6 CO₂ + 6 H₂O + light energy → C₆H₁₂O₆ + 6 O₂`',
        '**Light-dependent reactions** occur in the thylakoid membranes of chloroplasts, splitting water to produce ATP, NADPH, and oxygen.',
        '**Calvin cycle (light-independent)** occurs in the stroma, fixing atmospheric CO₂ into glucose using ATP and NADPH.',
        'It forms the foundation of nearly all food webs and maintains Earth\'s oxygen-rich atmosphere.'
      ],
      related: ['Chloroplast', 'Cellular respiration', 'Carbon cycle', 'Plant cell']
    },
    {
      title: 'Solar System',
      keywords: ['solar system', 'planets in order', 'how many planets'],
      category: 'Astronomy',
      summary: 'Our **Solar System** consists of the Sun and all objects bound to it by gravity, including **8 planets**, dwarf planets (like Pluto), moons, asteroids, and comets.',
      details: [
        '**Order from the Sun:** 1. Mercury, 2. Venus, 3. Earth, 4. Mars, 5. Jupiter, 6. Saturn, 7. Uranus, 8. Neptune.',
        '**Terrestrial (rocky) planets:** Mercury, Venus, Earth, Mars.',
        '**Giant planets:** Jupiter and Saturn (gas giants); Uranus and Neptune (ice giants).',
        'Formed roughly **4.6 billion years ago** from the gravitational collapse of a giant interstellar molecular cloud.'
      ],
      related: ['Milky Way', 'Black hole', 'Sun', 'Exoplanet']
    },
    {
      title: 'Human body quick facts',
      keywords: ['human body facts', 'bones in human body', 'how many bones'],
      category: 'Biology & Health',
      summary: 'The adult human body typically contains **206 bones** (babies are born with around 270–300, which fuse as they grow), over **600 muscles**, and roughly **30–37 trillion cells**.',
      details: [
        '**Largest organ:** Skin. **Largest internal organ:** Liver.',
        '**Heart:** Beats around 60–100 times per minute at rest, pumping ~5 liters of blood per minute.',
        '**Brain:** Makes up ~2% of body weight yet consumes roughly 20% of the body\'s energy.',
        '**DNA:** Uncoiled from all cells, human DNA would stretch billions of kilometers.'
      ],
      related: ['Immune system', 'DNA', 'Circulatory system', 'Nervous system']
    },
    {
      title: 'Stoicism',
      keywords: ['stoicism', 'stoic philosophy'],
      category: 'Philosophy',
      summary: '**Stoicism** is an ancient Greek school of philosophy founded by **Zeno of Citium** in Athens (~300 BCE) that teaches virtue, reason, and emotional resilience in the face of what we cannot control.',
      details: [
        '**Dichotomy of control:** Focus energy only on your thoughts, choices, and actions—accept external events calmly.',
        '**Four cardinal virtues:** Wisdom, Courage, Justice, and Temperance (moderation).',
        '**Notable Stoic thinkers:** Marcus Aurelius (*Meditations*), Seneca (*Letters from a Stoic*), and Epictetus (*Enchiridion*).'
      ],
      related: ['Marcus Aurelius', 'Seneca', 'Epictetus', 'Aristotle']
    },
    {
      title: 'Physical constants',
      keywords: ['physical constants', 'gravitational constant', 'planck constant', 'avogadro'],
      category: 'Physics & Chemistry',
      summary: 'Fundamental physical constants anchor modern science and the SI unit system.',
      details: [
        '**Speed of light (c):** `299,792,458 m/s`',
        '**Planck constant (h):** `6.62607015 × 10⁻³⁴ J·s`',
        '**Gravitational constant (G):** `6.67430 × 10⁻¹¹ m³·kg⁻¹·s⁻²`',
        '**Avogadro constant (Nₐ):** `6.02214076 × 10²³ mol⁻¹`',
        '**Standard gravity (g):** `9.80665 m/s²`',
        '**Boltzmann constant (kᵦ):** `1.380649 × 10⁻²³ J/K`'
      ],
      related: ['SI base units', 'Physics', 'Speed of light', 'Quantum mechanics']
    },
    {
      title: 'Programming Languages Guide',
      keywords: ['best programming language', 'programming languages'],
      category: 'Technology',
      summary: 'Modern programming spans specialized languages tailored for web, systems, AI, mobile, and enterprise software.',
      details: [
        '**Python:** Data science, AI/ML, automation, backend web, scripting.',
        '**JavaScript / TypeScript:** Universal web frontend, Node.js backends, cross-platform apps.',
        '**C / C++ / Rust:** Operating systems, game engines, embedded systems, high-performance computing.',
        '**Java / Kotlin / C#:** Enterprise backends, Android (Kotlin), .NET & Unity (C#).',
        '**SQL:** Relational databases and structured analytics.',
        '**Go:** Cloud infrastructure, microservices, networking tools.'
      ],
      related: ['Python (programming language)', 'JavaScript', 'Rust (programming language)', 'Computer science']
    }
  ];

  const CAPITALS_FALLBACK = {
    'afghanistan':'Kabul','argentina':'Buenos Aires','australia':'Canberra','austria':'Vienna',
    'bangladesh':'Dhaka','belgium':'Brussels','brazil':'Brasília','canada':'Ottawa',
    'chile':'Santiago','china':'Beijing','colombia':'Bogotá','denmark':'Copenhagen',
    'egypt':'Cairo','ethiopia':'Addis Ababa','finland':'Helsinki','france':'Paris',
    'germany':'Berlin','greece':'Athens','india':'New Delhi','indonesia':'Jakarta',
    'iran':'Tehran','iraq':'Baghdad','ireland':'Dublin','israel':'Jerusalem',
    'italy':'Rome','japan':'Tokyo','kenya':'Nairobi','malaysia':'Kuala Lumpur',
    'mexico':'Mexico City','nepal':'Kathmandu','netherlands':'Amsterdam','new zealand':'Wellington',
    'nigeria':'Abuja','norway':'Oslo','pakistan':'Islamabad','peru':'Lima',
    'philippines':'Manila','poland':'Warsaw','portugal':'Lisbon','qatar':'Doha',
    'russia':'Moscow','saudi arabia':'Riyadh','singapore':'Singapore','south africa':'Pretoria (exec.) / Cape Town (leg.) / Bloemfontein (jud.)',
    'south korea':'Seoul','spain':'Madrid','sri lanka':'Sri Jayawardenepura Kotte','sweden':'Stockholm',
    'switzerland':'Bern','thailand':'Bangkok','turkey':'Ankara','ukraine':'Kyiv',
    'united arab emirates':'Abu Dhabi','uae':'Abu Dhabi','united kingdom':'London','uk':'London',
    'united states':'Washington, D.C.','usa':'Washington, D.C.','vietnam':'Hanoi'
  };

  function findOfflineTopic(query) {
    const q = (query || '').toLowerCase();
    return OFFLINE_TOPICS.find(t =>
      t.title.toLowerCase() === q ||
      t.keywords.some(k => q.includes(k))
    ) || null;
  }

  function findCapitalFallback(countryName) {
    const key = (countryName || '').trim().toLowerCase().replace(/^the\s+/, '');
    if (CAPITALS_FALLBACK[key]) {
      return { country: key.replace(/\b\w/g, c => c.toUpperCase()), capital: CAPITALS_FALLBACK[key] };
    }
    return null;
  }

  global.Zynora = global.Zynora || {};
  global.Zynora.Knowledge = {
    DOMAINS,
    STARTER_PROMPTS,
    ELEMENTS,
    OFFLINE_TOPICS,
    CAPITALS_FALLBACK,
    findElement,
    findOfflineTopic,
    findCapitalFallback
  };
})(window);
