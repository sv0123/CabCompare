import React, { useEffect, useRef, useState } from 'react';

/**
 * Google Places Autocomplete input.
 * Props:
 *  - placeholder : string
 *  - onSelect(address, { lat, lng })  ← now returns coordinates too
 *  - loaded      : bool (Google SDK ready?)
 *  - disabled    : bool
 */
export default function AutocompleteInput({ placeholder, onSelect, disabled = false, loaded = true }) {
  const inputRef = useRef(null);
  const [value, setValue] = useState('');

  useEffect(() => {
    if (!loaded || !window.google?.maps?.places) return;

    const autocomplete = new window.google.maps.places.Autocomplete(inputRef.current, {
      types: ['geocode'],
      // Request geometry field so we get lat/lng
      fields: ['formatted_address', 'name', 'geometry'],
    });

    autocomplete.addListener('place_changed', () => {
      const place = autocomplete.getPlace();
      const address = place.formatted_address || place.name || '';

      // Extract lat/lng from the geometry
      const lat = place.geometry?.location?.lat() ?? null;
      const lng = place.geometry?.location?.lng() ?? null;

      setValue(address);
      if (onSelect) onSelect(address, { lat, lng });
    });
  }, [loaded]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <input
      ref={inputRef}
      type="text"
      value={value}
      onChange={(e) => setValue(e.target.value)}
      placeholder={placeholder}
      disabled={disabled}
      style={{
        width: '100%', padding: '10px',
        border: '1px solid #d1d5db', borderRadius: '6px',
        fontSize: '14px', boxSizing: 'border-box',
      }}
    />
  );
}
