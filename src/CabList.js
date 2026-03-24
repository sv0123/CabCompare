import React, { useState, useEffect, useCallback } from 'react';
import useGoogleMaps from './hooks/useGoogleMaps';
import {
  FiClock, FiDollarSign, FiAward, FiNavigation, FiSearch,
  FiMapPin, FiZap, FiMoon, FiSun, FiAlertTriangle, FiX,
  FiSmartphone, FiGlobe, FiCopy, FiCheck,
} from 'react-icons/fi';
import AutocompleteInput from './components/AutocompleteInput';

// ─────────────────────────────────────────────────────────────────
// DEEPLINK / WEB-LINK BUILDERS
// ─────────────────────────────────────────────────────────────────
function buildLinks(pickupAddr, dropAddr, pickupCoords, dropCoords) {
  const pLat = pickupCoords?.lat ?? '';
  const pLng = pickupCoords?.lng ?? '';
  const dLat = dropCoords?.lat ?? '';
  const dLng = dropCoords?.lng ?? '';
  const pAddr = encodeURIComponent(pickupAddr);
  const dAddr = encodeURIComponent(dropAddr);

  return {
    // Uber — web deeplink works on PC too (redirects to their web app with pins set)
    uber: {
      web: `https://m.uber.com/ul/?action=setPickup` +
        `&pickup[formatted_address]=${pAddr}` +
        `&pickup[latitude]=${pLat}&pickup[longitude]=${pLng}` +
        `&dropoff[formatted_address]=${dAddr}` +
        `&dropoff[latitude]=${dLat}&dropoff[longitude]=${dLng}`,
      app: `https://m.uber.com/ul/?action=setPickup` +
        `&pickup[formatted_address]=${pAddr}` +
        `&pickup[latitude]=${pLat}&pickup[longitude]=${pLng}` +
        `&dropoff[formatted_address]=${dAddr}` +
        `&dropoff[latitude]=${dLat}&dropoff[longitude]=${dLng}`,
      hasWebBooking: true,
      webLabel: 'Open Uber Website',
    },

    // Ola — book.olacabs.com is the real web booking URL, supports lat/lng params
    ola: {
      web: `https://book.olacabs.com/?` +
        `pickup_name=${pAddr}&pickup_lat=${pLat}&pickup_lng=${pLng}` +
        `&drop_name=${dAddr}&drop_lat=${dLat}&drop_lng=${dLng}&serviceType=p2p`,
      app: `https://book.olacabs.com/?` +
        `pickup_name=${pAddr}&pickup_lat=${pLat}&pickup_lng=${pLng}` +
        `&drop_name=${dAddr}&drop_lat=${dLat}&drop_lng=${dLng}&serviceType=p2p`,
      hasWebBooking: true,
      webLabel: 'Open Ola Website',
    },

    // Rapido — mobile app only, no PC web booking
    rapido: {
      app: `https://rapido.bike/booking?pickUp=${pLat},${pLng}&drop=${dLat},${dLng}&pickupAddress=${pAddr}&dropAddress=${dAddr}`,
      web: null,
      hasWebBooking: false,
      webLabel: null,
    },

    // Namma Yatri — mobile app only
    nammayatri: {
      app: `https://nammayatri.in/open?source=${pLat},${pLng}&destination=${dLat},${dLng}`,
      web: null,
      hasWebBooking: false,
      webLabel: null,
    },

    // BluSmart — mobile app only
    blusmart: {
      app: `https://ride.blusmart.com/?pickup_lat=${pLat}&pickup_lng=${pLng}&drop_lat=${dLat}&drop_lng=${dLng}&pickup=${pAddr}&drop=${dAddr}`,
      web: null,
      hasWebBooking: false,
      webLabel: null,
    },
  };
}

// ─────────────────────────────────────────────────────────────────
// RATE CARDS (Bangalore / major metros, 2024-25)
// ─────────────────────────────────────────────────────────────────
const CAB_SERVICES = [
  { name: 'Uber Go',     brand: 'Uber',        type: 'Mini (AC)',     baseFare: 55, perKm: 13, perMin: 1.5, minFare: 90,  nightMultiplier: 1.25, color: '#000000', deeplinkKey: 'uber' },
  { name: 'Ola Mini',    brand: 'Ola',         type: 'Mini (AC)',     baseFare: 60, perKm: 14, perMin: 1.5, minFare: 100, nightMultiplier: 1.20, color: '#36a936', deeplinkKey: 'ola' },
  { name: 'Rapido Auto', brand: 'Rapido',      type: 'Auto (Non-AC)', baseFare: 30, perKm: 10, perMin: 1.0, minFare: 50,  nightMultiplier: 1.15, color: '#f7a800', deeplinkKey: 'rapido' },
  { name: 'Namma Yatri', brand: 'Namma Yatri', type: 'Auto (Non-AC)', baseFare: 30, perKm: 15, perMin: 0,   minFare: 50,  nightMultiplier: 1.10, color: '#1e90ff', deeplinkKey: 'nammayatri', specialCalc: true },
  { name: 'BluSmart',    brand: 'BluSmart',    type: 'EV Cab (AC)',   baseFare: 50, perKm: 14, perMin: 1.0, minFare: 100, nightMultiplier: 1.0,  color: '#00b4d8', deeplinkKey: 'blusmart' },
];

// ─────────────────────────────────────────────────────────────────
// SURGE ENGINE
// ─────────────────────────────────────────────────────────────────
function getSurgeInfo() {
  const hour = new Date().getHours();
  const day = new Date().getDay();
  const isWeekend = day === 0 || day === 6;
  if (hour >= 23 || hour < 5)                              return { multiplier: 1.3, label: 'Late Night (1.3×)',      type: 'night',  color: '#6d28d9' };
  if (!isWeekend && hour >= 8  && hour < 10)               return { multiplier: 1.5, label: 'Morning Rush (1.5×)',    type: 'peak',   color: '#dc2626' };
  if (!isWeekend && hour >= 17 && hour < 20)               return { multiplier: 1.6, label: 'Evening Rush (1.6×)',    type: 'peak',   color: '#dc2626' };
  if ((day === 5 || day === 6) && hour >= 20 && hour < 23) return { multiplier: 1.4, label: 'Weekend Night (1.4×)',   type: 'busy',   color: '#b45309' };
  if (hour >= 5 && hour < 8)                               return { multiplier: 1.1, label: 'Early Morning (1.1×)',   type: 'low',    color: '#0284c7' };
  return                                                          { multiplier: 1.0, label: 'Normal Pricing',         type: 'normal', color: '#059669' };
}

// ─────────────────────────────────────────────────────────────────
// FARE CALCULATOR
// ─────────────────────────────────────────────────────────────────
function calculateFares(distanceValue, durationValue, origin, dest, pickupCoords, dropCoords) {
  const km = distanceValue / 1000;
  const mins = durationValue / 60;
  const surge = getSurgeInfo();
  const isNight = (() => { const h = new Date().getHours(); return h >= 23 || h < 5; })();
  const links = buildLinks(origin, dest, pickupCoords, dropCoords);

  return CAB_SERVICES.map(cab => {
    let rawFare = cab.specialCalc
      ? 30 + Math.max(0, km - 1.5) * 15  // Namma Yatri govt meter
      : cab.baseFare + cab.perKm * km + cab.perMin * mins;

    if (isNight) rawFare *= cab.nightMultiplier;

    let surgeMultiplier = 1.0;
    if (cab.brand !== 'BluSmart' && surge.type !== 'normal') {
      surgeMultiplier = surge.multiplier;
      rawFare *= surgeMultiplier;
    }

    rawFare = Math.max(rawFare, cab.minFare);
    rawFare *= 1 + (Math.random() * 0.06 - 0.03); // ±3% variance

    const cabLinks = links[cab.deeplinkKey];
    return {
      cabName: cab.name,
      brand: cab.brand,
      type: cab.type,
      fare: Math.round(rawFare),
      surgeApplied: surgeMultiplier > 1.0,
      noSurge: cab.brand === 'BluSmart',
      appLink: cabLinks.app,
      webLink: cabLinks.web,
      hasWebBooking: cabLinks.hasWebBooking,
      webLabel: cabLinks.webLabel,
      estimatedTime: `${Math.ceil(mins)} mins`,
      distance: `${km.toFixed(1)} km`,
      color: cab.color,
    };
  }).sort((a, b) => a.fare - b.fare);
}

// ─────────────────────────────────────────────────────────────────
// QR CODE MODAL — shown when user clicks Book on PC for app-only services
// ─────────────────────────────────────────────────────────────────
function BookingModal({ fare, source, destination, onClose }) {
  const [copied, setCopied] = useState('');

  const copyText = (text, label) => {
    navigator.clipboard.writeText(text).then(() => {
      setCopied(label);
      setTimeout(() => setCopied(''), 2000);
    });
  };

  // QR code encodes the app deeplink so phone opens the cab app directly
  const qrUrl = `https://api.qrserver.com/v1/create-qr-code/?size=180x180&margin=8&data=${encodeURIComponent(fare.appLink)}`;

  return (
    <div
      onClick={onClose}
      style={{
        position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.6)',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        zIndex: 1000, backdropFilter: 'blur(4px)',
      }}
    >
      <div
        onClick={e => e.stopPropagation()}
        style={{
          background: 'white', borderRadius: '16px', padding: '28px',
          maxWidth: '400px', width: '90%', boxShadow: '0 20px 60px rgba(0,0,0,0.3)',
          position: 'relative', fontFamily: "'Segoe UI', Arial, sans-serif",
        }}
      >
        {/* Close button */}
        <button onClick={onClose} style={{
          position: 'absolute', top: '14px', right: '14px',
          background: '#f3f4f6', border: 'none', borderRadius: '50%',
          width: '32px', height: '32px', cursor: 'pointer',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          color: '#374151',
        }}>
          <FiX size={16} />
        </button>

        {/* Header */}
        <div style={{ textAlign: 'center', marginBottom: '20px' }}>
          <div style={{
            width: '48px', height: '48px', borderRadius: '50%',
            backgroundColor: fare.color + '20', border: `2px solid ${fare.color}`,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            margin: '0 auto 10px',
          }}>
            <FiNavigation size={20} color={fare.color} />
          </div>
          <h2 style={{ margin: 0, fontSize: '18px', color: '#111827' }}>
            Book {fare.cabName}
          </h2>
          <p style={{ margin: '4px 0 0', color: '#6b7280', fontSize: '13px' }}>
            ₹{fare.fare} · {fare.type} · {fare.estimatedTime}
          </p>
        </div>

        {/* Route details */}
        <div style={{
          background: '#f9fafb', borderRadius: '10px', padding: '14px',
          marginBottom: '20px', fontSize: '13px',
        }}>
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: '8px', marginBottom: '10px' }}>
            <span style={{ color: '#10b981', fontSize: '16px', lineHeight: 1.4 }}>📍</span>
            <div style={{ flex: 1 }}>
              <div style={{ color: '#6b7280', fontSize: '11px', fontWeight: '600', textTransform: 'uppercase', marginBottom: '2px' }}>Pickup</div>
              <div style={{ color: '#111827', fontWeight: '500' }}>{source}</div>
            </div>
            <button onClick={() => copyText(source, 'pickup')} title="Copy pickup address" style={{
              background: 'none', border: 'none', cursor: 'pointer', color: copied === 'pickup' ? '#10b981' : '#9ca3af',
              padding: '2px', display: 'flex', alignItems: 'center',
            }}>
              {copied === 'pickup' ? <FiCheck size={14} /> : <FiCopy size={14} />}
            </button>
          </div>
          <div style={{ borderLeft: '2px dashed #d1d5db', marginLeft: '8px', height: '12px', marginBottom: '10px' }} />
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: '8px' }}>
            <span style={{ color: '#ef4444', fontSize: '16px', lineHeight: 1.4 }}>🏁</span>
            <div style={{ flex: 1 }}>
              <div style={{ color: '#6b7280', fontSize: '11px', fontWeight: '600', textTransform: 'uppercase', marginBottom: '2px' }}>Drop</div>
              <div style={{ color: '#111827', fontWeight: '500' }}>{destination}</div>
            </div>
            <button onClick={() => copyText(destination, 'drop')} title="Copy drop address" style={{
              background: 'none', border: 'none', cursor: 'pointer', color: copied === 'drop' ? '#10b981' : '#9ca3af',
              padding: '2px', display: 'flex', alignItems: 'center',
            }}>
              {copied === 'drop' ? <FiCheck size={14} /> : <FiCopy size={14} />}
            </button>
          </div>
        </div>

        {/* If has web booking — open directly */}
        {fare.hasWebBooking && (
          <a
            href={fare.webLink}
            target="_blank"
            rel="noreferrer"
            style={{
              display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px',
              width: '100%', padding: '12px', boxSizing: 'border-box',
              backgroundColor: fare.color, color: 'white',
              border: 'none', borderRadius: '10px', fontWeight: '700',
              fontSize: '14px', cursor: 'pointer', textDecoration: 'none',
              marginBottom: '14px',
            }}
          >
            <FiGlobe size={16} /> {fare.webLabel} — Pickup &amp; Drop Pre-filled ✅
          </a>
        )}

        {/* QR Code section — always shown */}
        <div style={{
          border: '1px solid #e5e7eb', borderRadius: '10px', padding: '16px',
          textAlign: 'center',
        }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px', marginBottom: '12px', color: '#374151', fontSize: '13px', fontWeight: '600' }}>
            <FiSmartphone size={15} />
            {fare.hasWebBooking ? 'Or scan to open in the app on your phone' : 'Scan with your phone to open the app'}
          </div>
          <img
            src={qrUrl}
            alt={`QR code to book ${fare.cabName}`}
            width={180}
            height={180}
            style={{ borderRadius: '8px', border: '1px solid #f3f4f6' }}
          />
          <p style={{ margin: '10px 0 0', color: '#9ca3af', fontSize: '11px' }}>
            Opens {fare.cabName} app with pickup &amp; drop pre-loaded
          </p>
        </div>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────
// MAIN COMPONENT
// ─────────────────────────────────────────────────────────────────
const CabList = () => {
  const [fares, setFares] = useState([]);
  const [source, setSource] = useState('');
  const [destination, setDestination] = useState('');
  const [sourceCoords, setSourceCoords] = useState(null);
  const [destCoords, setDestCoords] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [distance, setDistance] = useState(null);
  const [duration, setDuration] = useState(null);
  const [surgeInfo, setSurgeInfo] = useState(null);
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [bookingFare, setBookingFare] = useState(null); // modal state

  const { loaded: mapsLoaded, error: mapsError } = useGoogleMaps();

  useEffect(() => { if (mapsError) setError(mapsError); }, [mapsError]);

  // Auto-refresh fares every 60s
  useEffect(() => {
    if (!autoRefresh || fares.length === 0) return;
    const interval = setInterval(() => {
      if (distance && duration && source && destination) {
        setFares(calculateFares(distance, duration, source, destination, sourceCoords, destCoords));
        setSurgeInfo(getSurgeInfo());
      }
    }, 60000);
    return () => clearInterval(interval);
  }, [autoRefresh, fares.length, distance, duration, source, destination, sourceCoords, destCoords]);

  const getDistanceMatrix = useCallback(() => {
    if (!source || !destination) { setError('Please enter both locations'); return; }
    setLoading(true);
    setError(null);
    setFares([]);
    if (!mapsLoaded || !window.google?.maps) {
      setError('Google Maps is still loading. Please try again.');
      setLoading(false);
      return;
    }
    const service = new window.google.maps.DistanceMatrixService();
    service.getDistanceMatrix(
      { origins: [source], destinations: [destination], travelMode: window.google.maps.TravelMode.DRIVING, unitSystem: window.google.maps.UnitSystem.METRIC },
      (response, status) => {
        setLoading(false);
        if (status === 'OK') {
          const el = response.rows[0].elements[0];
          if (el.status === 'OK') {
            setDistance(el.distance.value);
            setDuration(el.duration.value);
            setSurgeInfo(getSurgeInfo());
            setFares(calculateFares(el.distance.value, el.duration.value, source, destination, sourceCoords, destCoords));
          } else { setError('Could not calculate route between these locations.'); }
        } else { setError('Error fetching distance: ' + status); }
      }
    );
  }, [source, destination, mapsLoaded, sourceCoords, destCoords]);

  const lowestFare = fares.length > 0 ? Math.min(...fares.map(f => f.fare)) : null;
  const isNight = (() => { const h = new Date().getHours(); return h >= 23 || h < 5; })();

  // ── RENDER ──
  return (
    <>
      {/* Booking Modal */}
      {bookingFare && (
        <BookingModal
          fare={bookingFare}
          source={source}
          destination={destination}
          onClose={() => setBookingFare(null)}
        />
      )}

      <div style={{
        maxWidth: '640px', margin: '20px auto', padding: '24px',
        fontFamily: "'Segoe UI', Arial, sans-serif",
        backgroundColor: '#f8f9fa', borderRadius: '14px',
        boxShadow: '0 4px 20px rgba(0,0,0,0.12)',
      }}>

        {/* Header */}
        <h1 style={{ textAlign: 'center', color: '#1e40af', marginBottom: '4px', fontSize: '24px' }}>
          <FiMapPin style={{ marginRight: '8px', verticalAlign: 'middle' }} />
          Cab Fare Comparison
        </h1>
        <p style={{ textAlign: 'center', color: '#6b7280', fontSize: '13px', marginBottom: '18px' }}>
          Real-time estimates with surge &amp; night pricing · Bangalore / Major Metro Rates
        </p>

        {/* Surge Banner */}
        {surgeInfo && (
          <div style={{
            backgroundColor: surgeInfo.color + '15', border: `1px solid ${surgeInfo.color}50`,
            borderRadius: '8px', padding: '10px 14px', marginBottom: '14px',
            display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13px',
            color: surgeInfo.color, fontWeight: '600',
          }}>
            {surgeInfo.type === 'peak' ? <FiZap /> : surgeInfo.type === 'night' ? <FiMoon /> : <FiSun />}
            Current Pricing: {surgeInfo.label}
            {surgeInfo.multiplier > 1.0 && (
              <span style={{ marginLeft: 'auto', fontSize: '12px', fontWeight: '400', color: '#374151' }}>
                BluSmart is surge-free ✅
              </span>
            )}
          </div>
        )}

        {/* Auto Refresh Toggle */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: '14px', gap: '8px' }}>
          <input type="checkbox" id="refreshToggle" checked={autoRefresh} onChange={() => setAutoRefresh(v => !v)} />
          <label htmlFor="refreshToggle" style={{ cursor: 'pointer', fontSize: '13px', color: '#374151' }}>
            Auto-refresh fares every 60s
          </label>
        </div>

        {/* Inputs */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px', marginBottom: '16px' }}>
          <div>
            <label style={{ display: 'block', marginBottom: '5px', fontWeight: '600', fontSize: '13px' }}>📍 Pickup Location</label>
            <AutocompleteInput
              placeholder="Enter pickup location"
              onSelect={(addr, coords) => { setSource(addr); setSourceCoords(coords); }}
              loaded={mapsLoaded}
            />
          </div>
          <div>
            <label style={{ display: 'block', marginBottom: '5px', fontWeight: '600', fontSize: '13px' }}>🏁 Drop Location</label>
            <AutocompleteInput
              placeholder="Enter drop location"
              onSelect={(addr, coords) => { setDestination(addr); setDestCoords(coords); }}
              loaded={mapsLoaded}
            />
          </div>
        </div>

        {/* Compare Button */}
        <button
          onClick={getDistanceMatrix}
          disabled={loading || !source || !destination || !mapsLoaded}
          style={{
            width: '100%', padding: '13px',
            backgroundColor: loading ? '#9ca3af' : '#3b82f6',
            color: 'white', border: 'none', borderRadius: '8px',
            fontWeight: '700', fontSize: '15px', marginBottom: '18px',
            display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px',
            cursor: loading ? 'not-allowed' : 'pointer', opacity: loading ? 0.7 : 1,
          }}
        >
          <FiSearch /> {loading ? 'Calculating...' : 'Compare Fares'}
        </button>

        {/* Error */}
        {error && (
          <div style={{
            padding: '10px 14px', backgroundColor: '#fee2e2', color: '#b91c1c',
            borderRadius: '8px', marginBottom: '16px', border: '1px solid #fca5a5',
            display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13px',
          }}>
            <FiAlertTriangle /> {error}
          </div>
        )}

        {/* Route Info */}
        {distance && duration && (
          <div style={{
            backgroundColor: '#e0f2fe', padding: '10px 14px', borderRadius: '8px',
            marginBottom: '18px', display: 'flex', justifyContent: 'space-between', fontSize: '14px',
          }}>
            <div><strong>📏 Distance:</strong> {(distance / 1000).toFixed(1)} km</div>
            <div><strong>⏱ Drive Time:</strong> {Math.ceil(duration / 60)} mins</div>
            {isNight && <div style={{ color: '#6d28d9', fontWeight: '600' }}>🌙 Night charges active</div>}
          </div>
        )}

        {/* Results Header */}
        <h2 style={{ marginBottom: '12px', color: '#374151', fontSize: '16px', display: 'flex', alignItems: 'center', gap: '6px' }}>
          <FiDollarSign /> Fare Results
          {fares.length > 0 && (
            <span style={{ fontSize: '12px', fontWeight: '400', color: '#9ca3af', marginLeft: '4px' }}>
              · Click <strong>Book</strong> — no re-typing needed ✅
            </span>
          )}
        </h2>

        {/* Fare Cards */}
        {loading && fares.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '24px', color: '#6b7280' }}>⏳ Calculating fares...</div>
        ) : fares.length > 0 ? (
          fares.map(fare => {
            const isBest = fare.fare === lowestFare;
            return (
              <div key={fare.cabName} style={{
                backgroundColor: isBest ? '#ecfdf5' : 'white',
                borderLeft: `5px solid ${isBest ? '#10b981' : fare.color}`,
                padding: '14px 16px', marginBottom: '10px', borderRadius: '10px',
                display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                boxShadow: isBest ? '0 2px 12px rgba(16,185,129,0.15)' : '0 1px 4px rgba(0,0,0,0.06)',
              }}>
                <div style={{ flex: 1 }}>
                  {/* Name + badges */}
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '6px', flexWrap: 'wrap' }}>
                    <h3 style={{ margin: 0, fontWeight: '700', fontSize: '15px' }}>{fare.cabName}</h3>
                    <span style={{ fontSize: '11px', color: '#6b7280', backgroundColor: '#f3f4f6', padding: '2px 7px', borderRadius: '20px' }}>
                      {fare.type}
                    </span>
                    {isBest && (
                      <span style={{ backgroundColor: '#10b981', color: 'white', padding: '2px 8px', borderRadius: '20px', fontSize: '11px', display: 'flex', alignItems: 'center', gap: '4px' }}>
                        <FiAward size={11} /> Best Deal
                      </span>
                    )}
                    {fare.surgeApplied && (
                      <span style={{ backgroundColor: '#fef3c7', color: '#b45309', padding: '2px 8px', borderRadius: '20px', fontSize: '11px', display: 'flex', alignItems: 'center', gap: '4px' }}>
                        <FiZap size={11} /> Surge
                      </span>
                    )}
                    {fare.noSurge && (
                      <span style={{ backgroundColor: '#e0f2fe', color: '#0284c7', padding: '2px 8px', borderRadius: '20px', fontSize: '11px' }}>
                        ⚡ No Surge
                      </span>
                    )}
                  </div>

                  {/* Stats */}
                  <div style={{ display: 'flex', gap: '16px', fontSize: '13px', color: '#4b5563' }}>
                    <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                      <FiDollarSign size={13} />
                      <strong style={{ color: isBest ? '#059669' : '#111827', fontSize: '17px' }}>₹{fare.fare}</strong>
                    </span>
                    <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}><FiClock size={13} /> {fare.estimatedTime}</span>
                    <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}><FiMapPin size={13} /> {fare.distance}</span>
                  </div>
                </div>

                {/* Book Button → opens modal */}
                <button
                  onClick={() => setBookingFare(fare)}
                  style={{
                    backgroundColor: fare.color, color: 'white',
                    border: 'none', borderRadius: '8px', padding: '9px 15px',
                    fontSize: '13px', fontWeight: '700', cursor: 'pointer',
                    display: 'flex', alignItems: 'center', gap: '5px',
                    marginLeft: '12px', whiteSpace: 'nowrap',
                  }}
                >
                  <FiNavigation size={13} /> Book
                </button>
              </div>
            );
          })
        ) : (
          <div style={{
            textAlign: 'center', padding: '28px', backgroundColor: '#f3f4f6',
            borderRadius: '10px', color: '#6b7280', fontSize: '14px',
          }}>
            Enter pickup &amp; drop locations to see results
          </div>
        )}

        {fares.length > 0 && (
          <p style={{ fontSize: '11px', color: '#9ca3af', textAlign: 'center', marginTop: '14px' }}>
            ⚠️ Fares are estimates based on published rates + surge model. Actual fares may vary.
          </p>
        )}
      </div>
    </>
  );
};

export default CabList;
