import { useEffect, useState } from 'react';
import { filterLogsForProgram } from '../lib/programRestart';
import type { SessionLog } from '../types';

const EMPTY_LOGS: SessionLog[] = [];

type ProgramRunLogs = {
  runLogs: SessionLog[];
  /**
   * False while the restart marker is being read. Callers must not derive
   * counters from runLogs before this flips, or they render a 0 that is really
   * "not loaded yet".
   */
  ready: boolean;
};

const NOT_LOADED: ProgramRunLogs = { runLogs: EMPTY_LOGS, ready: false };
const NOTHING_TO_LOAD: ProgramRunLogs = { runLogs: EMPTY_LOGS, ready: true };

export function useProgramRunLogs(programId: string, logs: SessionLog[]): ProgramRunLogs {
  const [state, setState] = useState<ProgramRunLogs>(NOT_LOADED);

  useEffect(() => {
    if (!programId) {
      setState(NOTHING_TO_LOAD);
      return;
    }

    let cancelled = false;
    void filterLogsForProgram(programId, logs).then((filtered) => {
      if (!cancelled) setState({ runLogs: filtered, ready: true });
    });

    return () => {
      cancelled = true;
    };
  }, [programId, logs]);

  return state;
}
