import typography from '@tailwindcss/typography';

/**
 * "Fosforlu Kalem" tasarım sistemi
 * - Kâğıt (paper) zemin, mürekkep (ink) metin, sıcak nötr griler
 * - Tek imza vurgu rengi (hl): yapay zekanın dokunduğu her şey (özet, çeviri, olasılık, anahtar cümle)
 * - Kırmızı (accent) yalnızca canlı / son dakika içindir
 * - Başlıklar Newsreader, arayüz ve rakamlar Archivo (dar genişlik: `.cond`)
 */
const ink = '#0F0F0E';
const paper = '#F4F4F0';

/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      fontFamily: {
        sans: ['Archivo', 'system-ui', 'sans-serif'],
        serif: ['Newsreader', 'Georgia', 'serif'],
        editorial: ['Newsreader', 'Georgia', 'serif'],
        // Sistem mono yerine Archivo: rakamlar `tabular` ile hizalanır
        mono: ['Archivo', 'ui-monospace', 'monospace'],
      },
      colors: {
        ink,
        paper,
        black: ink,
        white: paper,
        // Kâğıtla uyumlu, hafif sıcak nötr gri skalası
        gray: {
          50: '#EDEDE8',
          100: '#E6E6E0',
          200: '#D4D4CE',
          300: '#BEBEB7',
          400: '#A3A39C',
          500: '#6B6B65',
          600: '#5E5E59',
          700: '#3A3A37',
          800: '#262623',
          900: '#1A1A18',
          950: '#121211',
        },
        brand: {
          50: '#EDEDE8',
          100: '#E6E6E0',
          400: '#A3A39C',
          500: ink,
          600: ink,
          700: ink,
          900: ink,
        },
        // İmza vurgu: fosforlu kalem (gök mavisi). Metin olarak yalnızca koyu zeminde kullanılır.
        hl: {
          DEFAULT: '#6CC6FF',
          200: '#BFE6FF',
          300: '#97D6FF',
          500: '#6CC6FF',
          700: '#0B5E8E',
        },
        // Canlı / son dakika / uyarılar
        accent: {
          50: '#FCEDEB',
          100: '#F9D9D5',
          400: '#FF5C4D',
          500: '#D4231A',
          600: '#B81D15',
          700: '#931710',
        },
        // Düşüş (finans) — vurgu mavisiyle renk körü dostu çift
        down: {
          DEFAULT: '#FF8A7A',
          700: '#B3261E',
        },
        dark: {
          bg: ink,
          card: '#1A1A18',
          border: '#2E2E2B',
        },
      },
      boxShadow: {
        hard: `4px 4px 0 0 ${ink}`,
        'hard-paper': `4px 4px 0 0 ${paper}`,
      },
      animation: {
        'pulse-slow': 'pulse 3s cubic-bezier(0.4, 0, 0.6, 1) infinite',
        fadeIn: 'fadeIn 0.25s ease-out',
        slideUp: 'slideUp 0.22s ease-out',
        shimmer: 'shimmer 1.6s linear infinite',
      },
      keyframes: {
        fadeIn: {
          from: { opacity: '0', transform: 'translateY(4px)' },
          to: { opacity: '1', transform: 'translateY(0)' },
        },
        slideUp: {
          from: { opacity: '0', transform: 'translateY(12px) scale(0.98)' },
          to: { opacity: '1', transform: 'translateY(0) scale(1)' },
        },
        shimmer: {
          '0%': { backgroundPosition: '-400px 0' },
          '100%': { backgroundPosition: '400px 0' },
        },
      },
      typography: (theme) => ({
        DEFAULT: {
          css: {
            maxWidth: 'none',
            img: { marginLeft: 'auto', marginRight: 'auto' },
            '--tw-prose-body': '#1E1E1C',
            '--tw-prose-headings': ink,
            '--tw-prose-lead': theme('colors.gray.700'),
            '--tw-prose-links': ink,
            '--tw-prose-bold': ink,
            '--tw-prose-counters': theme('colors.gray.600'),
            '--tw-prose-bullets': theme('colors.gray.400'),
            '--tw-prose-hr': theme('colors.gray.200'),
            '--tw-prose-quotes': ink,
            '--tw-prose-quote-borders': ink,
            '--tw-prose-captions': theme('colors.gray.600'),
            '--tw-prose-code': ink,
            '--tw-prose-th-borders': theme('colors.gray.300'),
            '--tw-prose-td-borders': theme('colors.gray.200'),
            '--tw-prose-invert-body': theme('colors.gray.200'),
            '--tw-prose-invert-headings': paper,
            '--tw-prose-invert-lead': theme('colors.gray.300'),
            '--tw-prose-invert-links': paper,
            '--tw-prose-invert-bold': paper,
            '--tw-prose-invert-counters': theme('colors.gray.400'),
            '--tw-prose-invert-bullets': theme('colors.gray.600'),
            '--tw-prose-invert-hr': theme('colors.gray.700'),
            '--tw-prose-invert-quotes': theme('colors.gray.100'),
            '--tw-prose-invert-quote-borders': theme('colors.gray.300'),
            '--tw-prose-invert-captions': theme('colors.gray.400'),
            '--tw-prose-invert-code': paper,
            '--tw-prose-invert-th-borders': theme('colors.gray.600'),
            '--tw-prose-invert-td-borders': theme('colors.gray.700'),
          },
        },
      }),
    },
  },
  plugins: [typography],
};
