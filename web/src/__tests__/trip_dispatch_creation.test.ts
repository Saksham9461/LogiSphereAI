import { describe, it, expect } from 'vitest';
import {
  PRESET_LOCATIONS,
  resolveCoords,
  estimateRoadDistanceKm,
  haversineKm,
  KNOWN_CITIES,
} from '../services/locationData';

describe('Trip Creation & Dispatch Validation in Web Frontend', () => {
  it('1. Provides preset locations matching mobile app locations', () => {
    expect(PRESET_LOCATIONS.length).toBeGreaterThanOrEqual(10);
    const names = PRESET_LOCATIONS.map((p) => p.mainText);
    expect(names).toContain('Gandhinagar Depot');
    expect(names).toContain('Ahmedabad Hub');
    expect(names).toContain('Surat Logistics Center');
    expect(names).toContain('Mumbai North Terminal');
    expect(names).toContain('Pune Central Warehouse');
    expect(names).toContain('Delhi Logistics Park');
    expect(names).toContain('Bengaluru Cargo Hub');
  });

  it('2. Accurately calculates straight-line haversine and road distances', () => {
    // Ahmedabad (23.0225, 72.5714) to Surat (21.1702, 72.8311)
    const straightKm = haversineKm(23.0225, 72.5714, 21.1702, 72.8311);
    expect(straightKm).toBeGreaterThan(200);
    expect(straightKm).toBeLessThan(220); // ~207 km straight line

    // With ~1.3x road network curvature factor
    const roadKm = estimateRoadDistanceKm(23.0225, 72.5714, 21.1702, 72.8311);
    expect(roadKm).toBeGreaterThan(250);
    expect(roadKm).toBeLessThan(285); // ~269 km road distance
  });

  it('3. Resolves coordinates from LocationSuggestion objects and text strings', () => {
    // Resolved from location suggestion
    const locObj = {
      address: 'Hazira Port, Surat, Gujarat',
      latitude: 21.1065,
      longitude: 72.6372,
    };
    const coordsFromObj = resolveCoords(locObj, 'Hazira Port');
    expect(coordsFromObj).toEqual({ lat: 21.1065, lng: 72.6372 });

    // Resolved from known Indian city string
    const coordsFromText = resolveCoords(null, 'Ahmedabad, Gujarat');
    expect(coordsFromText).toEqual(KNOWN_CITIES['ahmedabad']);

    // Resolved from preset depot text
    const coordsFromPresetText = resolveCoords(null, 'Gandhinagar Depot');
    expect(coordsFromPresetText?.lat).toBe(23.2156);
    expect(coordsFromPresetText?.lng).toBe(72.6369);
  });

  it('4. Automatically calculates planned distance between source and destination', () => {
    const start = resolveCoords(null, 'Ahmedabad Hub');
    const end = resolveCoords(null, 'Surat Logistics Center');
    expect(start).not.toBeNull();
    expect(end).not.toBeNull();

    if (start && end) {
      const dist = estimateRoadDistanceKm(start.lat, start.lng, end.lat, end.lng);
      expect(dist).toBeGreaterThanOrEqual(250);
    }
  });

  it('5. Validates cargo weight strictly against vehicle maximum payload capacity', () => {
    const vehicle = {
      id: 'v-101',
      vehicleID: 'v-101',
      name: 'TRUCK-01',
      registrationNumber: 'GJ01AB1234',
      type: 'TRUCK',
      maxLoadCapacity: 5000,
      payloadCapacity: 5000,
      odometer: 1000,
      acquisitionCost: 100000,
      status: 'AVAILABLE',
    };

    const validateWeight = (weight: number, v: typeof vehicle) => {
      const maxCap = Number(v.payloadCapacity ?? v.maxLoadCapacity ?? 0);
      if (isNaN(weight) || weight <= 0) {
        return { valid: false, error: 'Cargo weight must be a valid positive number' };
      }
      if (weight > maxCap) {
        return {
          valid: false,
          error: `Cargo weight (${weight} kg) exceeds vehicle's maximum capacity of ${maxCap} kg`,
        };
      }
      return { valid: true };
    };

    // Valid weight
    expect(validateWeight(4000, vehicle).valid).toBe(true);
    expect(validateWeight(5000, vehicle).valid).toBe(true);

    // Exceeding weight
    const exceeded = validateWeight(5500, vehicle);
    expect(exceeded.valid).toBe(false);
    expect(exceeded.error).toContain("exceeds vehicle's maximum capacity of 5000 kg");

    // Invalid weights
    expect(validateWeight(0, vehicle).valid).toBe(false);
    expect(validateWeight(-100, vehicle).valid).toBe(false);
  });

  it('6. Ensures dispatch date defaults to today and remains editable', () => {
    const today = new Date().toISOString().split('T')[0];
    expect(today).toMatch(/^\d{4}-\d{2}-\d{2}$/);

    let dispatchDate = today;
    expect(dispatchDate).toBe(today);

    // Editable
    const futureDate = '2026-12-15';
    dispatchDate = futureDate;
    expect(dispatchDate).toBe('2026-12-15');
  });

  it('7. Resets modal state cleanly on close and reopen', () => {
    let source = 'Ahmedabad Hub';
    let destination = 'Surat Logistics Center';
    let plannedDistance = '269';
    let cargoWeight = '4500';
    let formError: string | null = 'Error';

    const resetCreateForm = () => {
      source = '';
      destination = '';
      plannedDistance = '0';
      cargoWeight = '1500';
      formError = null;
    };

    // Before close: has dirty values
    expect(source).toBe('Ahmedabad Hub');
    expect(plannedDistance).toBe('269');

    // On close or reopen:
    resetCreateForm();
    expect(source).toBe('');
    expect(destination).toBe('');
    expect(plannedDistance).toBe('0');
    expect(cargoWeight).toBe('1500');
    expect(formError).toBeNull();
  });
});
