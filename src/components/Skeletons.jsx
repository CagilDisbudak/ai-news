export function PageSpinner({ label = 'Yükleniyor...' }) {
  return (
    <div className="py-32 flex flex-col items-center justify-center" role="status">
      <div className="w-10 h-10 border-4 border-gray-200 border-t-black dark:border-gray-800 dark:border-t-white rounded-full animate-spin" />
      <p className="mt-5 text-black dark:text-white font-serif italic">{label}</p>
    </div>
  );
}

export function CardSkeleton() {
  return (
    <div className="flex flex-col gap-3" aria-hidden="true">
      <div className="skeleton aspect-[16/10] w-full" />
      <div className="skeleton h-3 w-1/3" />
      <div className="skeleton h-6 w-11/12" />
      <div className="skeleton h-6 w-3/4" />
      <div className="skeleton h-3 w-full" />
      <div className="skeleton h-3 w-5/6" />
    </div>
  );
}

export function HomeSkeleton() {
  return (
    <div role="status" aria-label="Haberler yükleniyor">
      <div className="grid md:grid-cols-5 gap-8 mb-12 pb-10 border-b-4 border-black dark:border-white">
        <div className="md:col-span-3 skeleton aspect-[16/10]" />
        <div className="md:col-span-2 flex flex-col gap-4 justify-center">
          <div className="skeleton h-3 w-1/3" />
          <div className="skeleton h-10 w-full" />
          <div className="skeleton h-10 w-4/5" />
          <div className="skeleton h-3 w-full" />
          <div className="skeleton h-3 w-11/12" />
          <div className="skeleton h-3 w-2/3" />
        </div>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-12">
        {Array.from({ length: 6 }, (_, i) => (
          <CardSkeleton key={i} />
        ))}
      </div>
      <p className="sr-only">Baskı hazırlanıyor...</p>
    </div>
  );
}
