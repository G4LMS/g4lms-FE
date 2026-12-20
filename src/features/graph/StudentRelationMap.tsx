import { ChevronRight } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import type { KnowledgeGraphData } from '../../types';
import { buildChapterClusterGraph } from './graphHierarchy';
import { KnowledgeGraphCanvas } from './KnowledgeGraphCanvas';

interface Props {
  courseId: string;
  courseCode: string;
  courseName: string;
  data: KnowledgeGraphData;
  rightOpen: boolean;
  focusRequest?: { id: string; nonce: number } | null;
  onStartLearning: (nodeId: string) => void;
}

export function StudentRelationMap({
  courseId,
  courseCode,
  courseName,
  data,
  focusRequest,
  onStartLearning,
}: Props) {
  const clusterGraph = useMemo(
    () => buildChapterClusterGraph(data, courseCode, courseName),
    [data, courseCode, courseName],
  );
  const { chapters, courseRootId } = clusterGraph;

  const studyNodes = useMemo(
    () =>
      data.nodes.filter(
        (n) =>
          n.type !== 'Course' &&
          n.type !== 'Content' &&
          n.type !== 'LO' &&
          n.type !== 'Chapter',
      ),
    [data.nodes],
  );

  const studyById = useMemo(
    () => new Map(studyNodes.map((n) => [n.id, n])),
    [studyNodes],
  );

  const nodeChapterMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const ch of chapters) {
      for (const nid of ch.nodeIds) map.set(nid, ch.key);
    }
    return map;
  }, [chapters]);

  const chapterByKey = useMemo(
    () => new Map(chapters.map((ch) => [ch.key, ch])),
    [chapters],
  );

  const [selectedChapterKey, setSelectedChapterKey] = useState<string>('__all__');
  const [clusterFocusReq, setClusterFocusReq] = useState<{
    id: string;
    nonce: number;
  } | null>(null);

  useEffect(() => {
    if (focusRequest?.id && studyById.has(focusRequest.id)) {
      const chKey = nodeChapterMap.get(focusRequest.id);
      if (chKey) setSelectedChapterKey(chKey);
      setClusterFocusReq({ id: focusRequest.id, nonce: Date.now() });
      return;
    }
    setSelectedChapterKey('__all__');
    setClusterFocusReq({ id: courseRootId, nonce: Date.now() });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [courseId, focusRequest?.nonce, courseRootId]);

  const activeChapter =
    selectedChapterKey !== '__all__'
      ? chapterByKey.get(selectedChapterKey)
      : undefined;

  const clusterInitialExpanded = useMemo(() => {
    const ids: string[] = [courseRootId];
    if (selectedChapterKey === '__all__') {
      if (studyNodes.length <= 36) {
        chapters.forEach((ch) => ids.push(ch.nodeId));
      } else if (chapters[0]) {
        ids.push(chapters[0].nodeId);
      }
    } else {
      const chosen = chapterByKey.get(selectedChapterKey);
      if (chosen) ids.push(chosen.nodeId);
    }
    return ids;
  }, [courseRootId, selectedChapterKey, studyNodes.length, chapters, chapterByKey]);

  const handleClusterSelectChange = (val: string) => {
    setSelectedChapterKey(val);
    if (val === '__all__') {
      setClusterFocusReq({ id: courseRootId, nonce: Date.now() });
      return;
    }
    const ch = chapterByKey.get(val);
    if (ch) {
      setClusterFocusReq({ id: ch.nodeId, nonce: Date.now() });
    }
  };

  return (
    <div className="relation-view">
      <div className="relation-toolbar">
        <div className="relation-navigation">
          <div>
            <span>
              {selectedChapterKey === '__all__'
                ? courseCode
                : (activeChapter?.name ?? courseCode)}
            </span>
            <ChevronRight size={13} aria-hidden />
            <strong>
              {selectedChapterKey === '__all__'
                ? 'Toàn bộ cấu trúc môn học'
                : (activeChapter?.name ?? courseName)}
            </strong>
          </div>
        </div>

        <div className="relation-toolbar-actions">
          <label>
            Chọn chương
            <select
              value={selectedChapterKey}
              onChange={(e) => handleClusterSelectChange(e.target.value)}
            >
              <option value="__all__">Tất cả chương ({courseCode})</option>
              {chapters.map((ch) => (
                <option key={ch.key} value={ch.key}>
                  {ch.name}
                </option>
              ))}
            </select>
          </label>
        </div>
      </div>

      <div style={{ display: 'flex', flex: 1, minHeight: 0, width: '100%' }}>
        <KnowledgeGraphCanvas
          courseId={courseId}
          data={clusterGraph.graph}
          role="student"
          editMode={false}
          rightOpen={false}
          focusRequest={clusterFocusReq}
          initialExpandedIds={clusterInitialExpanded}
          onStartLearning={onStartLearning}
        />
      </div>
    </div>
  );
}
