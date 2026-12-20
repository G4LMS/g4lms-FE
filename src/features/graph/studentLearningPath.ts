import type { KnowledgeGraphNode, LearningPathStep } from '../../types';

type StepState = 'mastered' | 'learning' | 'unlearned' | 'locked' | 'unavailable';

export function stepState(status: string): StepState {
  switch (status.toLowerCase()) {
    case 'done':
    case 'completed':
    case 'mastered':
      return 'mastered';
    case 'in_progress':
    case 'learning':
      return 'learning';
    case 'available':
    case 'unlearned':
      return 'unlearned';
    case 'locked':
      return 'locked';
    default:
      return 'unavailable';
  }
}

export function canOpenStep(state: StepState | undefined) {
  return state === 'mastered' || state === 'learning' || state === 'unlearned';
}

export function buildLearningPath(steps: LearningPathStep[], nodes: KnowledgeGraphNode[]) {
  const byId = new Map(nodes.filter((node) => node.type === 'Concept').map((node) => [node.id, node]));
  const groups = new Map<number | null, { key: string; week: number | null; label: string; nodes: KnowledgeGraphNode[] }>();
  const states = new Map<string, { state: StepState; lockReason?: string; dueDate?: string | null; sequence: number }>();
  let nextNode: KnowledgeGraphNode | undefined;

  steps.forEach((step, index) => {
    const week = step.plannedWeek ?? null;
    const existing = byId.get(step.nodeId);
    const node: KnowledgeGraphNode = existing ?? { id: step.nodeId, name: step.nodeId, type: 'Concept' };
    const state = existing ? stepState(step.status) : 'unavailable';
    states.set(node.id, {
      state,
      lockReason: state === 'locked' ? (step.reason || 'Bài học đang khóa.') : state === 'unavailable' ? 'Chưa có dữ liệu truy cập bài học.' : undefined,
      dueDate: step.dueDate,
      sequence: index + 1,
    });
    if (!nextNode && (state === 'unlearned' || state === 'learning')) nextNode = node;
    let group = groups.get(week);
    if (!group) {
      group = {
        key: week === null ? 'unscheduled' : `week-${week}`,
        week,
        label: week === null ? 'Chưa có tuần dự kiến' : `Tuần ${week}`,
        nodes: [],
      };
      groups.set(week, group);
    }
    group.nodes.push(node);
  });

  return { groups: [...groups.values()], states, nextNode };
}

export function formatPathDueDate(value: string, locale = 'vi-VN') {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString(locale, { timeZone: 'UTC' });
}
