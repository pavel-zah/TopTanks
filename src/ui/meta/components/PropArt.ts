// Крупные многоцветные SVG-иллюстрации для Frameless/Pop-Out кнопок:
// карта кампании (подарок, палатка, планшет, награда, ангар в венке) и Ангар (график, кубок, веер карт).
// Каждая иллюстрация — viewBox 0 0 96 96, стиль Hard-Edge Geometric 2.5D:
// объём через 3–4 плоские цветовые грани, блики-полигоны и плоские многогранные тени.

function svgWrap(body: string): string {
  return `<svg viewBox="0 0 96 96" aria-hidden="true" focusable="false">${body}</svg>`;
}

// --- Карта кампании ---------------------------------------------------------

/** «Ежедневный подарок»: гранёная красно-розовая коробка с жёсткой золотой лентой и бантом. */
export function dailyGiftArt(uid: string): string {
  return svgWrap(`
    <!-- гранёные лучи-вспышки -->
    <polygon points="48,48 6,18 12,8" fill="#fde68a" opacity="0.28"/>
    <polygon points="48,48 90,18 84,8" fill="#fde68a" opacity="0.28"/>
    <polygon points="48,48 4,56 4,46" fill="#fecdd3" opacity="0.25"/>
    <polygon points="48,48 92,56 92,46" fill="#fecdd3" opacity="0.25"/>
    <!-- плоская тень -->
    <polygon points="14,84 82,84 75,91 21,91" fill="#12071f" opacity="0.34"/>
    <polygon points="22,88 74,88 69,92 27,92" fill="#12071f" opacity="0.24"/>
    <!-- коробка -->
    <rect x="20" y="46" width="56" height="38" rx="2" fill="#f43f5e"/>
    <polygon points="21,47 34,47 34,83 21,83" fill="#fb7185"/>
    <polygon points="62,47 75,47 75,83 62,83" fill="#be123c"/>
    <polygon points="21,77 75,77 75,83 21,83" fill="#9f1239"/>
    <polygon points="22,48 75,48 75,51 22,51" fill="#7f1d1d" opacity="0.32"/>
    <polygon points="24,54 29,54 29,68 24,68" fill="#ffe4e6" opacity="0.72"/>
    <polygon points="24,72 27,72 27,78 24,78" fill="#ffe4e6" opacity="0.5"/>
    <rect x="20" y="46" width="56" height="38" rx="2" fill="none" stroke="#7f1d1d" stroke-width="2.2"/>
    <!-- крышка -->
    <rect x="15" y="31" width="66" height="17" rx="2" fill="#fb7185"/>
    <polygon points="16,32 80,32 80,37 16,37" fill="#fda4af"/>
    <polygon points="66,33 80,33 80,47 66,47" fill="#be123c"/>
    <polygon points="16,44 80,44 80,47 16,47" fill="#9f1239"/>
    <polygon points="18,34 32,34 28,38 18,38" fill="#fff1f2" opacity="0.85"/>
    <rect x="15" y="31" width="66" height="17" rx="2" fill="none" stroke="#7f1d1d" stroke-width="2.2"/>
    <!-- вертикальная лента -->
    <rect x="42" y="32" width="12" height="52" rx="1" fill="#fbbf24"/>
    <rect x="44" y="33" width="3" height="50" rx="1" fill="#fff9c4" opacity="0.9"/>
    <rect x="51" y="33" width="3" height="50" rx="1" fill="#d97706"/>
    <polygon points="44,80 54,80 54,84 44,84" fill="#b45309" opacity="0.6"/>
    <rect x="42" y="32" width="12" height="52" rx="1" fill="none" stroke="#92400e" stroke-width="1.6"/>
    <!-- угловатый бант -->
    <polygon points="41,37 45,40 40,49 35,46" fill="#f59e0b" stroke="#92400e" stroke-width="1.4"/>
    <polygon points="41,38 43,39 39,46 37,45" fill="#fde047"/>
    <polygon points="55,37 51,40 56,49 61,46" fill="#d97706" stroke="#92400e" stroke-width="1.4"/>
    <polygon points="54,39 52,40 56,46 58,45" fill="#fbbf24"/>
    <polygon points="46,31 38,19 28,12 21,19 27,28 39,33" fill="#fbbf24" stroke="#92400e" stroke-width="1.8"/>
    <polygon points="45,29 38,20 29,14 24,19 40,28" fill="#fde047"/>
    <polygon points="40,30 34,26 29,21 36,22 43,28" fill="#b45309" opacity="0.85"/>
    <polygon points="50,31 58,19 68,12 75,19 69,28 57,33" fill="#f59e0b" stroke="#92400e" stroke-width="1.8"/>
    <polygon points="51,29 58,20 67,14 72,19 56,28" fill="#fbbf24"/>
    <polygon points="56,30 62,26 67,21 60,22 53,28" fill="#92400e" opacity="0.8"/>
    <polygon points="48,27 53,31 53,36 48,40 43,36 43,31" fill="#fbbf24" stroke="#92400e" stroke-width="1.8"/>
    <polygon points="48,28 51,31 48,34 45,31" fill="#fff9c4"/>
    <polygon points="48,34 53,31 53,36 48,40" fill="#d97706"/>
    <!-- гранёные искры -->
    <polygon points="14,4 16.2,9.8 22,12 16.2,14.2 14,20 11.8,14.2 6,12 11.8,9.8" fill="#fde68a"/>
    <polygon points="82,3 83.8,8.2 89,10 83.8,11.8 82,17 80.2,11.8 75,10 80.2,8.2" fill="#fff7c2"/>
    <polygon points="9,62 11,65 9,68 7,65" fill="#fde68a" opacity="0.9"/>
    <polygon points="87,58 89,61 87,64 85,61" fill="#fecdd3" opacity="0.9"/>
    <polygon points="82,78 83.5,80 82,82 80.5,80" fill="#fde68a" opacity="0.8"/>
  `);
}

/** «Магазин»: полосатый тент, жёсткий прилавок, стопка гранёных монет и кристалл в тёмном проёме. */
export function shopTentArt(uid: string): string {
  return svgWrap(`
    <!-- гранёные лучи-вспышки -->
    <polygon points="48,46 4,28 2,10 16,18" fill="#fde68a" opacity="0.22"/>
    <polygon points="48,46 92,28 94,10 80,18" fill="#fde68a" opacity="0.22"/>
    <!-- плоская тень -->
    <polygon points="8,84 88,84 82,90 14,90" fill="#12071f" opacity="0.36"/>
    <polygon points="16,88 80,88 76,92 20,92" fill="#12071f" opacity="0.24"/>
    <!-- деревянные стойки -->
    <rect x="10" y="42" width="7" height="42" rx="1" fill="#8b4a1f"/>
    <rect x="11.5" y="43" width="2.5" height="40" rx="1" fill="#d9a05b" opacity="0.8"/>
    <rect x="14.5" y="43" width="2" height="40" rx="1" fill="#5b2a0f"/>
    <rect x="10" y="42" width="7" height="42" rx="1" fill="none" stroke="#3b1b0b" stroke-width="1.6"/>
    <rect x="79" y="42" width="7" height="42" rx="1" fill="#6b3414"/>
    <rect x="80" y="43" width="2" height="40" rx="1" fill="#b9773c"/>
    <rect x="83.5" y="43" width="2" height="40" rx="1" fill="#4b2209"/>
    <rect x="79" y="42" width="7" height="42" rx="1" fill="none" stroke="#3b1b0b" stroke-width="1.6"/>
    <!-- корпус палатки -->
    <polygon points="16,46 80,46 86,84 10,84" fill="#fde3b4" stroke="#4a2410" stroke-width="2.4"/>
    <polygon points="16,46 26,46 21,84 10,84" fill="#fffaf0"/>
    <polygon points="70,46 80,46 86,84 75,84" fill="#e9b872"/>
    <!-- тёмный проём -->
    <polygon points="24,50 72,50 76,78 20,78" fill="#231046" stroke="#4a2410" stroke-width="2"/>
    <polygon points="24,50 33,50 31,78 20,78" fill="#140726"/>
    <polygon points="63,50 72,50 76,78 66,78" fill="#3b1470"/>
    <polygon points="24,50 72,50 70,55 26,55" fill="#0d041d" opacity="0.8"/>
    <!-- монеты внутри палатки -->
    <polygon points="27.5,65.5 42.5,65.5 45,68 45,72 42.5,74.5 27.5,74.5 25,72 25,68" fill="#f59e0b" stroke="#78350f" stroke-width="1.3"/>
    <polygon points="27.5,66.5 42.5,66.5 44,68 26,68" fill="#fde047"/>
    <polygon points="26.5,69 29.5,69 29.5,72 27,72" fill="#fff9c4" opacity="0.8"/>
    <polygon points="40.5,69 44,69 44,72 41,72" fill="#d97706"/>
    <polygon points="27.5,60.5 42.5,60.5 45,63 45,67 42.5,69.5 27.5,69.5 25,67 25,63" fill="#f59e0b" stroke="#78350f" stroke-width="1.3"/>
    <polygon points="27.5,61.5 42.5,61.5 44,63 26,63" fill="#fde047"/>
    <polygon points="26.5,64 29.5,64 29.5,67 27,67" fill="#fff9c4" opacity="0.8"/>
    <polygon points="40.5,64 44,64 44,67 41,67" fill="#d97706"/>
    <polygon points="27.5,55.5 42.5,55.5 45,58 45,62 42.5,64.5 27.5,64.5 25,62 25,58" fill="#f59e0b" stroke="#78350f" stroke-width="1.3"/>
    <polygon points="27.5,56.5 42.5,56.5 44,58 26,58" fill="#fde047"/>
    <polygon points="26.5,59 29.5,59 29.5,62 27,62" fill="#fff9c4" opacity="0.8"/>
    <polygon points="40.5,59 44,59 44,62 41,62" fill="#d97706"/>
    <polygon points="27,49 29.5,46 40.5,46 43,49 43,55 40.5,58 29.5,58 27,55" fill="#fbbf24" stroke="#78350f" stroke-width="1.6"/>
    <polygon points="27.5,49.5 29.8,47 31,48.5 29,51 29,56 27.5,55" fill="#fde047"/>
    <polygon points="29.8,47 40.2,47 41.2,49 28.8,49" fill="#fff9c4"/>
    <polygon points="40.2,47 42.5,49.5 42.5,55 40.2,57 41,52" fill="#d97706"/>
    <polygon points="35,49 37,52 35,55 33,52" fill="#b45309" opacity="0.55"/>
    <!-- кристаллы внутри палатки -->
    <polygon points="63,48 68,56 66,70 63,74 60,70 58,56" fill="#d946ef" stroke="#581c87" stroke-width="1.4"/>
    <polygon points="63,49 58,56 60,70 63,74 60,69 58.5,57" fill="#f0abfc"/>
    <polygon points="63,49 65,56 63,64 61,56" fill="#fdf4ff" opacity="0.85"/>
    <polygon points="63,49 68,56 66,70 63,74 64,58" fill="#7e22ce"/>
    <polygon points="60,70 63,74 66,70 63,71.5" fill="#581c87"/>
    <polygon points="60.5,58 62,58 61.5,66 60.5,65" fill="#ffffff" opacity="0.75"/>
    <polygon points="71,58 75,63 74,71 71,74 69,71 68,63" fill="#c084fc" stroke="#581c87" stroke-width="1.2"/>
    <polygon points="71,59 69,63 70,71 71,73" fill="#e9d5ff"/>
    <polygon points="71,59 75,63 74,71 71,73" fill="#9333ea"/>
    <!-- полосатый тент -->
    <polygon points="4,44 26,14 70,14 92,44" fill="#fff7e6"/>
    <polygon points="26,14 33.3,14 18.7,44 4,44" fill="#fff7e6"/>
    <polygon points="33.3,14 40.7,14 33.3,44 18.7,44" fill="#ef4444"/>
    <polygon points="40.7,14 48,14 48,44 33.3,44" fill="#fff1dc"/>
    <polygon points="48,14 55.3,14 62.7,44 48,44" fill="#dc2626"/>
    <polygon points="55.3,14 62.7,14 77.3,44 62.7,44" fill="#f5d9ac"/>
    <polygon points="62.7,14 70,14 92,44 77.3,44" fill="#b91c1c"/>
    <polygon points="26,14 70,14 67,19 29,19" fill="#ffffff" opacity="0.35"/>
    <polygon points="4,44 26,14 70,14 92,44" fill="none" stroke="#4a2410" stroke-width="2.4"/>
    <!-- зубчатые фестоны под тентом -->
    <polygon points="4,44 18.7,44 11.3,51" fill="#fff7e6" stroke="#4a2410" stroke-width="1.4"/>
    <polygon points="18.7,44 33.3,44 26,51" fill="#ef4444" stroke="#4a2410" stroke-width="1.4"/>
    <polygon points="33.3,44 48,44 40.7,51" fill="#fff1dc" stroke="#4a2410" stroke-width="1.4"/>
    <polygon points="48,44 62.7,44 55.3,51" fill="#dc2626" stroke="#4a2410" stroke-width="1.4"/>
    <polygon points="62.7,44 77.3,44 70,51" fill="#f5d9ac" stroke="#4a2410" stroke-width="1.4"/>
    <polygon points="77.3,44 92,44 84.7,51" fill="#b91c1c" stroke="#4a2410" stroke-width="1.4"/>
    <!-- золотой навершие-ромб -->
    <polygon points="48,5 53,11 48,17 43,11" fill="#fbbf24" stroke="#78350f" stroke-width="1.4"/>
    <polygon points="48,6 43.5,11 48,12" fill="#fde047"/>
    <polygon points="48,6 52.5,11 48,12" fill="#d97706"/>
    <!-- жёсткий прилавок -->
    <polygon points="8,72 88,72 92,80 4,80" fill="#c98545" stroke="#3b1b0b" stroke-width="2.2"/>
    <polygon points="10,73 86,73 88,76 8,76" fill="#e8b06a"/>
    <polygon points="8,72 14,72 10,80 4,80" fill="#d9a05b" opacity="0.7"/>
    <polygon points="78,72 88,72 92,80 82,80" fill="#9a5a25" opacity="0.85"/>
    <polygon points="12,73 30,73 26,75 12,75" fill="#ffffff" opacity="0.4"/>
    <polygon points="4,80 92,80 90,86 6,86" fill="#7c3f1a" stroke="#3b1b0b" stroke-width="2.2"/>
    <polygon points="6,80 90,80 90,82 6,82" fill="#b9773c" opacity="0.8"/>
    <polygon points="6,84 90,84 90,86 6,86" fill="#4b2209" opacity="0.8"/>
    <rect x="24" y="80" width="1.5" height="6" rx="1" fill="#4b2209" opacity="0.45"/>
    <rect x="47" y="80" width="1.5" height="6" rx="1" fill="#4b2209" opacity="0.45"/>
    <rect x="70" y="80" width="1.5" height="6" rx="1" fill="#4b2209" opacity="0.45"/>
    <polygon points="10,81 28,81 26,83 10,83" fill="#ffffff" opacity="0.2"/>
    <!-- гранёные искры -->
    <polygon points="12,3 14,8.5 19.5,10.5 14,12.5 12,18 10,12.5 4.5,10.5 10,8.5" fill="#fde68a"/>
    <polygon points="84,4 86,9 91,11 86,13 84,18 82,13 77,11 82,9" fill="#fff7c2" opacity="0.95"/>
    <polygon points="7,28 9,31.5 7,35 5,31.5" fill="#fff7c2" opacity="0.9"/>
    <polygon points="89,28 91,31.5 89,35 87,31.5" fill="#fde68a" opacity="0.9"/>
  `);
}

/** «Миссии»: гранёный планшет со строками-задачами, чекбоксами и зелёным щитом-бейджем. */
export function missionsTabletArt(uid: string): string {
  return svgWrap(`
    <!-- гранёные лучи-вспышки -->
    <polygon points="12,30 4,12 14,16" fill="#60a5fa" opacity="0.22"/>
    <polygon points="84,30 92,12 82,16" fill="#60a5fa" opacity="0.22"/>
    <polygon points="10,64 4,78 13,72" fill="#86efac" opacity="0.18"/>
    <!-- плоская тень -->
    <polygon points="16,86 80,86 73,92 23,92" fill="#12071f" opacity="0.32"/>
    <polygon points="24,89 72,89 68,93 28,93" fill="#12071f" opacity="0.2"/>
    <g transform="rotate(-4 48 48)">
      <!-- синяя доска -->
      <rect x="19" y="15" width="58" height="67" rx="3" fill="#2563eb"/>
      <polygon points="20,16 27,16 27,81 20,81" fill="#3b82f6"/>
      <polygon points="70,16 76,16 76,81 70,81" fill="#1e3a8a"/>
      <polygon points="21,77 76,77 76,81 21,81" fill="#172554"/>
      <polygon points="21,16 76,16 76,20 21,20" fill="#93c5fd" opacity="0.6"/>
      <polygon points="21,22 23.5,22 23.5,74 21,74" fill="#ffffff" opacity="0.3"/>
      <rect x="19" y="15" width="58" height="67" rx="3" fill="none" stroke="#0f172a" stroke-width="2.2"/>
      <!-- лист бумаги -->
      <rect x="25" y="22" width="45" height="55" rx="2" fill="#f8fafc"/>
      <polygon points="26,23 69,23 69,27 26,27" fill="#ffffff"/>
      <polygon points="64,23 69,23 69,76 64,76" fill="#e2e8f0"/>
      <polygon points="26,73 69,73 69,76 26,76" fill="#cbd5e1"/>
      <polygon points="62,23 69,23 69,30" fill="#cbd5e1" stroke="#94a3b8" stroke-width="1"/>
      <rect x="25" y="22" width="45" height="55" rx="2" fill="none" stroke="#94a3b8" stroke-width="1.6"/>
      <!-- золотой зажим -->
      <rect x="35" y="8" width="24" height="14" rx="2" fill="#fbbf24"/>
      <polygon points="36,9 58,9 58,12 36,12" fill="#fde047"/>
      <polygon points="53,10 58,10 58,21 53,21" fill="#d97706"/>
      <polygon points="37,19 58,19 58,21 37,21" fill="#b45309"/>
      <polygon points="37,10 44,10 41,13 37,13" fill="#fffde7" opacity="0.85"/>
      <polygon points="47,11 50,15 47,19 44,15" fill="#fff9c4" stroke="#92400e" stroke-width="1"/>
      <rect x="35" y="8" width="24" height="14" rx="2" fill="none" stroke="#92400e" stroke-width="1.8"/>
      <!-- заголовок -->
      <rect x="30" y="28" width="33" height="4.5" rx="1" fill="#2563eb"/>
      <rect x="31" y="29" width="10" height="1.5" rx="1" fill="#93c5fd" opacity="0.8"/>
      <rect x="30" y="35" width="22" height="2.5" rx="1" fill="#94a3b8" opacity="0.65"/>
      <!-- строка 1 -->
      <rect x="30" y="42" width="9" height="9" rx="1.5" fill="#38bdf8" stroke="#0369a1" stroke-width="1.4"/>
      <rect x="31" y="43" width="5" height="1.5" rx="1" fill="#bae6fd" opacity="0.85"/>
      <path d="M32.2 46.4 L34.6 48.8 L38.2 44.2" fill="none" stroke="#ffffff" stroke-width="2.2"/>
      <rect x="43" y="44" width="22" height="3.5" rx="1" fill="#64748b" opacity="0.55"/>
      <rect x="43" y="44" width="8" height="3.5" rx="1" fill="#334155" opacity="0.55"/>
      <!-- строка 2 -->
      <rect x="30" y="55" width="9" height="9" rx="1.5" fill="#a78bfa" stroke="#5b21b6" stroke-width="1.4"/>
      <rect x="31" y="56" width="5" height="1.5" rx="1" fill="#ede9fe" opacity="0.85"/>
      <path d="M32.2 59.4 L34.6 61.8 L38.2 57.2" fill="none" stroke="#ffffff" stroke-width="2.2"/>
      <rect x="43" y="57" width="17" height="3.5" rx="1" fill="#64748b" opacity="0.5"/>
      <!-- строка 3 -->
      <rect x="30" y="68" width="9" height="9" rx="1.5" fill="#e2e8f0" stroke="#64748b" stroke-width="1.4"/>
      <rect x="31" y="69" width="5" height="1.5" rx="1" fill="#ffffff" opacity="0.8"/>
      <rect x="43" y="70" width="20" height="3.5" rx="1" fill="#64748b" opacity="0.45"/>
    </g>
    <!-- зелёный гранёный щит-бейдж -->
    <polygon points="70,46 87,52 84,72 70,86 56,72 53,52" fill="#22c55e"/>
    <polygon points="70,48 56,53.5 58,70 70,83" fill="#4ade80"/>
    <polygon points="70,48 85,53.5 82,70 70,83" fill="#16a34a"/>
    <polygon points="56,72 70,86 70,83 58,70" fill="#15803d"/>
    <polygon points="70,48 85,53.5 71,55.5" fill="#86efac" opacity="0.9"/>
    <polygon points="58.5,57 64,54.5 61,65 58.5,64" fill="#ffffff" opacity="0.38"/>
    <polygon points="70,46 87,52 84,72 70,86 56,72 53,52" fill="none" stroke="#14532d" stroke-width="2.4"/>
    <polygon points="70,51.5 82.5,56 80.5,70 70,81 59.5,70 57.5,56" fill="none" stroke="#bbf7d0" stroke-width="1.3" opacity="0.5"/>
    <path d="M59.5 67.5 L67 75 L82.5 58" fill="none" stroke="#14532d" stroke-width="5.4" opacity="0.35"/>
    <path d="M59 66 L67 73.5 L81.5 57" fill="none" stroke="#ffffff" stroke-width="5"/>
    <path d="M59.5 65.5 L67 72.5 L80.5 57" fill="none" stroke="#dcfce7" stroke-width="1.6" opacity="0.8"/>
    <!-- гранёные искры -->
    <polygon points="13,5 15.2,11.8 22,14 15.2,16.2 13,23 10.8,16.2 4,14 10.8,11.8" fill="#fde68a"/>
    <polygon points="13,9 15,14 13,19 11,14" fill="#fffde7" opacity="0.8"/>
    <polygon points="85,26 88,31 85,36 82,31" fill="#bae6fd"/>
    <polygon points="13,74 16,78 13,82 10,78" fill="#86efac" opacity="0.9"/>
    <polygon points="89,42 91,45 89,48 87,45" fill="#fde68a" opacity="0.85"/>
  `);
}

/** «Награда»: фиолетовая гранёная коробка с золотой лентой и бантом, стопка гранёных монет. */
export function rewardChestArt(uid: string): string {
  return svgWrap(`
    <!-- гранёные лучи-вспышки -->
    <polygon points="48,46 4,16 10,6" fill="#fde68a" opacity="0.25"/>
    <polygon points="48,46 92,16 86,6" fill="#fde68a" opacity="0.25"/>
    <polygon points="48,46 2,60 2,48" fill="#c4b5fd" opacity="0.25"/>
    <polygon points="48,46 94,60 94,48" fill="#c4b5fd" opacity="0.25"/>
    <!-- плоская тень -->
    <polygon points="8,84 88,84 81,91 15,91" fill="#12071f" opacity="0.34"/>
    <polygon points="28,88 76,88 71,92 33,92" fill="#12071f" opacity="0.22"/>
    <!-- коробка -->
    <rect x="12" y="46" width="42" height="37" rx="2" fill="#8b5cf6"/>
    <polygon points="13,47 22,47 22,82 13,82" fill="#a78bfa"/>
    <polygon points="44,47 53,47 53,82 44,82" fill="#6d28d9"/>
    <polygon points="13,77 53,77 53,82 13,82" fill="#4c1d95"/>
    <polygon points="13,48 53,48 53,51 13,51" fill="#2e1065" opacity="0.4"/>
    <polygon points="15,53 19,53 19,66 15,66" fill="#ede9fe" opacity="0.65"/>
    <rect x="12" y="46" width="42" height="37" rx="2" fill="none" stroke="#3b0764" stroke-width="2.2"/>
    <!-- крышка -->
    <rect x="8" y="32" width="49" height="15" rx="2" fill="#a78bfa"/>
    <polygon points="9,33 56,33 56,37 9,37" fill="#c4b5fd"/>
    <polygon points="46,34 56,34 56,46 46,46" fill="#7c3aed"/>
    <polygon points="9,43 56,43 56,46 9,46" fill="#4c1d95"/>
    <polygon points="11,35 26,35 22,39 11,39" fill="#ffffff" opacity="0.8"/>
    <rect x="8" y="32" width="49" height="15" rx="2" fill="none" stroke="#3b0764" stroke-width="2.2"/>
    <!-- лента -->
    <rect x="28" y="32" width="10" height="51" rx="1" fill="#fbbf24"/>
    <rect x="30" y="33" width="3" height="49" rx="1" fill="#fff9c4" opacity="0.9"/>
    <rect x="35" y="33" width="2.5" height="49" rx="1" fill="#d97706"/>
    <rect x="28" y="32" width="10" height="51" rx="1" fill="none" stroke="#92400e" stroke-width="1.5"/>
    <!-- бант -->
    <polygon points="26,36 30,39 26,48 21,45" fill="#f59e0b" stroke="#92400e" stroke-width="1.3"/>
    <polygon points="26,37 28,38 25,45 23,44" fill="#fde047"/>
    <polygon points="40,36 36,39 40,48 45,45" fill="#d97706" stroke="#92400e" stroke-width="1.3"/>
    <polygon points="39,38 37,39 40,45 42,44" fill="#fbbf24"/>
    <polygon points="31,32 24,20 15,14 10,21 16,28 26,33" fill="#fbbf24" stroke="#92400e" stroke-width="1.8"/>
    <polygon points="30,30 24,21 16,16 12,21 25,28" fill="#fde047"/>
    <polygon points="25,29 20,25 17,22 22,23 27,28" fill="#b45309" opacity="0.85"/>
    <polygon points="35,32 42,20 51,14 56,21 50,28 40,33" fill="#f59e0b" stroke="#92400e" stroke-width="1.8"/>
    <polygon points="36,30 42,21 50,16 54,21 41,28" fill="#fbbf24"/>
    <polygon points="41,29 46,25 49,22 44,23 39,28" fill="#92400e" opacity="0.8"/>
    <polygon points="33,27 37,31 37,36 33,40 29,36 29,31" fill="#fbbf24" stroke="#92400e" stroke-width="1.8"/>
    <polygon points="33,28 35.5,31 33,34 30.5,31" fill="#fff9c4"/>
    <polygon points="33,34 37,31 37,36 33,40" fill="#d97706"/>
    <!-- стопка гранёных монет -->
    <polygon points="59.5,75 78.5,75 82,77.5 82,81.5 78.5,84 59.5,84 56,81.5 56,77.5" fill="#f59e0b" stroke="#78350f" stroke-width="1.5"/>
    <polygon points="57,77.5 59.5,75 62,77 60,78.5 60,82 57.5,81" fill="#fde047"/>
    <polygon points="82,77.5 82,81.5 78.5,84 75,81 78,79.5 78.5,77.5" fill="#d97706"/>
    <rect x="61" y="77" width="10" height="1.6" rx="1" fill="#fff7c2" opacity="0.8"/>
    <polygon points="59.5,70 78.5,70 82,72.5 82,76.5 78.5,79 59.5,79 56,76.5 56,72.5" fill="#f59e0b" stroke="#78350f" stroke-width="1.5"/>
    <polygon points="57,72.5 59.5,70 62,72 60,73.5 60,77 57.5,76" fill="#fde047"/>
    <polygon points="82,72.5 82,76.5 78.5,79 75,76 78,74.5 78.5,72.5" fill="#d97706"/>
    <rect x="61" y="72" width="10" height="1.6" rx="1" fill="#fff7c2" opacity="0.8"/>
    <polygon points="59.5,65 78.5,65 82,67.5 82,71.5 78.5,74 59.5,74 56,71.5 56,67.5" fill="#f59e0b" stroke="#78350f" stroke-width="1.5"/>
    <polygon points="57,67.5 59.5,65 62,67 60,68.5 60,72 57.5,71" fill="#fde047"/>
    <polygon points="82,67.5 82,71.5 78.5,74 75,71 78,69.5 78.5,67.5" fill="#d97706"/>
    <rect x="61" y="67" width="10" height="1.6" rx="1" fill="#fff7c2" opacity="0.8"/>
    <!-- верхняя монета -->
    <polygon points="61,50 64.5,46.5 73.5,46.5 77,50 77,62 73.5,65.5 64.5,65.5 61,62" fill="#fbbf24" stroke="#78350f" stroke-width="1.8"/>
    <polygon points="61,50 64.5,46.5 66,48.5 63.5,51.5 63.5,61 61,62" fill="#fde047"/>
    <polygon points="64.5,47.5 73.5,47.5 75.5,50 63.5,50" fill="#fff9c4"/>
    <polygon points="73.5,46.5 77,50 77,62 73.5,65.5 75,58 73.5,50" fill="#d97706"/>
    <polygon points="61,62 64.5,65.5 73.5,65.5 77,62 73,62.5 66,62.5" fill="#b45309"/>
    <polygon points="63.5,52 66,49.5 72,49.5 74.5,52 74.5,60 72,62.5 66,62.5 63.5,60" fill="none" stroke="#fff7c2" stroke-width="1.2" opacity="0.55"/>
    <polygon points="69,51 71,55.5 75.5,57 71,58.5 69,63 67,58.5 62.5,57 67,55.5" fill="#fff9c4" stroke="#b45309" stroke-width="0.9"/>
    <polygon points="63,52 65,52 64.5,59 63,59" fill="#ffffff" opacity="0.6"/>
    <!-- гранёные искры -->
    <polygon points="82,10 86,16 82,22 78,16" fill="#fde68a"/>
    <polygon points="14,5 16.2,11.8 23,14 16.2,16.2 14,23 11.8,16.2 5,14 11.8,11.8" fill="#fff7c2" opacity="0.95"/>
    <polygon points="84,76 86.5,79 84,82 81.5,79" fill="#fde68a"/>
    <polygon points="10,66 12,69 10,72 8,69" fill="#fecdd3" opacity="0.9"/>
    <polygon points="88,34 90,37 88,40 86,37" fill="#c4b5fd" opacity="0.9"/>
  `);
}

// Гранёный ромб-лист лаврового венка: светлая и тёмная половины.
function laurelLeaf(cx: number, cy: number, angle: number, light: string, main: string): string {
  return `<g transform="rotate(${angle} ${cx} ${cy})">`
    + `<polygon points="${cx - 3.4},${cy} ${cx},${cy - 6.5} ${cx},${cy + 6.5}" fill="${light}"/>`
    + `<polygon points="${cx},${cy - 6.5} ${cx + 3.4},${cy} ${cx},${cy + 6.5}" fill="${main}"/>`
    + `<polygon points="${cx},${cy - 6.5} ${cx + 3.4},${cy} ${cx},${cy + 6.5} ${cx - 3.4},${cy}" fill="none" stroke="#78350f" stroke-width="1"/>`
    + `</g>`;
}

/** «Ангар»: гранёный медальон с лавровыми листьями-ромбами, угловатым танком и флажком. */
export function hangarWreathArt(uid: string): string {
  const leaves: string[] = [];
  const leafPositions: ReadonlyArray<readonly [number, number, number]> = [
    [38.2, 83.7, -75],
    [18.9, 71.4, -40],
    [10.1, 50.3, -5],
    [15.1, 28.0, 30],
    [30.2, 13.4, 62],
  ];
  for (const [x, y, angle] of leafPositions) {
    leaves.push(laurelLeaf(x, y, angle, '#fde047', '#f59e0b'));
    leaves.push(laurelLeaf(96 - x, y, -angle, '#fef08a', '#fbbf24'));
  }
  return svgWrap(`
    <!-- гранёные лучи-вспышки -->
    <polygon points="48,47 2,22 6,12" fill="#fde68a" opacity="0.22"/>
    <polygon points="48,47 94,22 90,12" fill="#fde68a" opacity="0.22"/>
    <polygon points="48,47 2,72 6,82" fill="#fde68a" opacity="0.16"/>
    <polygon points="48,47 94,72 90,82" fill="#fde68a" opacity="0.16"/>
    <!-- плоская тень -->
    <polygon points="20,88 76,88 70,93 26,93" fill="#12071f" opacity="0.32"/>
    <!-- ветви венка -->
    <path d="M44 84 L24 74 L13 52 L17 30 L32 15" fill="none" stroke="#78350f" stroke-width="2.2"/>
    <path d="M52 84 L72 74 L83 52 L79 30 L64 15" fill="none" stroke="#78350f" stroke-width="2.2"/>
    ${leaves.join('')}
    <!-- гранёный медальон -->
    <polygon points="48,17 68,24 78,47 68,70 48,77 28,70 18,47 28,24" fill="#241b6b"/>
    <polygon points="48,47 48,17 68,24" fill="#2f2a85"/>
    <polygon points="48,47 68,24 78,47" fill="#231b69"/>
    <polygon points="48,47 78,47 68,70" fill="#1c1456"/>
    <polygon points="48,47 68,70 48,77" fill="#150f45"/>
    <polygon points="48,47 48,77 28,70" fill="#1a1350"/>
    <polygon points="48,47 28,70 18,47" fill="#2a2278"/>
    <polygon points="48,47 18,47 28,24" fill="#3f44a8"/>
    <polygon points="48,47 28,24 48,17" fill="#4a4fc0"/>
    <polygon points="48,25 63,30 70,47 63,64 48,69 33,64 26,47 33,30" fill="#150d42" stroke="#fde68a" stroke-width="1.2" stroke-opacity="0.5"/>
    <polygon points="48,25 33,30 35,33 48,29" fill="#fde68a" opacity="0.25"/>
    <polygon points="48,47 18,47 28,24" fill="#ffffff" opacity="0.08"/>
    <polygon points="48,17 68,24 78,47 68,70 48,77 28,70 18,47 28,24" fill="none" stroke="#f59e0b" stroke-width="2.6"/>
    <polygon points="48,19.5 50,21.5 48,23.5 46,21.5" fill="#fbbf24"/>
    <polygon points="75.5,45 77.5,47 75.5,49 73.5,47" fill="#fbbf24"/>
    <polygon points="48,72.5 50,74.5 48,76.5 46,74.5" fill="#fbbf24"/>
    <polygon points="20.5,45 22.5,47 20.5,49 18.5,47" fill="#fbbf24"/>
    <!-- угловатый танк -->
    <polygon points="27,57 31,53 65,53 69,57 69,61 65,65 31,65 27,61" fill="#1e1b4b" stroke="#0f0a2e" stroke-width="1.5"/>
    <polygon points="29,54 66,54 67,56 28,56" fill="#2f2a85" opacity="0.8"/>
    <polygon points="29,62 67,62 65,64 31,64" fill="#0f0a2e" opacity="0.8"/>
    <polygon points="35,56.5 38,59.5 35,62.5 32,59.5" fill="#fbbf24" stroke="#78350f" stroke-width="0.9"/>
    <polygon points="44.5,56.5 47.5,59.5 44.5,62.5 41.5,59.5" fill="#fbbf24" stroke="#78350f" stroke-width="0.9"/>
    <polygon points="54,56.5 57,59.5 54,62.5 51,59.5" fill="#fbbf24" stroke="#78350f" stroke-width="0.9"/>
    <polygon points="63.5,56.5 66.5,59.5 63.5,62.5 60.5,59.5" fill="#fbbf24" stroke="#78350f" stroke-width="0.9"/>
    <polygon points="30,53 34,44 58,44 66,48 70,53 65,55 32,55" fill="#fbbf24" stroke="#78350f" stroke-width="1.5"/>
    <polygon points="34,45 58,45 61,47 32,47" fill="#fde047"/>
    <polygon points="32,47 61,47 65,52 31,52" fill="#fbbf24"/>
    <polygon points="31,52 65,52 65,55 32,55" fill="#d97706"/>
    <polygon points="61,47 66,48 70,53 65,52" fill="#b45309"/>
    <polygon points="35,48 44,48 42,50 34,50" fill="#ffffff" opacity="0.55"/>
    <polygon points="37,44 41,36 53,36 57,38 57,44" fill="#f59e0b" stroke="#78350f" stroke-width="1.4"/>
    <polygon points="41,37 53,37 55,39 39,39" fill="#fde047"/>
    <polygon points="53,37 57,38 57,44 53,44" fill="#d97706"/>
    <polygon points="39,39 55,39 55,44 38,44" fill="#fbbf24"/>
    <polygon points="41,40 48,40 46,42 40,42" fill="#ffffff" opacity="0.5"/>
    <rect x="56" y="37" width="16" height="4" rx="1" fill="#fbbf24" stroke="#78350f" stroke-width="1.2"/>
    <rect x="57" y="37.8" width="10" height="1.3" rx="1" fill="#fff9c4" opacity="0.85"/>
    <rect x="71" y="35.5" width="3.5" height="7" rx="1" fill="#f59e0b" stroke="#78350f" stroke-width="1.2"/>
    <rect x="72.5" y="36.5" width="2" height="5" rx="1" fill="#b45309"/>
    <!-- флажок -->
    <rect x="39" y="21.5" width="2.2" height="14.5" rx="1" fill="#fde68a" stroke="#78350f" stroke-width="1"/>
    <polygon points="41.2,21.5 54,24.5 41.2,29.5" fill="#fb7185" stroke="#7f1d1d" stroke-width="1.2"/>
    <polygon points="41.2,22.5 48,24 41.2,26" fill="#fecdd3"/>
    <!-- звезда -->
    <polygon points="48,1 49.8,5.6 54.7,5.8 50.9,8.9 53.7,13.7 48,11 42.3,13.7 45.1,8.9 41.3,5.8 46.2,5.6" fill="#f59e0b" stroke="#78350f" stroke-width="1.2"/>
    <polygon points="48,1 46.2,5.6 41.3,5.8 45.1,8.9 42.3,13.7 48,11" fill="#fde047"/>
    <polygon points="48,4.5 49.5,8 48,11.5 46.5,8" fill="#fffbe6" opacity="0.75"/>
    <!-- гранёные искры -->
    <polygon points="8,4 10,9 15,11 10,13 8,18 6,13 1,11 6,9" fill="#fde68a"/>
    <polygon points="88,14 90,18 94,20 90,22 88,26 86,22 82,20 86,18" fill="#fff7c2" opacity="0.9"/>
    <polygon points="86,69 88,72 86,75 84,72" fill="#fde68a"/>
    <polygon points="10,73 12,76 10,79 8,76" fill="#fbbf24" opacity="0.85"/>
  `);
}

// --- Ангар: Pop-Out кнопки навигации ---------------------------------------

/** «Прогресс»: три объёмных столбца-графика, восходящая ломаная-стрелка и гранёная звезда. */
export function hangarProgressArt(uid: string): string {
  return svgWrap(`
    <!-- гранёные лучи-вспышки -->
    <polygon points="96,4 58,10 82,24" fill="#38bdf8" opacity="0.16"/>
    <polygon points="0,22 10,12 8,38" fill="#7dd3fc" opacity="0.16"/>
    <!-- плоская тень и основание -->
    <polygon points="12,87 84,87 77,93 18,93" fill="#0b1f3a" opacity="0.42"/>
    <rect x="12" y="84" width="72" height="4" rx="1" fill="#0c4a6e" opacity="0.8"/>
    <rect x="12" y="84" width="36" height="1.5" rx="1" fill="#7dd3fc" opacity="0.4"/>
    <!-- голубой столбец -->
    <polygon points="15,56 20,52 38,52 33,56" fill="#bae6fd" stroke="#0c4a6e" stroke-width="1.5"/>
    <polygon points="33,56 38,52 38,80 33,84" fill="#0284c7" stroke="#0c4a6e" stroke-width="1.5"/>
    <rect x="15" y="56" width="18" height="28" rx="1" fill="#38bdf8"/>
    <polygon points="16,57 22,57 22,83 16,83" fill="#7dd3fc"/>
    <polygon points="28,57 32,57 32,83 28,83" fill="#0ea5e9"/>
    <polygon points="16,78 32,78 32,83 16,83" fill="#0369a1" opacity="0.6"/>
    <polygon points="17,60 20,60 20,72 17,72" fill="#ffffff" opacity="0.65"/>
    <rect x="18" y="66" width="12" height="2" rx="1" fill="#ffffff" opacity="0.28"/>
    <polygon points="24,67 26.5,70 24,73 21.5,70" fill="#e0f2fe" opacity="0.7"/>
    <rect x="15" y="56" width="18" height="28" rx="1" fill="none" stroke="#0c4a6e" stroke-width="2"/>
    <!-- синий столбец -->
    <polygon points="39,44 44,40 62,40 57,44" fill="#93c5fd" stroke="#172554" stroke-width="1.5"/>
    <polygon points="57,44 62,40 62,80 57,84" fill="#1d4ed8" stroke="#172554" stroke-width="1.5"/>
    <rect x="39" y="44" width="18" height="40" rx="1" fill="#3b82f6"/>
    <polygon points="40,45 46,45 46,83 40,83" fill="#60a5fa"/>
    <polygon points="52,45 56,45 56,83 52,83" fill="#2563eb"/>
    <polygon points="40,78 56,78 56,83 40,83" fill="#1e3a8a" opacity="0.6"/>
    <polygon points="41,47 44,47 44,62 41,62" fill="#ffffff" opacity="0.65"/>
    <rect x="42" y="54" width="12" height="2" rx="1" fill="#ffffff" opacity="0.28"/>
    <polygon points="48,57 50.5,60 48,63 45.5,60" fill="#dbeafe" opacity="0.7"/>
    <rect x="39" y="44" width="18" height="40" rx="1" fill="none" stroke="#172554" stroke-width="2"/>
    <!-- фиолетовый столбец -->
    <polygon points="63,30 68,26 86,26 81,30" fill="#e9d5ff" stroke="#3b0764" stroke-width="1.5"/>
    <polygon points="81,30 86,26 86,80 81,84" fill="#7e22ce" stroke="#3b0764" stroke-width="1.5"/>
    <rect x="63" y="30" width="18" height="54" rx="1" fill="#a855f7"/>
    <polygon points="64,31 70,31 70,83 64,83" fill="#c084fc"/>
    <polygon points="76,31 80,31 80,83 76,83" fill="#9333ea"/>
    <polygon points="64,78 80,78 80,83 64,83" fill="#4c1d95" opacity="0.6"/>
    <polygon points="65,33 68,33 68,50 65,50" fill="#ffffff" opacity="0.6"/>
    <rect x="66" y="40" width="12" height="2" rx="1" fill="#ffffff" opacity="0.28"/>
    <polygon points="72,43 74.5,46 72,49 69.5,46" fill="#f3e8ff" opacity="0.7"/>
    <rect x="63" y="30" width="18" height="54" rx="1" fill="none" stroke="#3b0764" stroke-width="2"/>
    <!-- восходящая ломаная-стрелка -->
    <path d="M12 55 L33 43 L45 48 L72 24" fill="none" stroke="#0b1f3a" stroke-width="7" opacity="0.4"/>
    <path d="M12 53 L33 41 L45 46 L70 22" fill="none" stroke="#f59e0b" stroke-width="5.5"/>
    <path d="M12 52 L33 40 L45 45 L69 21" fill="none" stroke="#fde047" stroke-width="2.2"/>
    <polygon points="33,37 36.5,41 33,45 29.5,41" fill="#fff9c4" stroke="#b45309" stroke-width="1.2"/>
    <polygon points="45,42 48.5,46 45,50 41.5,46" fill="#fff9c4" stroke="#b45309" stroke-width="1.2"/>
    <polygon points="84,11 65,14 73,32" fill="#fbbf24" stroke="#78350f" stroke-width="1.8"/>
    <polygon points="83,12.5 67,15 72,23" fill="#fde047"/>
    <polygon points="83,12.5 73,31 72,23" fill="#d97706"/>
    <polygon points="80,14 71,16.5 72,20 77,18" fill="#fff9c4" opacity="0.75"/>
    <!-- гранёная звезда -->
    <polygon points="16,8 18.8,15.1 26.5,15.6 20.6,20.5 24.9,25.5 16,23.8 9.5,25.5 11.4,20.5 5.5,15.6 13.2,15.1" fill="#fbbf24" stroke="#78350f" stroke-width="1.4"/>
    <polygon points="16,8 13.2,15.1 5.5,15.6 11.4,20.5 9.5,25.5 16,23.8" fill="#fde047"/>
    <polygon points="16,14 18.2,19 16,24 13.8,19" fill="#fffbe6" opacity="0.8"/>
    <!-- гранёные искры -->
    <polygon points="90,66 92,69 90,72 88,69" fill="#c4b5fd" opacity="0.9"/>
    <polygon points="6,42 7.5,44.5 6,47 4.5,44.5" fill="#7dd3fc" opacity="0.9"/>
  `);
}

/** «Достижения»: гранёный золотой кубок с угловатыми ручками, звездой и массивным основанием. */
export function hangarAchievementsArt(uid: string): string {
  return svgWrap(`
    <!-- гранёные лучи-вспышки -->
    <polygon points="48,44 6,12 14,4" fill="#fde68a" opacity="0.22"/>
    <polygon points="48,44 90,12 82,4" fill="#fde68a" opacity="0.22"/>
    <polygon points="48,44 4,50 6,40" fill="#fde047" opacity="0.16"/>
    <polygon points="48,44 92,50 90,40" fill="#fde047" opacity="0.16"/>
    <!-- плоская тень -->
    <polygon points="20,88 78,88 71,93 27,93" fill="#3b1d05" opacity="0.4"/>
    <polygon points="30,90 68,90 64,93 34,93" fill="#3b1d05" opacity="0.25"/>
    <!-- угловатые ручки -->
    <polygon points="28,20 12,18 8,30 16,44 27,46 27,40 18,38 14,29 17,24 29,26" fill="#fbbf24" stroke="#78350f" stroke-width="2"/>
    <polygon points="28,22 14,21 11,29 17,26 28,27" fill="#fde047"/>
    <polygon points="8.5,30 16,44 27,46 27,44 17,41 11,30" fill="#d97706"/>
    <polygon points="68,20 84,18 88,30 80,44 69,46 69,40 78,38 82,29 79,24 67,26" fill="#f59e0b" stroke="#78350f" stroke-width="2"/>
    <polygon points="68,22 82,21 85,29 79,26 68,27" fill="#fbbf24"/>
    <polygon points="87.5,30 80,44 69,46 69,44 79,41 85,30" fill="#b45309"/>
    <!-- чаша -->
    <polygon points="27,15 69,15 68,38 60,53 48,62 36,53 28,38" fill="#fbbf24"/>
    <polygon points="28.5,17 38,17 37,49 36,50 29.5,38" fill="#fde047"/>
    <polygon points="58,17 67.5,17 67.5,37 60,51 58.5,48" fill="#d97706"/>
    <polygon points="36.5,52 48,60 59.5,52 48,56.5" fill="#b45309"/>
    <polygon points="39,19 44,19 42,40 38,34" fill="#fffde7" opacity="0.78"/>
    <polygon points="40,22 42,22 41,33 39.5,31" fill="#ffffff" opacity="0.8"/>
    <polygon points="27,15 69,15 68,38 60,53 48,62 36,53 28,38" fill="none" stroke="#78350f" stroke-width="2.4"/>
    <!-- ободок -->
    <rect x="25" y="9" width="46" height="9" rx="2" fill="#fbbf24"/>
    <polygon points="26,10 69,10 69,13 26,13" fill="#fde047"/>
    <polygon points="60,11 70,11 70,17 60,17" fill="#d97706"/>
    <polygon points="26,16 70,16 70,18 26,18" fill="#b45309" opacity="0.8"/>
    <polygon points="29,11 44,11 41,14 29,14" fill="#fffde7" opacity="0.85"/>
    <rect x="25" y="9" width="46" height="9" rx="2" fill="none" stroke="#78350f" stroke-width="2.4"/>
    <!-- звезда на чаше -->
    <polygon points="48,22 50.7,29.3 58.5,29.6 52.4,34.4 54.5,41.9 48,37.6 41.5,41.9 43.6,34.4 37.5,29.6 45.3,29.3" fill="#fff7c2" stroke="#92400e" stroke-width="1.4"/>
    <polygon points="48,22 45.3,29.3 37.5,29.6 43.6,34.4 41.5,41.9 48,37.6" fill="#ffffff"/>
    <polygon points="48,29 51,33 48,37 45,33" fill="#fbbf24" opacity="0.75"/>
    <polygon points="47,30 48,33 47,36 46,33" fill="#ffffff" opacity="0.8"/>
    <!-- ножка и кольцо -->
    <polygon points="42,62 54,62 53,75 43,75" fill="#f59e0b" stroke="#78350f" stroke-width="2"/>
    <polygon points="43,63 46,63 46,74 44,74" fill="#fde047"/>
    <polygon points="51,63 53,63 52,74 50,74" fill="#b45309"/>
    <polygon points="47,64 48.5,64 48.5,72 47,72" fill="#fff9c4" opacity="0.6"/>
    <rect x="40" y="60" width="16" height="4.5" rx="1" fill="#fbbf24" stroke="#78350f" stroke-width="1.6"/>
    <rect x="41" y="61" width="7" height="1.5" rx="1" fill="#fde047"/>
    <rect x="51" y="61.5" width="4" height="2" rx="1" fill="#d97706"/>
    <!-- массивное основание -->
    <rect x="34" y="75" width="28" height="6" rx="1.5" fill="#fbbf24" stroke="#78350f" stroke-width="2"/>
    <rect x="36" y="76" width="14" height="1.8" rx="1" fill="#fde047"/>
    <rect x="55" y="77" width="6" height="2.5" rx="1" fill="#d97706"/>
    <polygon points="37,76.5 43,76.5 40,78.5 37,78.5" fill="#ffffff" opacity="0.6"/>
    <rect x="27" y="80" width="42" height="8" rx="2" fill="#f59e0b"/>
    <rect x="29" y="81" width="4" height="6" rx="1" fill="#fbbf24"/>
    <rect x="29" y="81" width="20" height="2" rx="1" fill="#fbbf24"/>
    <rect x="58" y="82" width="9" height="5" rx="1" fill="#b45309"/>
    <polygon points="29,86 67,86 66,87.5 30,87.5" fill="#92400e" opacity="0.8"/>
    <polygon points="48,82 52,85 48,88 44,85" fill="#fde047" stroke="#78350f" stroke-width="1"/>
    <polygon points="30,82 38,82 35,84 30,84" fill="#ffffff" opacity="0.35"/>
    <rect x="27" y="80" width="42" height="8" rx="2" fill="none" stroke="#78350f" stroke-width="2.4"/>
    <!-- гранёные искры -->
    <polygon points="14,4 16.2,10.6 22,12 16.2,13.4 14,20 11.8,13.4 6,12 11.8,10.6" fill="#fde68a"/>
    <polygon points="14,8 15.5,12 14,16 12.5,12" fill="#fffde7" opacity="0.85"/>
    <polygon points="82,11 86,18 82,25 78,18" fill="#fff7c2"/>
    <polygon points="82,11 82,25 78,18" fill="#fde68a" opacity="0.8"/>
    <polygon points="86,62 88.5,65 86,68 83.5,65" fill="#fde68a"/>
    <polygon points="12,64 14.5,67 12,70 9.5,67" fill="#fbbf24" opacity="0.85"/>
  `);
}

/** «Навыки»: веер из трёх гранёных карт — голубая с молнией, фиолетовая с шестерёнкой, розовая с пламенем. */
export function hangarSkillsArt(uid: string): string {
  return svgWrap(`
    <!-- гранёные лучи-вспышки -->
    <polygon points="48,46 4,16 12,6" fill="#c4b5fd" opacity="0.25"/>
    <polygon points="48,46 92,16 84,6" fill="#fecdd3" opacity="0.22"/>
    <polygon points="48,46 2,58 2,46" fill="#7dd3fc" opacity="0.22"/>
    <polygon points="48,46 94,58 94,46" fill="#fecdd3" opacity="0.2"/>
    <!-- плоская тень -->
    <polygon points="14,84 82,84 74,91 22,91" fill="#12071f" opacity="0.36"/>
    <polygon points="26,88 72,88 68,92 30,92" fill="#12071f" opacity="0.22"/>
    <!-- голубая карта (молния) -->
    <g transform="rotate(-24 48 82)">
      <rect x="28" y="28" width="34" height="52" rx="2" fill="#38bdf8"/>
      <polygon points="29,29 36,29 36,79 29,79" fill="#7dd3fc"/>
      <polygon points="56,29 61,29 61,79 56,79" fill="#0284c7"/>
      <polygon points="30,74 61,74 61,79 30,79" fill="#0369a1"/>
      <polygon points="30,29 61,29 61,33 30,33" fill="#bae6fd" opacity="0.85"/>
      <polygon points="33,35 36,35 36,50 33,50" fill="#ffffff" opacity="0.55"/>
      <rect x="28" y="28" width="34" height="52" rx="2" fill="none" stroke="#0c4a6e" stroke-width="2.4"/>
      <rect x="34" y="34" width="22" height="40" rx="1" fill="none" stroke="#e0f2fe" stroke-width="1.4" opacity="0.5"/>
      <polygon points="50,37 38,54 45,54 41,69 55,50 48,50" fill="#fffbe6" stroke="#0369a1" stroke-width="1.4"/>
      <polygon points="47,41 50,41 48,48 45,48" fill="#fde047"/>
      <polygon points="45,29.5 48,32 45,34.5 42,32" fill="#e0f2fe" opacity="0.9"/>
    </g>
    <!-- розовая карта (пламя) -->
    <g transform="rotate(24 48 82)">
      <rect x="34" y="28" width="34" height="52" rx="2" fill="#fb7185"/>
      <polygon points="35,29 42,29 42,79 35,79" fill="#fda4af"/>
      <polygon points="62,29 67,29 67,79 62,79" fill="#e11d48"/>
      <polygon points="36,74 67,74 67,79 36,79" fill="#9f1239"/>
      <polygon points="36,29 67,29 67,33 36,33" fill="#fecdd3" opacity="0.85"/>
      <polygon points="39,35 42,35 42,50 39,50" fill="#ffffff" opacity="0.55"/>
      <rect x="34" y="28" width="34" height="52" rx="2" fill="none" stroke="#7f1d1d" stroke-width="2.4"/>
      <rect x="40" y="34" width="22" height="40" rx="1" fill="none" stroke="#ffe4e6" stroke-width="1.4" opacity="0.5"/>
      <polygon points="51,36 56,45 60,47 58,57 53,65 51,68 47,65 42,57 40,47 46,45" fill="#fff7c2" stroke="#9a3412" stroke-width="1.4"/>
      <polygon points="51,44 54,50 56,52 55,58 52,63 51,65 48,61 47,52 49,47" fill="#f59e0b"/>
      <polygon points="51,52 53,56 51,61 49,56" fill="#fffbe6"/>
      <polygon points="51,37 46,46 42,48 44,56 47,60 47,50 49,45" fill="#ffffff" opacity="0.55"/>
      <polygon points="51,29.5 54,32 51,34.5 48,32" fill="#ffe4e6" opacity="0.9"/>
    </g>
    <!-- фиолетовая карта (шестерёнка) -->
    <rect x="30" y="24" width="36" height="54" rx="2" fill="#a855f7"/>
    <polygon points="31,25 38,25 38,77 31,77" fill="#c084fc"/>
    <polygon points="59,25 65,25 65,77 59,77" fill="#7e22ce"/>
    <polygon points="32,72 65,72 65,77 32,77" fill="#4c1d95"/>
    <polygon points="32,25 65,25 65,29 32,29" fill="#e9d5ff" opacity="0.85"/>
    <polygon points="34,31 37,31 37,52 34,52" fill="#ffffff" opacity="0.6"/>
    <rect x="30" y="24" width="36" height="54" rx="2" fill="none" stroke="#3b0764" stroke-width="2.6"/>
    <rect x="35" y="29" width="26" height="44" rx="1" fill="none" stroke="#f3e8ff" stroke-width="1.5" opacity="0.5"/>
    <polygon points="48,29.5 50.5,31.5 48,33.5 45.5,31.5" fill="#fde047"/>
    <polygon points="45.2,40.3 45.7,36.2 50.3,36.2 50.8,40.3 52.2,40.8 55.5,38.4 58.7,41.5 56.2,44.8 56.8,46.2 60.8,46.7 60.8,51.3 56.8,51.8 56.2,53.2 58.7,56.5 55.5,59.6 52.2,57.2 50.8,57.8 50.3,61.8 45.7,61.8 45.2,57.8 43.8,57.2 40.5,59.6 37.3,56.5 39.8,53.2 39.2,51.8 35.2,51.3 35.2,46.7 39.2,46.2 39.8,44.8 37.3,41.5 40.5,38.4 43.8,40.8" fill="#fbbf24" stroke="#78350f" stroke-width="1.6"/>
    <polygon points="45.8,37 50.1,37 49.4,40.2 46,40.2" fill="#fff9c4" opacity="0.9"/>
    <polygon points="36,46.6 39,46.6 39,51.4 36,51.4" fill="#ffffff" opacity="0.35"/>
    <polygon points="48,43 52,45 54,49 52,53 48,55 44,53 42,49 44,45" fill="#4c1d95" stroke="#3b0764" stroke-width="1.4"/>
    <polygon points="48,45 51,49 48,53 45,49" fill="#2e1065" opacity="0.7"/>
    <rect x="42" y="66" width="12" height="2.5" rx="1" fill="#e9d5ff" opacity="0.65"/>
    <rect x="45" y="70" width="6" height="2" rx="1" fill="#e9d5ff" opacity="0.45"/>
    <!-- гранёные искры -->
    <polygon points="16,4 18,10 24,12 18,14 16,20 14,14 8,12 14,10" fill="#fde68a"/>
    <polygon points="16,8 17.5,12 16,16 14.5,12" fill="#fffbe6" opacity="0.85"/>
    <polygon points="82,22 86,28 82,34 78,28" fill="#bae6fd" opacity="0.95"/>
    <polygon points="48,5 51,11 48,17 45,11" fill="#fde68a"/>
    <polygon points="14,72 17,76 14,80 11,76" fill="#fecdd3"/>
    <polygon points="82,72 85,76 82,80 79,76" fill="#fde68a" opacity="0.9"/>
  `);
}
