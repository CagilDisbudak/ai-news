import { useEffect } from 'react';

const BASE = 'The AI News';

export default function useDocumentTitle(title) {
  useEffect(() => {
    const previous = document.title;
    document.title = title ? `${title} | ${BASE}` : `${BASE} | Yapay Zeka Destekli Haber Portalı`;
    return () => {
      document.title = previous;
    };
  }, [title]);
}
