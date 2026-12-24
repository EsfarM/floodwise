import { useState } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { InsuranceEstimator } from '../components/InsuranceEstimator';
import { defaultInsuranceInputs } from '../utils/estimator';

function StatefulEstimatorHarness() {
  const [inputs, setInputs] = useState(defaultInsuranceInputs());
  return (
    <InsuranceEstimator
      zoneCode="AE"
      groundElevationFt={10}
      bfeFt={12}
      inputs={inputs}
      onChange={setInputs}
    />
  );
}

describe('InsuranceEstimator interactivity', () => {
  it('updates estimated annual premium range when sliders and mitigation toggles change', async () => {
    const user = userEvent.setup();
    render(<StatefulEstimatorHarness />);

    const initialRangeText = screen.getByTestId('annual-estimate-range').textContent;
    expect(initialRangeText).toBeTruthy();

    // Lower building coverage slider from $250,000 to $100,000
    const bldgSlider = screen.getByLabelText(/Building Coverage/i);
    fireEvent.change(bldgSlider, { target: { value: '100000' } });

    const reducedRangeText = screen.getByTestId('annual-estimate-range').textContent;
    expect(reducedRangeText).not.toBe(initialRangeText);

    // Enable engineered flood vents mitigation toggle and verify savings banner appears
    const ventsCheckbox = screen.getByRole('checkbox', {
      name: /Install engineered flood vents/i,
    });
    await user.click(ventsCheckbox);

    expect(screen.getByText(/Selected upgrades save an estimated/i)).toBeInTheDocument();
    expect(
      screen.getByText(/Educational estimate only, not a binding NFIP or private insurance quote/i)
    ).toBeInTheDocument();
  });
});
