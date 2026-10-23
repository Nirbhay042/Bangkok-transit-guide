import { createRoot } from 'react-dom/client';
import { MapContainer } from 'react-leaflet';
import MapboxBasemapLayer from './components/MapboxBasemapLayer';
import 'leaflet/dist/leaflet.css';

function Diagnostic() {
  const status = document.getElementById('status');
  return <MapContainer
    id="map"
    center={[13.7563, 100.5018]}
    zoom={11}
    zoomControl
    style={{ width: '100%', height: '100%' }}
  >
    <MapboxBasemapLayer
      locale="en-GB"
      mapView="street"
      onStatusChange={(nextStatus) => {
        if (status) status.textContent = `Mapbox status: ${nextStatus}`;
      }}
    />
  </MapContainer>;
}

createRoot(document.getElementById('root')!).render(<Diagnostic />);
