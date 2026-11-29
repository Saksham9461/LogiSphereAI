import { describe, it, expect, vi, beforeEach } from 'vitest';
import request from 'supertest';
import { app } from '../src/app';
import { signToken } from '../src/middleware/auth';
import { db } from '../src/config/database';

describe('Backend Trip Creation with Dispatch Date & Weight Validation', () => {
  const orgId = '666ddb3c-fdd8-4bde-a604-c715b40bc5f5';
  let token: string;

  beforeEach(() => {
    token = signToken({
      id: 'usr-manager-test',
      userId: 'usr-manager-test',
      email: 'manager@yopmail.com',
      role: 'ROLE_MANAGER',
      organization_id: orgId,
    });
  });

  it('1. Rejects trip creation when vehicle and driver are missing', async () => {
    const res = await request(app)
      .post('/api/trip/create')
      .set('Authorization', `Bearer ${token}`)
      .send({
        source: 'Gandhinagar Depot, Gandhinagar, Gujarat',
        destination: 'Ahmedabad Hub, Ahmedabad, Gujarat',
      });

    expect(res.status).toBe(400);
    expect(res.body.message).toContain('Vehicle ID and Driver ID are required');
  });

  it('2. Rejects trip creation when cargo weight is non-positive', async () => {
    const res = await request(app)
      .post('/api/trip/create')
      .set('Authorization', `Bearer ${token}`)
      .send({
        vehicleID: 'veh-nonexistent',
        driverID: 'drv-nonexistent',
        source: 'Gandhinagar Depot',
        destination: 'Ahmedabad Hub',
        cargoWeight: 0,
      });

    expect(res.status).toBe(400);
  });

  it('3. Persists dispatchDate when provided and defaults to today when omitted', async () => {
    // Mock db.insert to verify payload sent to database
    const originalInsert = db.insert;
    let capturedTripData: any = null;

    // Mock vehicle and driver lookup
    vi.spyOn(db, 'find').mockImplementation(async (table: string, query: any) => {
      if (table === 'vehicles') {
        return {
          id: 'veh-mock-1',
          vehicleID: 'veh-mock-1',
          name: 'MOCK-TRUCK',
          status: 'AVAILABLE',
          maxLoadCapacity: 5000,
          organization_id: orgId,
        };
      }
      if (table === 'users') {
        return {
          id: 'drv-mock-1',
          name: 'Mock Driver',
          role: 'ROLE_DRIVER',
          status: 'AVAILABLE',
          licenseNo: 'DL-999999',
          licenseExpiryDate: '2030-12-31',
          organization_id: orgId,
        };
      }
      return null;
    });

    vi.spyOn(db, 'list').mockImplementation(async (table: string) => {
      if (table === 'trips') return [];
      if (table === 'maintenance_records') return [];
      return [];
    });

    vi.spyOn(db, 'insert').mockImplementation(async (table: string, data: any) => {
      if (table === 'trips') {
        capturedTripData = data;
        return { id: 'trp-mock-created', ...data };
      }
      return data;
    });

    // Test with explicit dispatchDate
    const res = await request(app)
      .post('/api/trip/create')
      .set('Authorization', `Bearer ${token}`)
      .send({
        vehicleID: 'veh-mock-1',
        driverID: 'drv-mock-1',
        source: 'Gandhinagar Depot, Gandhinagar, Gujarat',
        destination: 'Ahmedabad Hub, Ahmedabad, Gujarat',
        cargoWeight: 2500,
        dispatchDate: '2026-12-05',
      });

    expect(res.status).toBe(201);
    expect(res.body.dispatchDate).toBe('2026-12-05');
    expect(capturedTripData?.dispatchDate).toBe('2026-12-05');
    expect(capturedTripData?.cargoWeight).toBe(2500);

    // Test with default dispatchDate (omitted)
    const res2 = await request(app)
      .post('/api/trip/create')
      .set('Authorization', `Bearer ${token}`)
      .send({
        vehicleID: 'veh-mock-1',
        driverID: 'drv-mock-1',
        source: 'Gandhinagar Depot, Gandhinagar, Gujarat',
        destination: 'Ahmedabad Hub, Ahmedabad, Gujarat',
        cargoWeight: 1800,
      });

    expect(res2.status).toBe(201);
    expect(res2.body.dispatchDate).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(capturedTripData?.dispatchDate).toMatch(/^\d{4}-\d{2}-\d{2}$/);

    // Test weight exceeding vehicle capacity (5000 kg)
    const resOverweight = await request(app)
      .post('/api/trip/create')
      .set('Authorization', `Bearer ${token}`)
      .send({
        vehicleID: 'veh-mock-1',
        driverID: 'drv-mock-1',
        source: 'Gandhinagar Depot, Gandhinagar, Gujarat',
        destination: 'Ahmedabad Hub, Ahmedabad, Gujarat',
        cargoWeight: 6000,
      });

    expect(resOverweight.status).toBe(400);
    expect(resOverweight.body.message).toContain('exceeds vehicle max load capacity');

    vi.restoreAllMocks();
  });
});
