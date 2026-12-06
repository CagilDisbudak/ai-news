import { Link } from 'react-router-dom';
import useDocumentTitle from '../hooks/useDocumentTitle';

export default function NotFound() {
  useDocumentTitle('Sayfa bulunamadı');
  return (
    <div className="py-24 text-center max-w-xl mx-auto">
      <p className="cond font-extrabold text-[120px] leading-none text-ink"><span className="bg-hl px-3">404</span></p>
      <h1 className="mt-4 font-serif font-extrabold text-3xl md:text-4xl tracking-[-0.02em] text-black dark:text-white">Bu sayfa baskıya girmedi</h1>
      <p className="mt-3 font-editorial text-gray-600 dark:text-gray-400">Aradığınız sayfa taşınmış ya da hiç var olmamış olabilir.</p>
      <div className="mt-8 flex justify-center gap-3 flex-wrap">
        <Link to="/" className="btn-primary">Ana Sayfa</Link>
        <Link to="/finans" className="btn-outline">Finans</Link>
        <Link to="/spor" className="btn-outline">Spor</Link>
      </div>
    </div>
  );
}
