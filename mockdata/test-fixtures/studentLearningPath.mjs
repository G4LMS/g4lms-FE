export const nodes = [
  { id: 'A', type: 'Concept', name: 'Alpha', properties: { chapter_id: 'ch1' } },
  { id: 'B', type: 'Concept', name: 'Beta', properties: { chapter_id: 'ch2', confidence: 0.3 } },
  { id: 'C', type: 'Concept', name: 'Gamma', properties: { chapter_id: 'ch1', mastery: 100 } },
  { id: 'D', type: 'Concept', name: 'Delta', properties: { chapter_id: 'ch2' } },
];

export const orderedSteps = [
  { nodeId: 'B', plannedWeek: 2, status: 'AVAILABLE' },
  { nodeId: 'A', plannedWeek: 2, status: 'LOCKED' },
  { nodeId: 'C', plannedWeek: 4, status: 'AVAILABLE', dueDate: '2026-10-01' },
];

export const prerequisiteSteps = (statusB, statusC) => [
  { nodeId: 'A', plannedWeek: 1, status: 'DONE' },
  { nodeId: 'B', plannedWeek: 2, status: statusB },
  { nodeId: 'C', plannedWeek: 2, status: statusC, reason: 'Cần hoàn thành Alpha và Beta' },
  { nodeId: 'D', plannedWeek: 3, status: 'AVAILABLE' },
];

export const mismatchedSteps = [
  { nodeId: 'old-A', plannedWeek: 1, status: 'AVAILABLE' },
  { nodeId: 'A', plannedWeek: null, status: 'UNRECOGNIZED' },
];
