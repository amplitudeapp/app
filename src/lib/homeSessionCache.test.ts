import { beforeEach, describe, expect, it, vi } from 'vitest';

// vi.mock is hoisted above the module scope, so the spies have to be too.
const { getLogs, getScheduled } = vi.hoisted(() => ({
  getLogs: vi.fn(),
  getScheduled: vi.fn(),
}));

vi.mock('../services/api/client', () => ({
  api: { sessions: { getLogs, getScheduled } },
}));

import {
  clearHomeSessionCache,
  getHomeSessionCacheSnapshot,
  refreshHomeSessionCache,
} from './homeSessionCache';
import type { SessionLog } from '../types';

function makeLog(id: string): SessionLog {
  return {
    id,
    userId: 'user-1',
    videoId: 'v1',
    programId: 'prog-1',
    completedAt: '2026-08-03T09:00:00.000Z',
    durationSeconds: 1800,
  };
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

describe('homeSessionCache', () => {
  beforeEach(() => {
    clearHomeSessionCache();
    getLogs.mockReset();
    getScheduled.mockReset();
    getScheduled.mockResolvedValue([]);
    vi.spyOn(console, 'warn').mockImplementation(() => {});
  });

  it('starts idle so screens can tell "not loaded" from "no session"', () => {
    expect(getHomeSessionCacheSnapshot().status).toBe('idle');
    expect(getHomeSessionCacheSnapshot().logs).toEqual([]);
  });

  it('becomes ready with the loaded logs', async () => {
    getLogs.mockResolvedValue([makeLog('a')]);

    await refreshHomeSessionCache('user-1');

    const snapshot = getHomeSessionCacheSnapshot();
    expect(snapshot.status).toBe('ready');
    expect(snapshot.logs).toHaveLength(1);
    expect(snapshot.userId).toBe('user-1');
  });

  it('ignores a slow response once a newer request has answered', async () => {
    const slow = deferred<SessionLog[]>();
    getLogs.mockReturnValueOnce(slow.promise).mockResolvedValueOnce([makeLog('fresh')]);

    const first = refreshHomeSessionCache('user-1');
    await refreshHomeSessionCache('user-1');

    // The stale request answers last, with older data.
    slow.resolve([makeLog('stale-1'), makeLog('stale-2')]);
    await first;

    const snapshot = getHomeSessionCacheSnapshot();
    expect(snapshot.logs).toHaveLength(1);
    expect(snapshot.logs[0].id).toBe('fresh');
  });

  it('keeps the data already loaded when a refresh fails', async () => {
    getLogs.mockResolvedValueOnce([makeLog('a')]);
    await refreshHomeSessionCache('user-1');

    getLogs.mockRejectedValueOnce(new Error('network down'));
    await refreshHomeSessionCache('user-1');

    const snapshot = getHomeSessionCacheSnapshot();
    expect(snapshot.logs).toHaveLength(1);
    expect(snapshot.status).toBe('ready');
  });

  it('never reports ready when the very first load fails', async () => {
    getLogs.mockRejectedValueOnce(new Error('network down'));

    await refreshHomeSessionCache('user-1');

    expect(getHomeSessionCacheSnapshot().status).not.toBe('ready');
  });

  it('does not serve the previous user data to a new user', async () => {
    getLogs.mockResolvedValueOnce([makeLog('a')]);
    await refreshHomeSessionCache('user-1');

    const pending = deferred<SessionLog[]>();
    getLogs.mockReturnValueOnce(pending.promise);
    const loading = refreshHomeSessionCache('user-2');

    const midFlight = getHomeSessionCacheSnapshot();
    expect(midFlight.userId).toBe('user-2');
    expect(midFlight.logs).toEqual([]);
    expect(midFlight.status).toBe('loading');

    pending.resolve([]);
    await loading;
  });
});
