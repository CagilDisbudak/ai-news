export default function PageHeader({ title, subtitle, right, live }) {
  return (
    <div className="mb-8 border-b-4 border-black dark:border-white pb-4 flex flex-col md:flex-row md:justify-between md:items-end gap-4">
      <div>
        <h1 className="text-3xl md:text-5xl font-serif font-bold text-black dark:text-white uppercase tracking-tight flex items-center gap-3">
          {title}
          {live && (
            <span className="inline-flex items-center gap-1.5 text-[10px] font-sans font-bold tracking-widest bg-accent-500 text-white px-2 py-1 align-middle">
              <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" /> CANLI
            </span>
          )}
        </h1>
        {subtitle && <p className="text-gray-600 dark:text-gray-400 font-editorial italic mt-2">{subtitle}</p>}
      </div>
      {right && <div className="flex items-center gap-3 flex-wrap">{right}</div>}
    </div>
  );
}
