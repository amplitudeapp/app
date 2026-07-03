import { useEffect, useState } from 'react';
import { filterLogsForProgram } from '../lib/programRestart';
import type { SessionLog } from '../types';

export function useProgramRunLogs(programId: string, logs: SessionLog[]): SessionLog[] {
  const [runLogs, setRunLogs] = useState<SessionLog[]>([]);

  useEffect(() => {
    if (!programId) {
      setRunLogs([]);
      return;
    }

    let cancelled = false;
    void filterLogsForProgram(programId, logs).then((filtered) => {
      if (!cancelled) setRunLogs(filtered);
    });

    return () => {
      cancelled = true;
    };
  }, [programId, logs]);

  return runLogs;
}
