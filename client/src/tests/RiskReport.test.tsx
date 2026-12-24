import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { RiskReport } from '../components/RiskReport';
import type { RiskAssessment } from '../types';
import { calculateInsuranceEstimate, defaultInsuranceInputs } from '../utils/estimator';

const mockAssessment: RiskAssessment = {
  location: {
    latitude: 29.7589,
    longitude: -95.4613,
    address: '5120 Briar Hollow Ln, Houston, TX 77056',
    zipCode: '77056',
    stateCode: 'TX',
    countyName: 'Harris County',
  },
  floodZone: {
    zoneCode: 'AE',
    zoneSubtype: 'FLOODWAY FRINGE',
    riskLevel: 'high',
    riskLabel: 'High Risk Floodplain (1% Annual Chance)',
    sfha: true,
    lenderRequirement:
      'Flood insurance is typically required by federally backed mortgage lenders.',
    plainEnglishSummary:
      'Special Flood Hazard Area with at least a 1% chance of flooding every year.',
    bfeFt: 64.0,
    verticalDatum: 'NAVD88',
    firmPanel: '48201C0695M',
    effectiveDate: '2020-05-01',
    dataSource: 'live',
    isFallback: false,
    sourceLabel: 'FEMA National Flood Hazard Layer (Live)',
  },
  elevation: {
    groundElevationFt: 62.5,
    bfeFt: 64.0,
    freeboardFt: -1.5,
    freeboardStatus: 'below',
    plainEnglishExplanation:
      'Ground sits 1.5 ft below the Base Flood Elevation (64.0 ft).',
    dataSource: 'live',
    isFallback: false,
    sourceLabel: 'USGS Elevation Point Query Service (Live)',
  },
  openFema: {
    policies: {
      samplePolicyCount: 25,
      averageAnnualPremium: 2150,
      averageBuildingCoverage: 240000,
      averageContentsCoverage: 60000,
      scopeLabel: 'ZIP 77056',
    },
    claims: {
      historicalClaimCount: 48,
      averageTotalPayout: 61500,
      averageBuildingPayout: 49000,
      averageContentsPayout: 12500,
      mostRecentClaimYear: 2024,
      scopeLabel: 'ZIP 77056',
    },
    disasters: [
      {
        disasterNumber: 4798,
        title: 'Hurricane Beryl Flooding',
        incidentType: 'Hurricane',
        declarationDate: '2024-07-09',
        designatedArea: 'Harris County',
        state: 'TX',
      },
    ],
    dataSource: 'fallback',
    isFallback: true,
    sourceLabel: 'Estimated / Fallback Data (OpenFEMA unavailable)',
  },
  weatherAlerts: {
    alerts: [
      {
        id: 'nws-1',
        event: 'Flood Advisory',
        severity: 'Moderate',
        urgency: 'Expected',
        headline: 'Flood Advisory in effect for Harris County',
        description: 'Urban drainage flooding expected.',
        instruction: 'Avoid low-water crossings.',
        effective: '2026-06-01T12:00:00Z',
        expires: '2026-06-01T18:00:00Z',
        isFloodRelated: true,
      },
    ],
    hasFloodAlert: true,
    dataSource: 'live',
    isFallback: false,
    sourceLabel: 'National Weather Service Active Alerts (Live)',
  },
  defaultInsuranceEstimate: calculateInsuranceEstimate({
    zoneCode: 'AE',
    groundElevationFt: 62.5,
    bfeFt: 64.0,
    inputs: defaultInsuranceInputs(),
  }),
  anyFallbackUsed: true,
  generatedAt: '2026-06-01T12:05:00Z',
};

describe('RiskReport rendering', () => {
  it('renders flood zone, elevation freeboard, NWS alert, fallback badge, and history tab', async () => {
    const user = userEvent.setup();
    render(
      <RiskReport
        assessment={mockAssessment}
        loading={false}
        error={null}
        user={null}
        savedProperty={null}
        onClose={vi.fn()}
        onSaveProperty={vi.fn()}
        onUpdateProperty={vi.fn()}
        onOpenAuth={vi.fn()}
        onQuickDemo={vi.fn()}
      />
    );

    expect(screen.getByText(/Zone AE \(High Risk\)/i)).toBeInTheDocument();
    expect(screen.getByText(/Insurance Required \(SFHA\)/i)).toBeInTheDocument();
    expect(screen.getByText('62.5 ft')).toBeInTheDocument();
    expect(screen.getByText('64.0 ft')).toBeInTheDocument();
    expect(screen.getByText('-1.5 ft')).toBeInTheDocument();
    expect(screen.getByText(/Active NWS Weather Alert: Flood Advisory/i)).toBeInTheDocument();
    expect(screen.getByText(/Estimated \/ Fallback Data/i)).toBeInTheDocument();

    // Switch to History & Plan tab and verify claims & disaster declaration render
    await user.click(screen.getByRole('button', { name: 'History & Plan' }));
    expect(screen.getByText('48')).toBeInTheDocument();
    expect(screen.getByText(/DR-4798: Hurricane Beryl Flooding/i)).toBeInTheDocument();
    expect(screen.getByText(/Flood Preparedness Checklist/i)).toBeInTheDocument();
  });
});
