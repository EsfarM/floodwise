import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { Sidebar } from '../components/Sidebar';
import type { PublicUser, SavedProperty } from '../types';
import { defaultChecklist, defaultInsuranceInputs } from '../utils/estimator';

const mockUser: PublicUser = {
  id: 1,
  email: 'demo@floodwise.app',
  fullName: 'Jordan Rivera (Demo Homeowner)',
  isDemo: true,
  createdAt: '2026-01-01T00:00:00Z',
};

const mockProperties: SavedProperty[] = [
  {
    id: 1,
    userId: 1,
    nickname: 'Coastal Beach Cottage',
    address: '3912 Seawall Blvd, Galveston, TX 77550',
    zipCode: '77550',
    stateCode: 'TX',
    countyName: 'Galveston County',
    latitude: 29.2794,
    longitude: -94.826,
    floodZone: 'VE',
    riskLevel: 'high',
    sfha: true,
    bfeFt: 14,
    groundElevationFt: 6.5,
    freeboardFt: -7.5,
    notes: '',
    insuranceInputs: defaultInsuranceInputs(),
    checklistState: defaultChecklist(),
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
  },
  {
    id: 2,
    userId: 1,
    nickname: 'Bayshore Family Home',
    address: '2408 W Swann Ave, Tampa, FL 33609',
    zipCode: '33609',
    stateCode: 'FL',
    countyName: 'Hillsborough County',
    latitude: 27.9378,
    longitude: -82.4848,
    floodZone: 'X500',
    riskLevel: 'moderate',
    sfha: false,
    bfeFt: 11,
    groundElevationFt: 14.2,
    freeboardFt: 3.2,
    notes: '',
    insuranceInputs: defaultInsuranceInputs(),
    checklistState: defaultChecklist(),
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
  },
  {
    id: 3,
    userId: 1,
    nickname: 'Foothills Mountain Retreat',
    address: '1425 Vine St, Denver, CO 80206',
    zipCode: '80206',
    stateCode: 'CO',
    countyName: 'Denver County',
    latitude: 39.7392,
    longitude: -104.9619,
    floodZone: 'X',
    riskLevel: 'low',
    sfha: false,
    bfeFt: null,
    groundElevationFt: 5286.4,
    freeboardFt: null,
    notes: '',
    insuranceInputs: defaultInsuranceInputs(),
    checklistState: defaultChecklist(),
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
  },
];

describe('Sidebar saved-home filtering', () => {
  it('filters saved homes by risk level pills and search text', async () => {
    const user = userEvent.setup();
    render(
      <Sidebar
        user={mockUser}
        properties={mockProperties}
        loadingProperties={false}
        selectedPropertyId={null}
        compareIds={[]}
        onSelectProperty={vi.fn()}
        onDeleteProperty={vi.fn()}
        onToggleCompare={vi.fn()}
        onOpenCompare={vi.fn()}
        onOpenAuth={vi.fn()}
        onQuickDemo={vi.fn()}
      />
    );

    expect(screen.getByText('Coastal Beach Cottage')).toBeInTheDocument();
    expect(screen.getByText('Bayshore Family Home')).toBeInTheDocument();
    expect(screen.getByText('Foothills Mountain Retreat')).toBeInTheDocument();

    // Filter to High risk only
    await user.click(screen.getByRole('button', { name: 'High' }));
    expect(screen.getByText('Coastal Beach Cottage')).toBeInTheDocument();
    expect(screen.queryByText('Bayshore Family Home')).not.toBeInTheDocument();
    expect(screen.queryByText('Foothills Mountain Retreat')).not.toBeInTheDocument();

    // Reset to All and search by city
    await user.click(screen.getByRole('button', { name: 'All' }));
    await user.type(screen.getByLabelText('Filter saved homes'), 'Denver');
    expect(screen.getByText('Foothills Mountain Retreat')).toBeInTheDocument();
    expect(screen.queryByText('Coastal Beach Cottage')).not.toBeInTheDocument();
  });

  it('shows 1-click Demo Account CTA when signed out', async () => {
    const onQuickDemo = vi.fn();
    const user = userEvent.setup();
    render(
      <Sidebar
        user={null}
        properties={[]}
        loadingProperties={false}
        selectedPropertyId={null}
        compareIds={[]}
        onSelectProperty={vi.fn()}
        onDeleteProperty={vi.fn()}
        onToggleCompare={vi.fn()}
        onOpenCompare={vi.fn()}
        onOpenAuth={vi.fn()}
        onQuickDemo={onQuickDemo}
      />
    );

    const demoBtn = screen.getByRole('button', { name: /Try Demo Account/i });
    await user.click(demoBtn);
    expect(onQuickDemo).toHaveBeenCalledTimes(1);
  });
});
