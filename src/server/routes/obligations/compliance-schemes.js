// Hardcoded until the scheme and compliance year APIs exist.
// ponytail: only BatteryBack has a real local schemeOrgId; the rest are placeholders and 404
// Placeholder data, not magic numbers (Sonar S109)
export const complianceYears = [2027, 2026, 2025, 2024] // NOSONAR

export const complianceSchemes = [
  { id: '000000000000000000000001', name: 'BatteryBack' },
  { id: '000000000000000000000002', name: 'ERP UK Ltd' },
  {
    id: '000000000000000000000003',
    name: 'Recycling Lives Compliance Services'
  },
  { id: '000000000000000000000004', name: 'Valpak Ltd' }
]
