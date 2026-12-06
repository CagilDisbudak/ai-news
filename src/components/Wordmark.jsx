const SIZES = {
  sm: { text: 'text-[22px]', ai: 'text-[20px] px-[5px]' },
  md: { text: 'text-[24px] lg:text-[28px]', ai: 'text-[22px] lg:text-[25px] px-[5px] lg:px-1.5' },
  xl: { text: 'text-[52px] sm:text-[72px]', ai: 'text-[46px] sm:text-[64px] px-2 sm:px-2.5' },
};

/** "The [AI] News" — AI kelimesi fosforlu kalemle işaretli. Koyu zemin için tasarlandı. */
export default function Wordmark({ size = 'md', className = '' }) {
  const s = SIZES[size] || SIZES.md;
  return (
    <span className={`inline-flex items-baseline gap-[0.18em] font-serif font-extrabold tracking-[-0.02em] leading-none ${s.text} ${className}`}>
      The
      <span className={`cond font-sans font-black tracking-normal bg-hl text-ink pt-[0.06em] leading-[1.05] ${s.ai}`}>AI</span>
      News
    </span>
  );
}
