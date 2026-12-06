import { Component } from 'react';
import { AlertTriangle } from 'lucide-react';

export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    console.error('Arayüz hatası:', error, info?.componentStack);
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div role="alert" className="py-20 flex flex-col items-center text-center border-2 border-black dark:border-white p-10 max-w-2xl mx-auto">
        <AlertTriangle size={36} className="mb-4 text-accent-500" />
        <h2 className="font-serif font-extrabold text-3xl tracking-[-0.02em] mb-3 text-black dark:text-white">Beklenmeyen bir hata oluştu</h2>
        <p className="text-gray-600 dark:text-gray-400 font-editorial mb-6">
          Bu sayfa görüntülenirken bir sorun çıktı. Sayfayı yenileyerek tekrar deneyebilirsiniz.
        </p>
        <button type="button" className="btn-primary" onClick={() => window.location.reload()}>
          Sayfayı Yenile
        </button>
      </div>
    );
  }
}
