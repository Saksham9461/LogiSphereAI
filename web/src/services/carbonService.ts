// ==============================================================================
// LogiSphere AI — Carbon Intelligence & Sustainability Service
// Backed strictly by existing backend endpoints mounted at /api/carbon
// ==============================================================================

import { apiClient, AI_REQUEST_TIMEOUT_MS } from './apiClient';
import { operationalCache } from '../utils/memoryCache';

export interface CarbonKPIs {
  totalCo2Kg: number;
  totalCo2Tonnes?: number;
  actualCo2Kg?: number;
  estimatedCo2Kg?: number;
  actualDataPercentage?: number;
  totalDistanceKm: number;
  emissionsPerKm: number;
  fleetEfficiencyRating?: string;
  totalFuelLiters: number;
  totalFuelCostINR?: number;
  avgFuelEconomyKmpl: number;
  periodOverPeriodDeltaCo2Kg?: number;
  periodOverPeriodDeltaPercent?: number;
  potentialSavingsKg?: number;
  realizedSavingsKg?: number;
  dataConfidenceScore?: number;
  confidenceRating?: string;
  periodLabel?: string;
}

export interface VehicleEmissionsRank {
  vehicleID?: string;
  vehicleId?: string;
  name: string;
  registrationNumber: string;
  type: string;
  fuelType?: string;
  totalCo2Kg: number;
  totalDistanceKm: number;
  avgEmissionsPerKm?: number | null;
  co2PerKm?: number;
  totalFuelBurnedLiters?: number;
  fuelConsumedLiters?: number;
  efficiencyRating: 'EXCELLENT' | 'GOOD' | 'AVERAGE' | 'MODERATE' | 'POOR';
  rank?: number;
  anomaliesCount?: number;
}

export interface AdvisorRecommendationItem {
  id: string;
  title: string;
  priority: 'HIGH' | 'MEDIUM' | 'LOW';
  category: string;
  area: string;
  evidence: string;
  operationalImpact?: string;
  actionableStep: string;
  estimatedCo2SavingsKg: number | null;
  estimatedCostSavingsINR: number | null;
  confidence?: 'HIGH' | 'MEDIUM' | 'LOW';
  assumptions?: string;
}

export interface CarbonAdvisorAdvisory {
  source?: string;
  executiveSummary?: string;
  summary?: string;
  potentialReductionKg?: number;
  potentialCostSavings?: number;
  recommendations?: AdvisorRecommendationItem[];
  actionItems?: Array<{
    title: string;
    impact: 'HIGH' | 'MEDIUM' | 'LOW';
    description: string;
    targetVehicle?: string;
  }>;
}

export interface CarbonTimeSeriesPoint {
  date: string;
  co2Kg: number;
  actualCo2Kg: number;
  estimatedCo2Kg: number;
  distanceKm: number;
}

export interface CarbonTargetStatus {
  id?: string;
  targetCo2Kg: number;
  alertThresholdPercent?: number;
  emissionsToDateKg?: number;
  currentCo2Kg?: number;
  remainingAllowanceKg?: number;
  percentageConsumed?: number;
  percentUsed?: number;
  projectedPeriodEndKg?: number;
  status: 'ON_TRACK' | 'AT_RISK' | 'EXCEEDED';
  period: string;
  notes?: string;
}

export interface CarbonAnomalyItem {
  id: string;
  type: string;
  severity: 'HIGH' | 'MEDIUM' | 'LOW' | 'INFO';
  vehicleID: string;
  vehicleName: string;
  metricObserved: string;
  baselineExpected: string;
  deviationPercent: number;
  evidenceReason: string;
  operationalImpact: string;
  date: string;
}

export interface EcoRouteCandidateInput {
  id: string;
  label: string;
  distanceMeters: number;
  durationSeconds: number;
  trafficDelaySeconds?: number;
}

export interface EcoRouteResult {
  primaryRouteId: string;
  recommendedEcoRouteId: string;
  routes: Array<{
    id: string;
    label: string;
    distanceKm: number;
    durationSeconds: number;
    trafficDelaySeconds?: number;
    estimatedFuelLiters: number;
    estimatedCo2Kg: number;
    estimatedFuelCostINR: number;
    isGreenest: boolean;
    co2DifferenceKgVsPrimary?: number;
    costDifferenceINRVsPrimary?: number;
    timeDifferenceMinutesVsPrimary?: number;
  }>;
  summary: {
    potentialCo2SavingsKg: number;
    potentialFuelSavingsLiters: number;
    potentialCostSavingsINR: number;
    timeTradeoffMinutes: number;
  };
  tradeoffExplanation: string;
  assumptions: string;
}

export interface CarbonOverviewData {
  reportingPeriod?: {
    startDate: string;
    endDate: string;
    periodDays: number;
    periodLabel: string;
  };
  kpis: CarbonKPIs;
  breakdowns: {
    topEmittingVehicles: VehicleEmissionsRank[];
    topEmittingTrips: any[];
  };
  timeSeries?: CarbonTimeSeriesPoint[];
  targetStatus: CarbonTargetStatus | null;
  advisorAdvisory: CarbonAdvisorAdvisory;
  anomaliesSummary: {
    totalAnomalies: number;
    highSeverityCount?: number;
    recentAnomalies: CarbonAnomalyItem[];
  };
}

export const carbonService = {
  /**
   * Fetch complete Carbon Intelligence Overview
   * GET /api/carbon/overview
   */
  async getCarbonOverview(params?: {
    startDate?: string;
    endDate?: string;
    vehicleId?: string;
    driverId?: string;
    forceRefresh?: boolean;
  }): Promise<CarbonOverviewData> {
    const key = `carbon:overview:${params?.startDate || ''}:${params?.endDate || ''}:${params?.vehicleId || ''}:${params?.driverId || ''}`;
    return operationalCache.getOrFetch(
      key,
      async () => {
        const { forceRefresh: _fr, ...apiParams } = params || {};
        const res = await apiClient.get<{ success: boolean; data: CarbonOverviewData }>('/api/carbon/overview', {
          params: apiParams,
          timeout: AI_REQUEST_TIMEOUT_MS,
        });
        const raw = res.data.data;
        const totalDist = Number(raw?.kpis?.totalDistanceKm || 0);
        const totalFuel = Number(raw?.kpis?.totalFuelLiters || 0);
        const fallbackKmpl = totalFuel > 0 ? Number((totalDist / totalFuel).toFixed(1)) : 0;

        return {
          ...raw,
          kpis: {
            ...raw?.kpis,
            avgFuelEconomyKmpl: raw?.kpis?.avgFuelEconomyKmpl ?? fallbackKmpl,
          },
        };
      },
      { ttlMs: 30000, forceRefresh: params?.forceRefresh }
    );
  },

  /**
   * Fetch vehicle carbon emissions ranking
   * GET /api/carbon/vehicles
   */
  async getVehicleEmissions(params?: {
    startDate?: string;
    endDate?: string;
    forceRefresh?: boolean;
  }): Promise<VehicleEmissionsRank[]> {
    const key = `carbon:vehicles:${params?.startDate || ''}:${params?.endDate || ''}`;
    return operationalCache.getOrFetch(
      key,
      async () => {
        const { forceRefresh: _fr, ...apiParams } = params || {};
        const res = await apiClient.get<{ success: boolean; data: VehicleEmissionsRank[] }>('/api/carbon/vehicles', {
          params: apiParams,
          timeout: AI_REQUEST_TIMEOUT_MS,
        });
        return res.data.data;
      },
      { ttlMs: 30000, forceRefresh: params?.forceRefresh }
    );
  },

  /**
   * Set or update monthly sustainability targets
   * POST /api/carbon/targets
   */
  async setSustainabilityTarget(data: {
    targetCo2Kg: number;
    period?: string;
    alertThresholdPercent?: number;
    notes?: string;
  }): Promise<any> {
    const res = await apiClient.post('/api/carbon/targets', data);
    operationalCache.invalidate(['carbon:']);
    return res.data;
  },

  /**
   * Compare candidate routes for eco-route emissions & fuel trade-offs
   * POST /api/carbon/eco-route-compare
   */
  async compareEcoRoute(data: {
    tripID?: string;
    vehicleID?: string;
    vehicleType?: string;
    candidateRoutes: EcoRouteCandidateInput[];
  }): Promise<EcoRouteResult> {
    const res = await apiClient.post<{ success: boolean; data: EcoRouteResult }>(
      '/api/carbon/eco-route-compare',
      data,
      { timeout: AI_REQUEST_TIMEOUT_MS }
    );
    return res.data.data;
  },
};
