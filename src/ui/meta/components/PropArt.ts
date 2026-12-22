// Крупные многоцветные SVG-иллюстрации для Frameless/Pop-Out кнопок:
// карта кампании (подарок, палатка, планшет, награда, ангар в венке) и Ангар (график, кубок, веер карт).
// Каждая иллюстрация — viewBox 0 0 96 96, объём через градиенты/блики, id градиентов уникальны по uid.

function svgWrap(body: string): string {
  return `<svg viewBox="0 0 96 96" aria-hidden="true" focusable="false">${body}</svg>`;
}

// --- Карта кампании ---------------------------------------------------------

/** «Ежедневный подарок»: объёмная подарочная коробка с золотым бантом. */
export function dailyGiftArt(uid: string): string {
  return svgWrap(`
    <defs>
      <linearGradient id="${uid}-box" x1="0.1" y1="0" x2="0.9" y2="1">
        <stop offset="0" stop-color="#fda4af"/>
        <stop offset="0.42" stop-color="#f43f5e"/>
        <stop offset="1" stop-color="#9f1239"/>
      </linearGradient>
      <linearGradient id="${uid}-lid" x1="0.2" y1="0" x2="0.8" y2="1">
        <stop offset="0" stop-color="#fecdd3"/>
        <stop offset="0.4" stop-color="#fb7185"/>
        <stop offset="1" stop-color="#be123c"/>
      </linearGradient>
      <linearGradient id="${uid}-gold" x1="0.2" y1="0" x2="0.8" y2="1">
        <stop offset="0" stop-color="#fff9c4"/>
        <stop offset="0.38" stop-color="#fde047"/>
        <stop offset="0.78" stop-color="#f59e0b"/>
        <stop offset="1" stop-color="#b45309"/>
      </linearGradient>
      <radialGradient id="${uid}-glow" cx="0.5" cy="0.5" r="0.5">
        <stop offset="0" stop-color="#fde68a" stop-opacity="0.5"/>
        <stop offset="1" stop-color="#fde68a" stop-opacity="0"/>
      </radialGradient>
    </defs>
    <ellipse cx="48" cy="50" rx="45" ry="43" fill="url(#${uid}-glow)"/>
    <ellipse cx="48" cy="88" rx="27" ry="5" fill="#12071f" opacity="0.32"/>
    <rect x="20" y="44" width="56" height="40" rx="7" fill="url(#${uid}-box)" stroke="#7f1d1d" stroke-width="2.2"/>
    <path d="M64 46h7a5 5 0 0 1 5 5v28a5 5 0 0 1-5 5h-7z" fill="#7f1d1d" opacity="0.24"/>
    <rect x="16" y="32" width="64" height="17" rx="6" fill="url(#${uid}-lid)" stroke="#7f1d1d" stroke-width="2.2"/>
    <rect x="42" y="33" width="12" height="51" fill="url(#${uid}-gold)" stroke="#92400e" stroke-width="1.5"/>
    <path d="M44.6 36.5v44.5" fill="none" stroke="#fffbe6" stroke-width="2.2" stroke-linecap="round" opacity="0.72"/>
    <path d="M47 32C38 31 26 26 25 16c-.3-5.6 7.4-7.8 12.6-3.2C42.6 17 45.6 24 47 32z" fill="url(#${uid}-gold)" stroke="#92400e" stroke-width="2" stroke-linejoin="round"/>
    <path d="M49 32c9-1 21-6 22-16 .3-5.6-7.4-7.8-12.6-3.2C53.4 17 50.4 24 49 32z" fill="url(#${uid}-gold)" stroke="#92400e" stroke-width="2" stroke-linejoin="round"/>
    <path d="M31 16c4 2.4 9 6.4 13 12.4" fill="none" stroke="#fffbe6" stroke-width="2" stroke-linecap="round" opacity="0.78"/>
    <path d="M65 16c-4 2.4-9 6.4-13 12.4" fill="none" stroke="#fffbe6" stroke-width="1.8" stroke-linecap="round" opacity="0.62"/>
    <path d="M39 33c-4 4-7 8-8 13M57 33c4 4 7 8 8 13" fill="none" stroke="url(#${uid}-gold)" stroke-width="5" stroke-linecap="round"/>
    <circle cx="48" cy="33" r="7" fill="url(#${uid}-gold)" stroke="#92400e" stroke-width="2"/>
    <circle cx="45.6" cy="30.6" r="2" fill="#fffbe6" opacity="0.82"/>
    <path d="M25 53v22" fill="none" stroke="#ffe4e6" stroke-width="2.2" stroke-linecap="round" opacity="0.48"/>
    <path d="M25 39h9" fill="none" stroke="#ffffff" stroke-width="2" stroke-linecap="round" opacity="0.62"/>
    <path d="M15 6l2 4.2 4.2 2-4.2 2-2 4.2-2-4.2-4.2-2 4.2-2z" fill="#fde68a"/>
    <path d="M83 11l1.4 2.8 2.8 1.4-2.8 1.4-1.4 2.8-1.4-2.8-2.8-1.4 2.8-1.4z" fill="#fff7c2" opacity="0.92"/>
    <circle cx="12" cy="64" r="2" fill="#fde68a" opacity="0.82"/>
    <circle cx="85" cy="58" r="1.8" fill="#fecdd3" opacity="0.82"/>
  `);
}

/** «Магазин»: вырезанная по контуру палатка с полосатым тентом, монетами и кристаллом. */
export function shopTentArt(uid: string): string {
  return svgWrap(`
    <defs>
      <linearGradient id="${uid}-body" x1="0.15" y1="0" x2="0.85" y2="1">
        <stop offset="0" stop-color="#fffaf0"/>
        <stop offset="0.55" stop-color="#fde3b4"/>
        <stop offset="1" stop-color="#e9b872"/>
      </linearGradient>
      <linearGradient id="${uid}-roof" x1="0.2" y1="0" x2="0.8" y2="1">
        <stop offset="0" stop-color="#fffdf7"/>
        <stop offset="0.6" stop-color="#fee8c4"/>
        <stop offset="1" stop-color="#e7b56f"/>
      </linearGradient>
      <linearGradient id="${uid}-inside" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#3b1470"/>
        <stop offset="1" stop-color="#140726"/>
      </linearGradient>
      <linearGradient id="${uid}-wood" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0" stop-color="#b9773c"/>
        <stop offset="0.5" stop-color="#7c3f1a"/>
        <stop offset="1" stop-color="#4b2209"/>
      </linearGradient>
      <linearGradient id="${uid}-gold" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#fff9c4"/>
        <stop offset="0.45" stop-color="#fbbf24"/>
        <stop offset="1" stop-color="#b45309"/>
      </linearGradient>
      <linearGradient id="${uid}-gem" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="#fdf4ff"/>
        <stop offset="0.45" stop-color="#e879f9"/>
        <stop offset="1" stop-color="#6b21a8"/>
      </linearGradient>
      <clipPath id="${uid}-roof-clip">
        <path d="M8 46 L36 19 Q48 10 60 19 L88 46 Q88 50 82 50 H14 Q8 50 8 46 Z"/>
      </clipPath>
    </defs>
    <ellipse cx="48" cy="87" rx="38" ry="6" fill="#12071f" opacity="0.36"/>
    <rect x="12" y="42" width="6" height="46" rx="2.5" fill="url(#${uid}-wood)" stroke="#3b1b0b" stroke-width="1.6"/>
    <rect x="78" y="42" width="6" height="46" rx="2.5" fill="url(#${uid}-wood)" stroke="#3b1b0b" stroke-width="1.6"/>
    <path d="M18 45 H78 L85 83 H11 Z" fill="url(#${uid}-body)" stroke="#4a2410" stroke-width="2.4" stroke-linejoin="round"/>
    <path d="M70 47 L78 45 L85 83 H72 Z" fill="#b45309" opacity="0.26"/>
    <path d="M18 45 L30 45 L26 83 H11 Z" fill="#ffffff" opacity="0.24"/>
    <path d="M31 83 V61 a17 17 0 0 1 34 0 V83 Z" fill="url(#${uid}-inside)" stroke="#4a2410" stroke-width="2.2"/>
    <path d="M35 82 V62 a13 13 0 0 1 26 0 V82 Z" fill="#6d28d9" opacity="0.45"/>
    <!-- монеты внутри палатки -->
    <ellipse cx="41" cy="78" rx="10" ry="3.4" fill="#92400e"/>
    <ellipse cx="41" cy="76" rx="10" ry="3.4" fill="url(#${uid}-gold)" stroke="#92400e" stroke-width="1"/>
    <ellipse cx="41" cy="72.4" rx="10" ry="3.4" fill="url(#${uid}-gold)" stroke="#92400e" stroke-width="1"/>
    <ellipse cx="41" cy="68.8" rx="10" ry="3.4" fill="url(#${uid}-gold)" stroke="#92400e" stroke-width="1"/>
    <circle cx="43" cy="62.6" r="5" fill="url(#${uid}-gold)" stroke="#92400e" stroke-width="1.2"/>
    <path d="M43 60l.9 1.8 2 .3-1.5 1.4.4 2-1.8-1-1.8 1 .4-2-1.5-1.4 2-.3z" fill="#92400e" opacity="0.7"/>
    <!-- кристалл внутри палатки -->
    <path d="M59 82 L54.6 68 L60 59.6 L65 68 L62.4 82 Z" fill="url(#${uid}-gem)" stroke="#581c87" stroke-width="1.4" stroke-linejoin="round"/>
    <path d="M60 59.6 L62.2 68 L59.6 76 L58.6 68 Z" fill="#fdf4ff" opacity="0.72"/>
    <path d="M56 70.4 L61.6 72.4" fill="none" stroke="#fdf4ff" stroke-width="1" opacity="0.7"/>
    <!-- полосатый тент -->
    <g clip-path="url(#${uid}-roof-clip)">
      <rect x="6" y="10" width="84" height="44" fill="url(#${uid}-roof)"/>
      <path d="M38 12 L48 12 L40 52 L26 52 Z" fill="#ef4444"/>
      <path d="M58 12 L68 12 L64 52 L50 52 Z" fill="#ef4444"/>
      <path d="M22 14 L29 14 L17 52 L6 52 Z" fill="#ef4444"/>
      <path d="M74 14 L81 14 L90 52 L79 52 Z" fill="#ef4444"/>
      <path d="M40 12 L43 12 L33 52 L29 52 Z" fill="#b91c1c" opacity="0.35"/>
      <path d="M60 12 L63 12 L57 52 L53 52 Z" fill="#b91c1c" opacity="0.35"/>
      <path d="M10 47 H86" fill="none" stroke="#ffffff" stroke-width="2" opacity="0.35"/>
    </g>
    <path d="M8 46 L36 19 Q48 10 60 19 L88 46 Q88 50 82 50 H14 Q8 50 8 46 Z" fill="none" stroke="#4a2410" stroke-width="2.4" stroke-linejoin="round"/>
    <!-- фестоны-зубцы по нижнему краю тента -->
    <path d="M14 50h11v2.4a5.5 5.5 0 0 1-11 0z" fill="#fff7e6" stroke="#4a2410" stroke-width="1.5"/>
    <path d="M25 50h11v2.4a5.5 5.5 0 0 1-11 0z" fill="#ef4444" stroke="#4a2410" stroke-width="1.5"/>
    <path d="M36 50h11v2.4a5.5 5.5 0 0 1-11 0z" fill="#fff7e6" stroke="#4a2410" stroke-width="1.5"/>
    <path d="M47 50h11v2.4a5.5 5.5 0 0 1-11 0z" fill="#ef4444" stroke="#4a2410" stroke-width="1.5"/>
    <path d="M58 50h11v2.4a5.5 5.5 0 0 1-11 0z" fill="#fff7e6" stroke="#4a2410" stroke-width="1.5"/>
    <path d="M69 50h12v2.4a6 6 0 0 1-12 0z" fill="#ef4444" stroke="#4a2410" stroke-width="1.5"/>
    <path d="M44 11l4 3-4 3-4-3z" fill="url(#${uid}-gold)" stroke="#92400e" stroke-width="1.2"/>
    <path d="M32 22l6-6" fill="none" stroke="#ffffff" stroke-width="2" stroke-linecap="round" opacity="0.6"/>
    <path d="M78 22l1 2.2 2.2 1-2.2 1-1 2.2-1-2.2-2.2-1 2.2-1z" fill="#fde68a"/>
    <path d="M15 34l.8 1.8 1.8.8-1.8.8-.8 1.8-.8-1.8-1.8-.8 1.8-.8z" fill="#fff7c2" opacity="0.9"/>
  `);
}

/** «Миссии»: объёмный планшет/блокнот с галочкой в зелёном круге. */
export function missionsTabletArt(uid: string): string {
  return svgWrap(`
    <defs>
      <linearGradient id="${uid}-cover" x1="0.1" y1="0" x2="0.9" y2="1">
        <stop offset="0" stop-color="#60a5fa"/>
        <stop offset="0.45" stop-color="#2563eb"/>
        <stop offset="1" stop-color="#1e1b4b"/>
      </linearGradient>
      <linearGradient id="${uid}-paper" x1="0.1" y1="0" x2="0.9" y2="1">
        <stop offset="0" stop-color="#ffffff"/>
        <stop offset="0.55" stop-color="#f1f5f9"/>
        <stop offset="1" stop-color="#cbd5e1"/>
      </linearGradient>
      <linearGradient id="${uid}-gold" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#fff9c4"/>
        <stop offset="0.5" stop-color="#fbbf24"/>
        <stop offset="1" stop-color="#b45309"/>
      </linearGradient>
      <linearGradient id="${uid}-green" x1="0.15" y1="0" x2="0.85" y2="1">
        <stop offset="0" stop-color="#bef264"/>
        <stop offset="0.5" stop-color="#22c55e"/>
        <stop offset="1" stop-color="#15803d"/>
      </linearGradient>
      <radialGradient id="${uid}-glow" cx="0.5" cy="0.5" r="0.5">
        <stop offset="0" stop-color="#86efac" stop-opacity="0.45"/>
        <stop offset="1" stop-color="#86efac" stop-opacity="0"/>
      </radialGradient>
    </defs>
    <ellipse cx="48" cy="50" rx="44" ry="42" fill="url(#${uid}-glow)"/>
    <ellipse cx="48" cy="88" rx="26" ry="5" fill="#12071f" opacity="0.32"/>
    <g transform="rotate(-5 48 50)">
      <rect x="20" y="16" width="54" height="66" rx="10" fill="#1e3a8a" stroke="#0f172a" stroke-width="2.2"/>
      <rect x="25" y="21" width="44" height="55" rx="6" fill="url(#${uid}-paper)" stroke="#94a3b8" stroke-width="1.6"/>
      <rect x="37" y="8" width="20" height="12" rx="4" fill="url(#${uid}-gold)" stroke="#92400e" stroke-width="1.8"/>
      <circle cx="47" cy="13" r="2.4" fill="#fffbe6" opacity="0.85"/>
      <rect x="31" y="28" width="32" height="3.4" rx="1.7" fill="#94a3b8" opacity="0.65"/>
      <rect x="31" y="36" width="8" height="8" rx="2.2" fill="#38bdf8" stroke="#0369a1" stroke-width="1.2"/>
      <path d="M33 40l2 2 3.4-3.8" fill="none" stroke="#ffffff" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>
      <rect x="42" y="37.4" width="21" height="4" rx="2" fill="#64748b" opacity="0.55"/>
      <rect x="31" y="49" width="8" height="8" rx="2.2" fill="#a78bfa" stroke="#5b21b6" stroke-width="1.2"/>
      <path d="M33 53l2 2 3.4-3.8" fill="none" stroke="#ffffff" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>
      <rect x="42" y="50.4" width="18" height="4" rx="2" fill="#64748b" opacity="0.5"/>
      <path d="M27 26v44" fill="none" stroke="#ffffff" stroke-width="2" stroke-linecap="round" opacity="0.55"/>
    </g>
    <circle cx="67" cy="66" r="18" fill="url(#${uid}-green)" stroke="#14532d" stroke-width="2.6"/>
    <circle cx="67" cy="66" r="13.4" fill="none" stroke="#ffffff" stroke-width="2" opacity="0.3"/>
    <path d="M58.6 66.4l5.6 5.8 11.4-12.4" fill="none" stroke="#ffffff" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M58.6 66.4l5.6 5.8 11.4-12.4" fill="none" stroke="#dcfce7" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" opacity="0.75"/>
    <path d="M14 18l1.6 3.4 3.4 1.6-3.4 1.6-1.6 3.4-1.6-3.4-3.4-1.6 3.4-1.6z" fill="#fde68a"/>
    <path d="M83 28l1.2 2.4 2.4 1.2-2.4 1.2-1.2 2.4-1.2-2.4-2.4-1.2 2.4-1.2z" fill="#bae6fd"/>
    <circle cx="14" cy="74" r="2" fill="#86efac" opacity="0.85"/>
  `);
}

/** «Награда»: группа из подарочной коробки и стопки монет. */
export function rewardChestArt(uid: string): string {
  return svgWrap(`
    <defs>
      <linearGradient id="${uid}-box" x1="0.1" y1="0" x2="0.9" y2="1">
        <stop offset="0" stop-color="#c4b5fd"/>
        <stop offset="0.4" stop-color="#8b5cf6"/>
        <stop offset="1" stop-color="#4c1d95"/>
      </linearGradient>
      <linearGradient id="${uid}-lid" x1="0.2" y1="0" x2="0.8" y2="1">
        <stop offset="0" stop-color="#ede9fe"/>
        <stop offset="0.45" stop-color="#a78bfa"/>
        <stop offset="1" stop-color="#6d28d9"/>
      </linearGradient>
      <linearGradient id="${uid}-gold" x1="0.1" y1="0" x2="0.9" y2="1">
        <stop offset="0" stop-color="#fff9c4"/>
        <stop offset="0.4" stop-color="#fde047"/>
        <stop offset="0.78" stop-color="#f59e0b"/>
        <stop offset="1" stop-color="#b45309"/>
      </linearGradient>
      <linearGradient id="${uid}-coin" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#fff7c2"/>
        <stop offset="0.5" stop-color="#fbbf24"/>
        <stop offset="1" stop-color="#b45309"/>
      </linearGradient>
      <radialGradient id="${uid}-glow" cx="0.5" cy="0.5" r="0.5">
        <stop offset="0" stop-color="#fde68a" stop-opacity="0.45"/>
        <stop offset="1" stop-color="#fde68a" stop-opacity="0"/>
      </radialGradient>
    </defs>
    <ellipse cx="48" cy="50" rx="45" ry="42" fill="url(#${uid}-glow)"/>
    <ellipse cx="48" cy="88" rx="30" ry="5" fill="#12071f" opacity="0.34"/>
    <!-- подарочная коробка -->
    <rect x="12" y="44" width="42" height="37" rx="6" fill="url(#${uid}-box)" stroke="#3b0764" stroke-width="2.2"/>
    <rect x="9" y="33" width="48" height="15" rx="5" fill="url(#${uid}-lid)" stroke="#3b0764" stroke-width="2.2"/>
    <rect x="28.5" y="34" width="9" height="47" fill="url(#${uid}-gold)" stroke="#92400e" stroke-width="1.3"/>
    <path d="M31 36v42" fill="none" stroke="#fffbe6" stroke-width="1.8" stroke-linecap="round" opacity="0.7"/>
    <path d="M33 33c-6-1-13-4-13.4-10-.2-3.8 5-5.4 8.4-2 3 2.8 4.6 7.6 5 12z" fill="url(#${uid}-gold)" stroke="#92400e" stroke-width="1.7" stroke-linejoin="round"/>
    <path d="M33.6 33c6-.6 13.4-3.8 13.8-9.8.2-3.8-5-5.4-8.4-2-3 2.8-4.8 7.4-5.4 11.8z" fill="url(#${uid}-gold)" stroke="#92400e" stroke-width="1.7" stroke-linejoin="round"/>
    <circle cx="33.4" cy="34" r="4.4" fill="url(#${uid}-gold)" stroke="#92400e" stroke-width="1.6"/>
    <path d="M16 54v20" fill="none" stroke="#ede9fe" stroke-width="2" stroke-linecap="round" opacity="0.55"/>
    <!-- стопка монет -->
    <ellipse cx="65" cy="80" rx="18" ry="6" fill="#78350f"/>
    <ellipse cx="65" cy="77.6" rx="17" ry="6.2" fill="url(#${uid}-coin)" stroke="#78350f" stroke-width="1.8"/>
    <ellipse cx="65" cy="71.8" rx="17" ry="6.2" fill="url(#${uid}-coin)" stroke="#78350f" stroke-width="1.8"/>
    <ellipse cx="65" cy="66" rx="17" ry="6.2" fill="url(#${uid}-coin)" stroke="#78350f" stroke-width="1.8"/>
    <ellipse cx="65" cy="60.2" rx="17" ry="6.2" fill="url(#${uid}-coin)" stroke="#78350f" stroke-width="1.8"/>
    <path d="M51 60c2 3 8 4.8 14 4.8s12-1.8 14-4.8" fill="none" stroke="#b45309" stroke-width="1.6" opacity="0.65"/>
    <path d="M65 57.4l1.5 3 3.3.5-2.4 2.3.6 3.3-3-1.6-3 1.6.6-3.3-2.4-2.3 3.3-.5z" fill="#b45309" opacity="0.72"/>
    <ellipse cx="56.4" cy="57.6" rx="5.2" ry="1.8" fill="#fffbeb" opacity="0.6" transform="rotate(-12 56.4 57.6)"/>
    <path d="M75 47l1.8 3.6 3.6 1.8-3.6 1.8-1.8 3.6-1.8-3.6-3.6-1.8 3.6-1.8z" fill="#fde68a"/>
    <path d="M14 14l1.4 3 3 1.4-3 1.4-1.4 3-1.4-3-3-1.4 3-1.4z" fill="#fff7c2" opacity="0.9"/>
    <circle cx="84" cy="76" r="2.2" fill="#fde68a" opacity="0.85"/>
  `);
}

// Ветви лаврового венка: эллипсы-листья по дуге с зеркальным отражением правой стороны.
function laurelLeaves(uid: string): string {
  const cx = 48;
  const cy = 50;
  const leaves: string[] = [];
  const count = 8;
  const radii: ReadonlyArray<readonly [number, number, number]> = [
    [33, 1, 0.96],
    [39, 0.8, 0.82],
  ];
  for (let i = 0; i < count; i += 1) {
    const t = i / (count - 1);
    const deg = 104 + (248 - 104) * t;
    const rad = (deg * Math.PI) / 180;
    for (const [radius, size, opacity] of radii) {
      const x = cx + Math.cos(rad) * radius;
      const y = cy + Math.sin(rad) * radius;
      const rx = 6.2 * size;
      const ry = 2.7 * size;
      const rot = deg + 90;
      const fill = i % 2 === 0 ? `url(#${uid}-leafA)` : `url(#${uid}-leafB)`;
      leaves.push(
        `<ellipse cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" rx="${rx.toFixed(1)}" ry="${ry.toFixed(1)}" transform="rotate(${rot.toFixed(1)} ${x.toFixed(1)} ${y.toFixed(1)})" fill="${fill}" stroke="#78350f" stroke-width="1" opacity="${opacity}"/>`,
      );
      const mx = (2 * cx - x).toFixed(1);
      const mrot = (-rot).toFixed(1);
      leaves.push(
        `<ellipse cx="${mx}" cy="${y.toFixed(1)}" rx="${rx.toFixed(1)}" ry="${ry.toFixed(1)}" transform="rotate(${mrot} ${mx} ${y.toFixed(1)})" fill="${fill}" stroke="#78350f" stroke-width="1" opacity="${opacity}"/>`,
      );
    }
  }
  return leaves.join('');
}

/** «Ангар»: силуэт танка в золотом лавровом венке на тёмном медальоне. */
export function hangarWreathArt(uid: string): string {
  return svgWrap(`
    <defs>
      <radialGradient id="${uid}-medal" cx="0.5" cy="0.4" r="0.62">
        <stop offset="0" stop-color="#3b3f9e"/>
        <stop offset="0.55" stop-color="#241b6b"/>
        <stop offset="1" stop-color="#100a2e"/>
      </radialGradient>
      <linearGradient id="${uid}-leafA" x1="0.2" y1="0" x2="0.8" y2="1">
        <stop offset="0" stop-color="#fff9c4"/>
        <stop offset="0.45" stop-color="#fbbf24"/>
        <stop offset="1" stop-color="#b45309"/>
      </linearGradient>
      <linearGradient id="${uid}-leafB" x1="0.2" y1="0" x2="0.8" y2="1">
        <stop offset="0" stop-color="#fef08a"/>
        <stop offset="0.5" stop-color="#f59e0b"/>
        <stop offset="1" stop-color="#92400e"/>
      </linearGradient>
      <linearGradient id="${uid}-tank" x1="0.1" y1="0" x2="0.9" y2="1">
        <stop offset="0" stop-color="#fffbe6"/>
        <stop offset="0.35" stop-color="#fde047"/>
        <stop offset="0.72" stop-color="#f59e0b"/>
        <stop offset="1" stop-color="#92400e"/>
      </linearGradient>
      <radialGradient id="${uid}-glow" cx="0.5" cy="0.5" r="0.5">
        <stop offset="0" stop-color="#fde68a" stop-opacity="0.4"/>
        <stop offset="1" stop-color="#fde68a" stop-opacity="0"/>
      </radialGradient>
    </defs>
    <circle cx="48" cy="48" r="47" fill="url(#${uid}-glow)"/>
    <ellipse cx="48" cy="88" rx="24" ry="4.4" fill="#12071f" opacity="0.34"/>
    <circle cx="48" cy="50" r="35" fill="url(#${uid}-medal)" stroke="#f59e0b" stroke-width="2.6"/>
    <circle cx="48" cy="50" r="30.4" fill="none" stroke="#fde68a" stroke-width="1.2" opacity="0.45"/>
    <path d="M48 86 C26 80 12 60 16 34" fill="none" stroke="#92400e" stroke-width="2.4" stroke-linecap="round"/>
    <path d="M48 86 C70 80 84 60 80 34" fill="none" stroke="#92400e" stroke-width="2.4" stroke-linecap="round"/>
    ${laurelLeaves(uid)}
    <!-- силуэт танка -->
    <g>
      <rect x="24" y="58" width="48" height="12" rx="6" fill="#1e1b4b" stroke="#0f0a2e" stroke-width="1.8"/>
      <circle cx="33" cy="64" r="4" fill="url(#${uid}-tank)" stroke="#92400e" stroke-width="1.2"/>
      <circle cx="48" cy="64" r="4" fill="url(#${uid}-tank)" stroke="#92400e" stroke-width="1.2"/>
      <circle cx="63" cy="64" r="4" fill="url(#${uid}-tank)" stroke="#92400e" stroke-width="1.2"/>
      <path d="M27 57 L32 49 H58 L66 53 L70 57 Z" fill="url(#${uid}-tank)" stroke="#78350f" stroke-width="1.8" stroke-linejoin="round"/>
      <path d="M32 50.4H56.6L63 53.4H30Z" fill="#fffbe6" opacity="0.55"/>
      <rect x="38" y="42" width="18" height="8.4" rx="3" fill="url(#${uid}-tank)" stroke="#78350f" stroke-width="1.8"/>
      <rect x="54" y="43.6" width="21" height="4.6" rx="2.3" fill="url(#${uid}-tank)" stroke="#78350f" stroke-width="1.8"/>
      <rect x="71" y="41.8" width="5" height="8.2" rx="2" fill="url(#${uid}-tank)" stroke="#78350f" stroke-width="1.5"/>
      <path d="M41 44h9" fill="none" stroke="#fffbe6" stroke-width="1.6" stroke-linecap="round" opacity="0.8"/>
      <path d="M46.4 42V34" fill="none" stroke="#fde68a" stroke-width="1.8" stroke-linecap="round"/>
      <path d="M46.4 34l7 2.4-7 2.4z" fill="#fde047" stroke="#92400e" stroke-width="0.9" stroke-linejoin="round"/>
      <path d="M36 53l2-2" fill="none" stroke="#fffbe6" stroke-width="1.4" stroke-linecap="round" opacity="0.8"/>
    </g>
    <path d="M48 8l2.4 5 5.4.7-4 3.7 1 5.4-4.8-2.7-4.8 2.7 1-5.4-4-3.7 5.4-.7z" fill="url(#${uid}-leafA)" stroke="#78350f" stroke-width="1.4" stroke-linejoin="round"/>
    <path d="M17 20l1.4 3 3 1.4-3 1.4-1.4 3-1.4-3-3-1.4 3-1.4z" fill="#fde68a"/>
    <path d="M81 22l1.2 2.6 2.6 1.2-2.6 1.2-1.2 2.6-1.2-2.6-2.6-1.2 2.6-1.2z" fill="#fff7c2" opacity="0.9"/>
  `);
}

// --- Ангар: Pop-Out кнопки навигации ---------------------------------------

/** «Прогресс»: объёмный график роста с золотой стрелой и звездой. */
export function hangarProgressArt(uid: string): string {
  return svgWrap(`
    <defs>
      <linearGradient id="${uid}-bar1" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#bae6fd"/>
        <stop offset="0.4" stop-color="#38bdf8"/>
        <stop offset="1" stop-color="#0369a1"/>
      </linearGradient>
      <linearGradient id="${uid}-bar2" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#93c5fd"/>
        <stop offset="0.4" stop-color="#3b82f6"/>
        <stop offset="1" stop-color="#1e3a8a"/>
      </linearGradient>
      <linearGradient id="${uid}-bar3" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#e9d5ff"/>
        <stop offset="0.4" stop-color="#a855f7"/>
        <stop offset="1" stop-color="#4c1d95"/>
      </linearGradient>
      <linearGradient id="${uid}-gold" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="#fff9c4"/>
        <stop offset="0.45" stop-color="#fbbf24"/>
        <stop offset="1" stop-color="#b45309"/>
      </linearGradient>
      <radialGradient id="${uid}-glow" cx="0.5" cy="0.5" r="0.5">
        <stop offset="0" stop-color="#7dd3fc" stop-opacity="0.45"/>
        <stop offset="1" stop-color="#7dd3fc" stop-opacity="0"/>
      </radialGradient>
    </defs>
    <ellipse cx="48" cy="48" rx="46" ry="44" fill="url(#${uid}-glow)"/>
    <ellipse cx="48" cy="84" rx="34" ry="7" fill="#0b1f3a" opacity="0.45"/>
    <rect x="16" y="86" width="64" height="4" rx="2" fill="#0c4a6e" opacity="0.55"/>
    <rect x="16" y="54" width="18" height="30" rx="5" fill="url(#${uid}-bar1)" stroke="#0c4a6e" stroke-width="2"/>
    <rect x="39" y="42" width="18" height="42" rx="5" fill="url(#${uid}-bar2)" stroke="#172554" stroke-width="2"/>
    <rect x="62" y="30" width="18" height="54" rx="5" fill="url(#${uid}-bar3)" stroke="#3b0764" stroke-width="2"/>
    <path d="M19 58h8M42 46h8M65 34h8" fill="none" stroke="#ffffff" stroke-width="2.2" stroke-linecap="round" opacity="0.65"/>
    <path d="M20 60l.8 1.8 1.8.8-1.8.8-.8 1.8-.8-1.8-1.8-.8 1.8-.8z" fill="#bae6fd" opacity="0.75"/>
    <path d="M13 57 C30 51 46 42 70 22" fill="none" stroke="#78350f" stroke-width="7" stroke-linecap="round" opacity="0.45"/>
    <path d="M13 55 C30 49 46 40 69 20" fill="none" stroke="url(#${uid}-gold)" stroke-width="4.4" stroke-linecap="round"/>
    <path d="M66 12 L80 17 L70 27 Z" fill="url(#${uid}-gold)" stroke="#92400e" stroke-width="1.8" stroke-linejoin="round"/>
    <path d="M76 8l2 4.4 4.4 2-4.4 2-2 4.4-2-4.4-4.4-2 4.4-2z" fill="#fff7c2" stroke="#b45309" stroke-width="1.2"/>
    <path d="M12 26l1.4 3 3 1.4-3 1.4-1.4 3-1.4-3-3-1.4 3-1.4z" fill="#fde68a"/>
  `);
}

/** «Достижения»: золотой кубок со звездой. */
export function hangarAchievementsArt(uid: string): string {
  return svgWrap(`
    <defs>
      <linearGradient id="${uid}-gold" x1="0.15" y1="0" x2="0.85" y2="1">
        <stop offset="0" stop-color="#fffde7"/>
        <stop offset="0.32" stop-color="#fde047"/>
        <stop offset="0.68" stop-color="#f59e0b"/>
        <stop offset="1" stop-color="#92400e"/>
      </linearGradient>
      <linearGradient id="${uid}-goldDark" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="#fbbf24"/>
        <stop offset="1" stop-color="#78350f"/>
      </linearGradient>
      <radialGradient id="${uid}-glow" cx="0.5" cy="0.42" r="0.55">
        <stop offset="0" stop-color="#fde68a" stop-opacity="0.55"/>
        <stop offset="1" stop-color="#fde68a" stop-opacity="0"/>
      </radialGradient>
    </defs>
    <circle cx="48" cy="44" r="45" fill="url(#${uid}-glow)"/>
    <ellipse cx="48" cy="88" rx="26" ry="5" fill="#3b1d05" opacity="0.4"/>
    <path d="M28 22 C10 20 8 40 26 46" fill="none" stroke="#78350f" stroke-width="7" stroke-linecap="round"/>
    <path d="M28 22 C10 20 8 40 26 46" fill="none" stroke="url(#${uid}-gold)" stroke-width="4" stroke-linecap="round"/>
    <path d="M68 22 C86 20 88 40 70 46" fill="none" stroke="#78350f" stroke-width="7" stroke-linecap="round"/>
    <path d="M68 22 C86 20 88 40 70 46" fill="none" stroke="url(#${uid}-gold)" stroke-width="4" stroke-linecap="round"/>
    <path d="M26 14 H70 V36 C70 52 60 62 48 64 C36 62 26 52 26 36 Z" fill="url(#${uid}-gold)" stroke="#78350f" stroke-width="2.6" stroke-linejoin="round"/>
    <path d="M48 16 H67 V36 C67 49 59 58 48 61 Z" fill="#92400e" opacity="0.18"/>
    <rect x="24" y="9" width="48" height="9" rx="4.5" fill="url(#${uid}-gold)" stroke="#78350f" stroke-width="2.4"/>
    <path d="M32 20 C32 30 33 40 38 48" fill="none" stroke="#fffde7" stroke-width="2.6" stroke-linecap="round" opacity="0.75"/>
    <path d="M48 24l3.4 7 7.8 1.1-5.6 5.4 1.3 7.8L48 41.5l-6.9 3.8 1.3-7.8-5.6-5.4 7.8-1.1z" fill="#fffbe6" stroke="#92400e" stroke-width="1.4" stroke-linejoin="round"/>
    <path d="M42 62 H54 L52 76 H44 Z" fill="url(#${uid}-goldDark)" stroke="#78350f" stroke-width="2.2" stroke-linejoin="round"/>
    <path d="M44 76 H52" fill="none" stroke="#fef3c7" stroke-width="1.6" opacity="0.6"/>
    <rect x="32" y="76" width="32" height="9" rx="4" fill="url(#${uid}-gold)" stroke="#78350f" stroke-width="2.4"/>
    <path d="M36 78.4h18" fill="none" stroke="#fffde7" stroke-width="1.8" stroke-linecap="round" opacity="0.7"/>
    <path d="M14 12l1.6 3.4 3.4 1.6-3.4 1.6-1.6 3.4-1.6-3.4-3.4-1.6 3.4-1.6z" fill="#fde68a"/>
    <path d="M82 18l1.4 3 3 1.4-3 1.4-1.4 3-1.4-3-3-1.4 3-1.4z" fill="#fff7c2"/>
    <circle cx="84" cy="62" r="2.2" fill="#fde68a" opacity="0.9"/>
    <circle cx="12" cy="64" r="1.8" fill="#fbbf24" opacity="0.85"/>
  `);
}

/** «Навыки»: веер из трёх карт с молнией, шестерёнкой и пламенем. */
export function hangarSkillsArt(uid: string): string {
  return svgWrap(`
    <defs>
      <linearGradient id="${uid}-cBlue" x1="0.1" y1="0" x2="0.9" y2="1">
        <stop offset="0" stop-color="#bae6fd"/>
        <stop offset="0.4" stop-color="#38bdf8"/>
        <stop offset="1" stop-color="#1d4ed8"/>
      </linearGradient>
      <linearGradient id="${uid}-cPurple" x1="0.1" y1="0" x2="0.9" y2="1">
        <stop offset="0" stop-color="#e9d5ff"/>
        <stop offset="0.4" stop-color="#a855f7"/>
        <stop offset="1" stop-color="#4c1d95"/>
      </linearGradient>
      <linearGradient id="${uid}-cRose" x1="0.1" y1="0" x2="0.9" y2="1">
        <stop offset="0" stop-color="#fecdd3"/>
        <stop offset="0.4" stop-color="#fb7185"/>
        <stop offset="1" stop-color="#9f1239"/>
      </linearGradient>
      <linearGradient id="${uid}-gold" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#fffde7"/>
        <stop offset="0.5" stop-color="#fde047"/>
        <stop offset="1" stop-color="#d97706"/>
      </linearGradient>
      <radialGradient id="${uid}-glow" cx="0.5" cy="0.5" r="0.5">
        <stop offset="0" stop-color="#c4b5fd" stop-opacity="0.45"/>
        <stop offset="1" stop-color="#c4b5fd" stop-opacity="0"/>
      </radialGradient>
    </defs>
    <ellipse cx="48" cy="48" rx="46" ry="44" fill="url(#${uid}-glow)"/>
    <ellipse cx="48" cy="86" rx="30" ry="6" fill="#12071f" opacity="0.36"/>
    <g transform="rotate(-26 48 80)">
      <rect x="31" y="28" width="34" height="48" rx="7" fill="url(#${uid}-cBlue)" stroke="#0c4a6e" stroke-width="2.4"/>
      <rect x="35" y="32" width="26" height="40" rx="4" fill="none" stroke="#e0f2fe" stroke-width="1.4" opacity="0.6"/>
      <path d="M52 36 L40 52 H48 L43 66 L57 48 H49 Z" fill="#fffbe6" stroke="#0369a1" stroke-width="1.2" stroke-linejoin="round"/>
    </g>
    <g transform="rotate(26 48 80)">
      <rect x="31" y="28" width="34" height="48" rx="7" fill="url(#${uid}-cRose)" stroke="#7f1d1d" stroke-width="2.4"/>
      <rect x="35" y="32" width="26" height="40" rx="4" fill="none" stroke="#ffe4e6" stroke-width="1.4" opacity="0.6"/>
      <path d="M48 38 C52 44 55 47 54 54 C53 60 50 63 48 64 C46 63 43 60 42 54 C41 48 45 44 48 38 Z" fill="#fff7c2" stroke="#9a3412" stroke-width="1.2"/>
      <path d="M48 50 C50 53 51 55 50 58 C49.4 60 48.8 61 48 61.4 C47.2 61 46.4 59.6 46.2 57.6 C46 55 47 53 48 50 Z" fill="#fbbf24"/>
    </g>
    <g>
      <rect x="30" y="24" width="36" height="50" rx="7" fill="url(#${uid}-cPurple)" stroke="#3b0764" stroke-width="2.6"/>
      <rect x="34.4" y="28.4" width="27.2" height="41.2" rx="4" fill="none" stroke="#f3e8ff" stroke-width="1.5" opacity="0.65"/>
      <path d="M39 38l7 6 7-6M39 48l7 6 7-6M39 58l7 4 7-4" fill="none" stroke="#fde047" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" opacity="0.35"/>
      <circle cx="48" cy="46" r="9" fill="url(#${uid}-gold)" stroke="#78350f" stroke-width="2"/>
      <path d="M48 40.4l1.8 3.8 4 .5-2.9 2.8.7 4.1L48 49.6l-3.6 2 .7-4.1-2.9-2.8 4-.5z" fill="#fffbe6" stroke="#b45309" stroke-width="0.9" stroke-linejoin="round"/>
      <path d="M35 26.6h14" fill="none" stroke="#ffffff" stroke-width="2" stroke-linecap="round" opacity="0.65"/>
    </g>
    <path d="M48 12l2 4.2 4.2 2-4.2 2-2 4.2-2-4.2-4.2-2 4.2-2z" fill="#fde68a" stroke="#b45309" stroke-width="1.2"/>
    <path d="M14 26l1.4 3 3 1.4-3 1.4-1.4 3-1.4-3-3-1.4 3-1.4z" fill="#bae6fd"/>
    <path d="M82 32l1.2 2.6 2.6 1.2-2.6 1.2-1.2 2.6-1.2-2.6-2.6-1.2 2.6-1.2z" fill="#fecdd3"/>
  `);
}
