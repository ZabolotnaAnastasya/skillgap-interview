import React, { useEffect, useState } from 'react';

const CLOUD_ITEMS = [
  'cloud-item-1',
  'cloud-item-2',
  'cloud-item-3',
  'cloud-item-4',
  'cloud-item-5',
  'cloud-item-6',
  'cloud-item-7',
  'cloud-item-8',
  'cloud-item-9',
  'cloud-item-10',
  'cloud-item-11',
  'cloud-item-12'
];

/**
 * Багатошаровий небесний паралакс:
 * - Зорі знаходяться на найглибшому шарі неба (z-index: 1, лише у темній темі)
 * - 12 об'ємних PNG-хмар рухаються на передньому плані неба (z-index: 10) і перекривають зорі позаду себе.
 */
export default function CloudParallax({ theme = 'light' }) {
  const [starsUrl, setStarsUrl] = useState(null);
  const [mouseOffset, setMouseOffset] = useState({ x: 0, y: 0 });

  const baseUrl = import.meta.env.BASE_URL || '/';
  const cloudSrc = `${baseUrl}assets/cloud.png`;
  const starsSrc = `${baseUrl}assets/stars-overlay.jpg`;

  useEffect(() => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.src = starsSrc;
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        const targetW = 1280;
        const targetH = Math.round((img.height / img.width) * targetW);
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, targetW, targetH);

        const imgData = ctx.getImageData(0, 0, targetW, targetH);
        const data = imgData.data;

        for (let i = 0; i < data.length; i += 4) {
          const r = data[i];
          const g = data[i + 1];
          const b = data[i + 2];
          const warmth = Math.max(0, r - b);
          const lum = 0.299 * r + 0.587 * g + 0.114 * b;

          let alpha = 0;
          if (warmth > 12 || lum > 58) {
            alpha = Math.min(255, Math.max((lum - 42) * 2.1, warmth * 2.8));
          }

          data[i] = Math.min(255, r + 25);
          data[i + 1] = Math.min(255, g + 20);
          data[i + 2] = Math.min(255, b + 5);
          data[i + 3] = alpha;
        }

        ctx.putImageData(imgData, 0, 0);
        setStarsUrl(canvas.toDataURL('image/png'));
      } catch {
        setStarsUrl(null);
      }
    };
  }, []);

  useEffect(() => {
    const handleMouseMove = (e) => {
      // Відсоткові зміщення паралаксу для масштабування під будь-який екран
      const nx = (e.clientX / window.innerWidth - 0.5) * 4;
      const ny = (e.clientY / window.innerHeight - 0.5) * 2.5;
      setMouseOffset({ x: nx, y: ny });
    };
    window.addEventListener('mousemove', handleMouseMove, { passive: true });
    return () => window.removeEventListener('mousemove', handleMouseMove);
  }, []);

  const isDark = theme === 'dark';

  return (
    <div className={`sky-parallax-stage ${isDark ? 'night-sky' : 'day-sky'}`} aria-hidden="true">
      {/* ШАР 1 (Задній план, z-index: 1): 2 сузір'я золотих зірок позаду хмар (тільки на темній темі) */}
      {isDark && starsUrl && (
        <div
          className="stars-layer-container"
          style={{
            transform: `translate3d(${-mouseOffset.x * 0.4}%, ${-mouseOffset.y * 0.4}%, 0)`
          }}
        >
          <img src={starsUrl} alt="" className="stars-wave-img stars-wave-top" />
          <img src={starsUrl} alt="" className="stars-wave-img stars-wave-bottom" />
        </div>
      )}

      {/* ШАР 2 (Передній план неба, z-index: 10): 12 хмар, які пливуть поверх зірок і перекривають їх */}
      <div
        className="clouds-over-stars-layer"
        style={{
          transform: `translate3d(${mouseOffset.x * 0.8}%, ${mouseOffset.y * 0.6}%, 0)`
        }}
      >
        {CLOUD_ITEMS.map((cls) => (
          <img key={cls} src={cloudSrc} alt="" className={`floating-cloud ${cls}`} />
        ))}
      </div>
    </div>
  );
}
