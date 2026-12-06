export default function PageHeader({ title, subtitle, right, live, kicker }) {
  return (
    <div className="mb-8 pb-5 border-b-2 border-black dark:border-gray-200 flex flex-col md:flex-row md:justify-between md:items-end gap-5">
      <div className="min-w-0">
        {(live || kicker) && (
          <div className="flex items-center gap-2.5 mb-3">
            {live && <span className="w-2.5 h-2.5 rounded-full bg-accent-500 dark:bg-accent-400 animate-pulse" aria-hidden="true" />}
            <span className={`kicker ${live ? 'text-accent-500 dark:text-accent-400' : 'text-gray-600 dark:text-gray-400'}`}>
              {live ? 'Canlı' : null}
              {live && kicker ? ' · ' : null}
              {kicker}
            </span>
          </div>
        )}
        <h1 className="font-serif font-extrabold text-[40px] md:text-[60px] leading-[0.98] tracking-[-0.028em] text-black dark:text-white text-balance">{title}</h1>
        {subtitle && <p className="mt-3 font-serif italic text-lg md:text-xl text-gray-700 dark:text-gray-400 text-pretty">{subtitle}</p>}
      </div>
      {right && <div className="flex items-center gap-3 flex-wrap shrink-0">{right}</div>}
    </div>
  );
}
