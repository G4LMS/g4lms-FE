import { useParams } from 'react-router-dom';
import { UnifiedCourseGraph } from '../features/graph/UnifiedCourseGraph';

export default function StudentCourseGraphPage() {
  const { courseId } = useParams();
  return <UnifiedCourseGraph key={courseId} role="student" />;
}
