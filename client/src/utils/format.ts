import type { RiskLevel } from '../types';

export function formatCurrency(amount: number | null | undefined): string {
  if (amount === null || amount === undefined || !Number.isFinite(amount)) {
    return 'N/A';
  }
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0,
  }).format(amount);
}

export function formatFeet(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return 'Unstudied';
  }
  return `${value.toFixed(1)} ft`;
}

export function formatSignedFeet(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return 'N/A';
  }
  const prefix = value > 0 ? '+' : '';
  return `${prefix}${value.toFixed(1)} ft`;
}

export function getRiskBadgeStyles(riskLevel: RiskLevel): {
  badge: string;
  dot: string;
  pinColor: string;
  shortLabel: string;
} {
  switch (riskLevel) {
    case 'high':
      return {
        badge: 'bg-rose-50 text-rose-700 border-rose-200',
        dot: 'bg-rose-600',
        pinColor: '#e11d48',
        shortLabel: 'High Risk',
      };
    case 'moderate':
      return {
        badge: 'bg-amber-50 text-amber-800 border-amber-200',
        dot: 'bg-amber-500',
        pinColor: '#d97706',
        shortLabel: 'Moderate Risk',
      };
    case 'low':
      return {
        badge: 'bg-emerald-50 text-emerald-700 border-emerald-200',
        dot: 'bg-emerald-600',
        pinColor: '#059669',
        shortLabel: 'Low Risk',
      };
    default:
      return {
        badge: 'bg-slate-100 text-slate-700 border-slate-300',
        dot: 'bg-slate-500',
        pinColor: '#64748b',
        shortLabel: 'Undetermined',
      };
  }
}
