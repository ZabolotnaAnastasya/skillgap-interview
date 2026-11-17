import React, { useEffect, useState } from 'react';

/**
 * Багатошаровий небесний паралакс:
 * - Денне небо (light): насичене блакитне небо + білі рухомі хмари з папки sorses/
 * - Нічне небо (dark): темне нічне небо + золоті зорі з папки sorses/ (ЛИШЕ на темній темі!),
 *   поверх яких пливуть і частково перекривають їх напівпрозорі рухомі хмари.
 */
export default function CloudParallax({ theme = 'light' }) {
  const [cloudUrl, setCloudUrl] = useState(null);
  const [starsUrl, setStarsUrl] = useState(null);
  const [mouseOffset, setMouseOffset] = useState({ x: 0, y: 0 });

  // 1. Обробка текстури хмар (прибираємо шаховий фон, залишаємо об'ємні білі хмари)
  useEffect(() => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.src = '/assets/clouds-overlay.jpg';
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
          const lum = 0.299 * r + 0.587 * g + 0.114 * b;

          // Відсікаємо темну шахівницю (lum < 56) і підсилюємо щільність білих хмар
          const alpha = Math.max(0, Math.min(255, (lum - 56) * 2.05));
          data[i] = 255;
          data[i + 1] = 255;
          data[i + 2] = 255;
          data[i + 3] = alpha;
        }

        ctx.putImageData(imgData, 0, 0);
        setCloudUrl(canvas.toDataURL('image/png'));
      } catch {
        setCloudUrl(null);
      }
    };
  }, []);

  // 2. Обробка текстури золотих зірок (прибираємо шаховий фон, зберігаємо золоте сяйво)
  useEffect(() => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.src = '/assets/stars-overlay.jpg';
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
          // Золотий пил має теплі відтінки (r > b) та вищу яскравість за нейтрально-сіру шахівницю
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
      const nx = (e.clientX / window.innerWidth - 0.5) * 28;
      const ny = (e.clientY / window.innerHeight - 0.5) * 16;
      setMouseOffset({ x: nx, y: ny });
    };
    window.addEventListener('mousemove', handleMouseMove, { passive: true });
    return () => window.removeEventListener('mousemove', handleMouseMove);
  }, []);

  const isDark = theme === 'dark';

  return (
    <div className={`sky-parallax-stage ${isDark ? 'night-sky' : 'day-sky'}`} aria-hidden="true">
      {/* ШАР 1 (Позаду хмар): Зорі ЛИШЕ для темної теми! */}
      {isDark && starsUrl && (
        <div
          className="stars-layer-container"
          style={{
            transform: `translate3d(${-mouseOffset.x * 0.25}px, ${-mouseOffset.y * 0.25}px, 0)`
          }}
        >
          <img src={starsUrl} alt="" className="stars-wave-img stars-wave-top" />
          <img src={starsUrl} alt="" className="stars-wave-img stars-wave-bottom" />
        </div>
      )}

      {/* ШАР 2 (Поверх зірок): Рухомі хмари, які пливуть по небу і перекривають зорі */}
      {cloudUrl && (
        <div className="clouds-over-stars-layer">
          <div className="cloud-canvas-track cloud-layer-back">
            <img src={cloudUrl} alt="" className="cloud-strip-img" />
            <img src={cloudUrl} alt="" className="cloud-strip-img" />
          </div>

          <div className="cloud-canvas-track cloud-layer-mid">
            <img
              src={cloudUrl}
              alt=""
              className="cloud-strip-img"
              style={{ transform: 'scaleX(-1)' }}
            />
            <img
              src={cloudUrl}
              alt=""
              className="cloud-strip-img"
              style={{ transform: 'scaleX(-1)' }}
            />
          </div>

          <div className="cloud-canvas-track cloud-layer-front">
            <img src={cloudUrl} alt="" className="cloud-strip-img" />
            <img src={cloudUrl} alt="" className="cloud-strip-img" />
          </div>
        </div>
      )}
    </div>
  );
}
