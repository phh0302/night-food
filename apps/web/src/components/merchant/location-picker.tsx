'use client';

import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { useEffect } from 'react';
import { MapContainer, Marker, TileLayer, useMap, useMapEvents } from 'react-leaflet';

export interface LatLng {
  lat: number;
  lng: number;
}

/** Ghim dạng emoji, tránh lỗi mất ảnh icon mặc định của Leaflet khi build bằng Next */
const pin = L.divIcon({
  className: '',
  html: '<div style="font-size:32px;line-height:32px;transform:translate(-50%,-100%)">📍</div>',
  iconSize: [0, 0],
});

function ClickToSet({ onChange }: { onChange: (p: LatLng) => void }) {
  useMapEvents({ click: (e) => onChange({ lat: e.latlng.lat, lng: e.latlng.lng }) });
  return null;
}

function FlyTo({ value }: { value: LatLng | null }) {
  const map = useMap();
  useEffect(() => {
    if (value) map.setView([value.lat, value.lng], Math.max(map.getZoom(), 16));
  }, [value, map]);
  return null;
}

export default function LocationPicker({
  value,
  onChange,
}: {
  value: LatLng | null;
  onChange: (p: LatLng) => void;
}) {
  const center: [number, number] = value ? [value.lat, value.lng] : [10.7769, 106.7009]; // TP.HCM
  return (
    <MapContainer
      center={center}
      zoom={value ? 16 : 13}
      scrollWheelZoom={false}
      // z-0 tạo lớp xếp chồng riêng, để các lớp bên trong Leaflet (z-index 400–1000) không đè lên header
      className="relative z-0 h-64 w-full rounded-xl"
    >
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      <ClickToSet onChange={onChange} />
      <FlyTo value={value} />
      {value && (
        <Marker
          position={[value.lat, value.lng]}
          icon={pin}
          draggable
          eventHandlers={{
            dragend: (e) => {
              const p = (e.target as L.Marker).getLatLng();
              onChange({ lat: p.lat, lng: p.lng });
            },
          }}
        />
      )}
    </MapContainer>
  );
}
