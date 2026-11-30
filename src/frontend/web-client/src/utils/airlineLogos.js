const AIRLINE_LOGO_RULES = [
  {
    src: '/assets/logo/vietnamairlines.png',
    codes: ['VN', 'HVN'],
    keywords: ['vietnam airlines'],
  },
  {
    src: '/assets/logo/vietjet.svg',
    codes: ['VJ', 'VJC'],
    keywords: ['vietjet'],
  },
  {
    src: '/assets/logo/bamboo.png',
    codes: ['QH', 'BAV'],
    keywords: ['bamboo'],
  },
  {
    src: '/assets/logo/viettravelairlines.png',
    codes: ['VU', 'VAG'],
    keywords: ['vietravel', 'viettravel'],
  },
  {
    src: '/assets/logo/pacific.png',
    codes: ['BL', 'PIC'],
    keywords: ['pacific'],
  },
  {
    src: '/assets/logo/vasco.png',
    codes: ['0V', 'VFC'],
    keywords: ['vasco', 'vietnam air services'],
  },
  {
    src: '/assets/logo/singapore.png',
    codes: ['SQ', 'SIA'],
    keywords: ['singapore'],
  },
  {
    src: '/assets/logo/korean.png',
    codes: ['KE', 'KAL'],
    keywords: ['korean'],
  },
];

export const DEFAULT_AIRLINE_LOGO = '/assets/logo/logo.png';

const airlineLogoResolutionCache = new Map();
const preloadedLogoSet = new Set();

export const preloadAirlineLogos = () => {
  if (typeof window === 'undefined') return;
  const allUrls = [
    ...AIRLINE_LOGO_RULES.map((rule) => rule.src),
    DEFAULT_AIRLINE_LOGO,
  ];
  allUrls.forEach((url) => {
    if (!preloadedLogoSet.has(url)) {
      const img = new window.Image();
      img.decoding = 'async';
      img.src = url;
      preloadedLogoSet.add(url);
    }
  });
};

export const getAirlineLogoSrc = (airlineName, airlineCode) => {
  const normalizedName = String(airlineName || '')
    .trim()
    .toLowerCase();
  const normalizedCode = String(airlineCode || '')
    .trim()
    .toUpperCase();
  const cacheKey = `${normalizedName}|${normalizedCode}`;

  if (airlineLogoResolutionCache.has(cacheKey)) {
    return airlineLogoResolutionCache.get(cacheKey);
  }

  let matchedLogo = null;
  for (const rule of AIRLINE_LOGO_RULES) {
    if (
      (normalizedName && rule.keywords.some((kw) => normalizedName.includes(kw))) ||
      (normalizedCode && rule.codes.includes(normalizedCode))
    ) {
      matchedLogo = rule.src;
      break;
    }
  }

  const resolvedSrc = matchedLogo || DEFAULT_AIRLINE_LOGO;
  airlineLogoResolutionCache.set(cacheKey, resolvedSrc);
  return resolvedSrc;
};
