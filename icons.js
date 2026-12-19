// Crisp, unmistakable custom SVG icons for fast visual recognition in emergency field work

export const PERSON_TYPES = [
  {
    id: 'hombre',
    label: 'Hombre',
    colorClass: 'person-hombre',
    svg: `
      <svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
        <circle cx="32" cy="18" r="10.5" fill="currentColor" opacity="0.16" stroke="currentColor" stroke-width="3.2"/>
        <path d="M14 54C14 42.5 21.5 34 32 34C42.5 34 50 42.5 50 54" fill="currentColor" opacity="0.14"/>
        <path d="M14 54C14 42.5 21.5 34 32 34C42.5 34 50 42.5 50 54" stroke="currentColor" stroke-width="3.4" stroke-linecap="round"/>
        <path d="M26 35.5L32 42L38 35.5" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/>
      </svg>
    `,
  },
  {
    id: 'mujer',
    label: 'Mujer',
    colorClass: 'person-mujer',
    svg: `
      <svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
        <path d="M20 26C19 16 23.5 9 32 9C40.5 9 45 16 44 26" stroke="currentColor" stroke-width="3" stroke-linecap="round"/>
        <circle cx="32" cy="19" r="9.5" fill="currentColor" opacity="0.16" stroke="currentColor" stroke-width="3.2"/>
        <path d="M16 54L22.5 36.5C24 34 27.5 33 32 33C36.5 33 40 34 41.5 36.5L48 54" fill="currentColor" opacity="0.14"/>
        <path d="M16 54L22.5 36.5C24 34 27.5 33 32 33C36.5 33 40 34 41.5 36.5L48 54" stroke="currentColor" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/>
      </svg>
    `,
  },
  {
    id: 'nino',
    label: 'Niño',
    colorClass: 'person-nino',
    svg: `
      <svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
        <circle cx="32" cy="24" r="9.5" fill="currentColor" opacity="0.16" stroke="currentColor" stroke-width="3.2"/>
        <path d="M24 19C26.5 14.5 32 13 38 15" stroke="currentColor" stroke-width="3" stroke-linecap="round"/>
        <path d="M18 54C18 45.5 24 39 32 39C40 39 46 45.5 46 54" fill="currentColor" opacity="0.14"/>
        <path d="M18 54C18 45.5 24 39 32 39C40 39 46 45.5 46 54" stroke="currentColor" stroke-width="3.4" stroke-linecap="round"/>
        <circle cx="29" cy="24" r="1.4" fill="currentColor"/>
        <circle cx="35" cy="24" r="1.4" fill="currentColor"/>
        <path d="M29.5 28C30.8 29.2 33.2 29.2 34.5 28" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>
      </svg>
    `,
  },
  {
    id: 'nina',
    label: 'Niña',
    colorClass: 'person-nina',
    svg: `
      <svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
        <circle cx="20" cy="23" r="4.2" fill="currentColor" opacity="0.22" stroke="currentColor" stroke-width="2.6"/>
        <circle cx="44" cy="23" r="4.2" fill="currentColor" opacity="0.22" stroke="currentColor" stroke-width="2.6"/>
        <circle cx="32" cy="24" r="9.2" fill="currentColor" opacity="0.16" stroke="currentColor" stroke-width="3.2"/>
        <path d="M19 54L24 41C25.5 39 28.5 38.5 32 38.5C35.5 38.5 38.5 39 40 41L45 54" fill="currentColor" opacity="0.14"/>
        <path d="M19 54L24 41C25.5 39 28.5 38.5 32 38.5C35.5 38.5 38.5 39 40 41L45 54" stroke="currentColor" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/>
        <circle cx="29" cy="24" r="1.4" fill="currentColor"/>
        <circle cx="35" cy="24" r="1.4" fill="currentColor"/>
        <path d="M29.5 28C30.8 29.2 33.2 29.2 34.5 28" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>
      </svg>
    `,
  },
];

export const PRODUCTS = [
  {
    id: 'agua',
    label: 'Agua',
    shortLabel: 'Agua',
    colorClass: 'prod-agua',
    svg: `
      <svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
        <rect x="26" y="7" width="12" height="6" rx="2" fill="currentColor"/>
        <path d="M24 13H40L43 22V51C43 54.3 40.3 57 37 57H27C23.7 57 21 54.3 21 51V22L24 13Z" fill="currentColor" opacity="0.14" stroke="currentColor" stroke-width="3.2" stroke-linejoin="round"/>
        <path d="M21 31H43V44H21V31Z" fill="currentColor" opacity="0.22"/>
        <path d="M32 33C32 33 27.5 37.8 27.5 40.5C27.5 43 29.5 45 32 45C34.5 45 36.5 43 36.5 40.5C36.5 37.8 32 33 32 33Z" fill="currentColor"/>
      </svg>
    `,
  },
  {
    id: 'barrita',
    label: 'Barrita energética',
    shortLabel: 'Barrita',
    colorClass: 'prod-barrita',
    svg: `
      <svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
        <path d="M12 24L16 20H48L52 24V40L48 44H16L12 40V24Z" fill="currentColor" opacity="0.16" stroke="currentColor" stroke-width="3.2" stroke-linejoin="round"/>
        <path d="M8 21L12 25M8 43L12 39M56 21L52 25M56 43L52 39" stroke="currentColor" stroke-width="3" stroke-linecap="round"/>
        <path d="M34 23L27 33H33L30 41L38 31H32L34 23Z" fill="currentColor"/>
      </svg>
    `,
  },
  {
    id: 'manta',
    label: 'Manta',
    shortLabel: 'Manta',
    colorClass: 'prod-manta',
    svg: `
      <svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
        <rect x="11" y="16" width="42" height="14" rx="7" fill="currentColor" opacity="0.18" stroke="currentColor" stroke-width="3.2"/>
        <rect x="11" y="28" width="42" height="14" rx="7" fill="currentColor" opacity="0.12" stroke="currentColor" stroke-width="3.2"/>
        <rect x="11" y="40" width="42" height="11" rx="5.5" fill="currentColor" opacity="0.22" stroke="currentColor" stroke-width="3.2"/>
        <path d="M18 23H46" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" opacity="0.6"/>
      </svg>
    `,
  },
  {
    id: 'toallitas',
    label: 'Toallitas refrescantes',
    shortLabel: 'Toallitas',
    colorClass: 'prod-toallitas',
    svg: `
      <svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
        <rect x="10" y="24" width="44" height="28" rx="8" fill="currentColor" opacity="0.16" stroke="currentColor" stroke-width="3.2"/>
        <path d="M22 24C22 17 26.5 12 32 12C37.5 12 40 16 42 24" fill="currentColor" opacity="0.12" stroke="currentColor" stroke-width="3" stroke-linecap="round"/>
        <ellipse cx="32" cy="36" rx="11" ry="5" fill="currentColor" opacity="0.24" stroke="currentColor" stroke-width="2.4"/>
        <path d="M49 12V18M46 15H52" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/>
      </svg>
    `,
  },
  {
    id: 'manta_sirius',
    label: 'Manta térmica',
    shortLabel: 'Manta térmica',
    colorClass: 'prod-sirius',
    wide: true,
    svg: `
      <svg viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
        <path d="M14 14H44L52 22V50H14V14Z" fill="currentColor" opacity="0.2" stroke="currentColor" stroke-width="3.2" stroke-linejoin="round"/>
        <path d="M44 14V22H52" stroke="currentColor" stroke-width="3" stroke-linejoin="round"/>
        <path d="M31 23L33.6 29.4L40 32L33.6 34.6L31 41L28.4 34.6L22 32L28.4 29.4L31 23Z" fill="currentColor"/>
        <path d="M20 45H44" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-dasharray="4 4"/>
      </svg>
    `,
  },
];

export const PERSON_LABELS = Object.fromEntries(PERSON_TYPES.map((p) => [p.id, p.label]));
export const PRODUCT_LABELS = Object.fromEntries(PRODUCTS.map((p) => [p.id, p.label]));
