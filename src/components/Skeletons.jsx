export function PageSpinner({ label = 'Yükleniyor...' }) {
  return (
    <div className="py-32 flex flex-col items-center justify-center" role="status">
      <div className="w-10 h-10 border-4 border-gray-200 border-t-black dark:border-gray-800 dark:border-t-hl rounded-full animate-spin" />
      <p className="mt-5 text-black dark:text-white font-serif italic">{label}</p>
    </div>
  );
}

export function CardSkeleton() {
  return (
    <div className="flex flex-col gap-3" aria-hidden="true">
      <div className="skeleton aspect-[4/3] w-full" />
      <div className="skeleton h-3 w-1/3" />
      <div className="skeleton h-6 w-11/12" />
      <div className="skeleton h-6 w-3/4" />
      <div className="skeleton h-3 w-full" />
    </div>
  );
}

export function HomeSkeleton() {
  return (
    <div role="status" aria-label="Haberler yükleniyor" className="wrap pt-10 pb-16">
      <div className="grid lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] gap-10 mb-14">
        <div className="flex flex-col gap-5">
          <div className="skeleton h-3 w-1/3" />
          <div className="skeleton h-14 w-full" />
          <div className="skeleton h-14 w-4/5" />
          <div className="skeleton h-4 w-full mt-2" />
          <div className="skeleton h-4 w-2/3" />
          <div className="skeleton h-40 w-full mt-4" />
        </div>
        <div className="skeleton min-h-[420px]" />
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-8">
        {Array.from({ length: 6 }, (_, i) => (
          <CardSkeleton key={i} />
        ))}
      </div>
      <p className="sr-only">Baskı hazırlanıyor...</p>
    </div>
  );
}
