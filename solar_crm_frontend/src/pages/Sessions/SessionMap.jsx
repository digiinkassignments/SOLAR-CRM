import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
export default function SessionMap({ location }) {
  const container = useRef(null);
  const [tileError, setTileError] = useState(false);
  useEffect(() => {
    const { latitude, longitude, accuracy } = location;
    if (typeof latitude !== 'number' || typeof longitude !== 'number') return;
    const map = L.map(container.current, {
      scrollWheelZoom: false,
      zoomAnimation: false,
      fadeAnimation: false,
      markerZoomAnimation: false,
    }).setView([latitude, longitude], 15);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    })
      .on('tileerror', () => setTileError(true))
      .addTo(map);
    const pin = L.divIcon({
      className: 'session-location-pin',
      html: '<span style="display:block;width:20px;height:20px;background:#C2410C;border:3px solid white;border-radius:50%;box-shadow:0 1px 7px #334155"></span>',
      iconSize: [20, 20],
      iconAnchor: [10, 10],
    });
    L.marker([latitude, longitude], { icon: pin }).addTo(map).bindPopup('Saved sign-in location');
    if (Number.isFinite(accuracy)) {
      const circle = L.circle([latitude, longitude], {
        radius: accuracy,
        color: '#2563EB',
        weight: 1,
        fillOpacity: 0.12,
      }).addTo(map);
      if (accuracy > 0) map.fitBounds(circle.getBounds(), { padding: [30, 30], maxZoom: 16 });
    }
    const observer = new ResizeObserver(() => map.invalidateSize());
    observer.observe(container.current);
    return () => {
      observer.disconnect();
      map.stop();
      map.remove();
    };
  }, [location]);
  return (
    <div>
      {tileError && (
        <p role="status" style={{ fontSize: 12, color: '#64748B' }}>
          Map background is unavailable. The saved coordinate pin and accuracy circle remain
          available.
        </p>
      )}
      <div
        ref={container}
        aria-label="Saved sign-in location map"
        style={{ height: 320, width: '100%', borderRadius: 12, overflow: 'hidden' }}
      />
    </div>
  );
}
