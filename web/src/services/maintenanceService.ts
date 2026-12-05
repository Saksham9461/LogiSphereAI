// ==============================================================================
// LogiSphere AI — Vehicle Maintenance & Health Service
// Connects to /api/maintenance, /api/maintenance/create, /api/maintenance/:id/complete,
// /api/analytics/maintenance-forecast
// ==============================================================================

import { apiClient, AI_REQUEST_TIMEOUT_MS } from './apiClient';
import { operationalCache } from '../utils/memoryCache';
import type { MaintenanceRecord } from '../types';

export interface MaintenanceForecastItem {
  vehicleID: string;
  name?: string;
  riskLevel: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL' | string;
  projectedCost: number;
  recommendedAction?: string;
  predictedServiceDate?: string;
}

export interface MaintenanceForecastData {
  nextMonth?: string;
  nextMonthLabel?: string;
  forecastMonth?: string;
  forecastBudget: number;
  currency?: string;
  forecastRange: {
    min: number;
    max: number;
  };
  confidence: 'HIGH' | 'MEDIUM' | 'LOW';
  confidenceScore?: number;
  methodology?: string;
  historicalMonthly: Array<{
    month: string;
    monthLabel?: string;
    actualCost: number;
    serviceCount: number;
    isProjected?: boolean;
  }>;
  vehicleProjections: Array<{
    vehicleID: string;
    vehicleName?: string;
    name?: string;
    registrationNumber: string;
    type?: string;
    projectedNextMonthCost?: number;
    estimatedNextMonthCost?: number;
    riskLevel: 'HIGH' | 'MEDIUM' | 'LOW';
    totalHistoricalCost: number;
    recent90DaysCost?: number;
    recentCost90Days?: number;
    recent90DaysVisits?: number;
    recentVisitCount90Days?: number;
    evidenceReasons?: string[];
    primaryCostDrivers?: string[];
    suggestedAction?: string;
  }>;
  aiExplanation: {
    source: string;
    summary?: string;
    executiveSummary?: string;
    costDrivers?: string[];
    actionableSuggestions?: string[];
    budgetRecommendations?: string[];
    riskSummary?: string;
  };
  dataQualityIndicator?: string;
}

export const maintenanceService = {
  async getMaintenance(options?: { forceRefresh?: boolean }): Promise<MaintenanceRecord[]> {
    return operationalCache.getOrFetch(
      'maintenance:list',
      async () => {
        const response = await apiClient.get('/api/maintenance');
        const data = response.data;
        const rawList = Array.isArray(data)
          ? data
          : Array.isArray(data?.serviceResult)
          ? data.serviceResult
          : Array.isArray(data?.data)
          ? data.data
          : Array.isArray(data?.maintenanceRecords)
          ? data.maintenanceRecords
          : [];

        return rawList.map((r: any) => {
          const rawStatus = String(r.status || 'COMPLETED').toUpperCase();
          const status = rawStatus === 'ACTIVE' || rawStatus === 'IN SHOP' ? 'Active' : 'Completed';
          return {
            id: String(r.id || r.maintenanceID || Math.random()),
            maintenanceID: String(r.maintenanceID || r.id || ''),
            vehicleID: String(r.vehicleID || r.vehicleid || ''),
            vehicle: String(r.vehicle || r.vehicleName || r.vehicleID || 'Vehicle'),
            serviceType: String(r.serviceType || r.service || 'Scheduled Inspection'),
            cost: Number(r.cost) || 0,
            date: r.date ? String(r.date).slice(0, 10) : new Date().toISOString().slice(0, 10),
            status,
            rawStatus,
          };
        });
      },
      { ttlMs: 30000, forceRefresh: options?.forceRefresh }
    );
  },

  async createMaintenance(payload: {
    vehicleID: string;
    serviceType: string;
    cost: number;
    date: string;
    status?: 'ACTIVE' | 'COMPLETED' | string;
  }): Promise<MaintenanceRecord> {
    const response = await apiClient.post('/api/maintenance/create', {
      status: payload.status || 'ACTIVE',
      ...payload,
    });
    operationalCache.invalidate(['maintenance:', 'vehicles:', 'trips:', 'dashboard:', 'analytics:']);
    const data = response.data?.serviceResult || response.data?.data || response.data;
    return {
      id: String(data?.id || data?.maintenanceID || Math.random()),
      vehicleID: String(data?.vehicleID || payload.vehicleID),
      vehicle: String(data?.vehicle || payload.vehicleID),
      serviceType: String(data?.serviceType || payload.serviceType),
      cost: Number(data?.cost ?? payload.cost),
      date: String(data?.date || payload.date).slice(0, 10),
      status: (payload.status === 'ACTIVE' || !payload.status) ? 'Active' : 'Completed',
    };
  },

  async scheduleService(payload: {
    vehicleID: string;
    serviceType: string;
    cost: number;
    date: string;
    status?: 'ACTIVE' | 'COMPLETED' | string;
  }): Promise<MaintenanceRecord> {
    return this.createMaintenance(payload);
  },

  async completeMaintenance(id: string): Promise<any> {
    const cleanId = encodeURIComponent(String(id || '').trim().replace(/^#/, ''));
    const response = await apiClient.post(`/api/maintenance/${cleanId}/complete`);
    operationalCache.invalidate(['maintenance:', 'vehicles:', 'trips:', 'dashboard:', 'analytics:']);
    return response.data;
  },

  async completeService(id: string): Promise<any> {
    return this.completeMaintenance(id);
  },

  async getMaintenanceForecast(): Promise<MaintenanceForecastItem[]> {
    const response = await apiClient.get('/api/analytics/maintenance-forecast', {
      timeout: AI_REQUEST_TIMEOUT_MS,
    });
    const data = response.data?.data || response.data?.serviceResult || response.data?.forecast || response.data;
    if (Array.isArray(data)) return data;
    if (Array.isArray(data?.forecast)) return data.forecast;
    if (Array.isArray(data?.vehicles)) return data.vehicles;
    return [];
  },

  async getMaintenanceForecastData(): Promise<MaintenanceForecastData | null> {
    const response = await apiClient.get('/api/analytics/maintenance-forecast', {
      timeout: AI_REQUEST_TIMEOUT_MS,
    });
    const payload = response.data?.data || response.data?.serviceResult || response.data;
    if (
      payload &&
      typeof payload === 'object' &&
      !Array.isArray(payload) &&
      ('forecastBudget' in payload || 'vehicleProjections' in payload || 'historicalMonthly' in payload)
    ) {
      return payload as MaintenanceForecastData;
    }
    return null;
  },
};
