import { Link } from 'react-router-dom';
import useDocumentTitle from '../hooks/useDocumentTitle';

export default function NotFound() {
  useDocumentTitle('Sayfa bulunamadı');
  return (
    <div className="py-24 text-center max-w-xl mx-auto">
      <p className="font-serif font-black text-8xl text-black dark:text-white">404</p>
      <h1 className="mt-4 text-2xl font-serif font-bold uppercase text-black dark:text-white">Bu sayfa baskıya girmedi</h1>
      <p className="mt-3 font-editorial text-gray-600 dark:text-gray-400">Aradığınız sayfa taşınmış ya da hiç var olmamış olabilir.</p>
      <div className="mt-8 flex justify-center gap-3 flex-wrap">
        <Link to="/" className="btn-primary">Ana Sayfa</Link>
        <Link to="/finans" className="btn-outline">Finans</Link>
        <Link to="/spor" className="btn-outline">Spor</Link>
      </div>
    </div>
  );
}
