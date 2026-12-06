import { Chess } from 'chess.js';
import { stockfishService } from './stockfishService';
import type { EngineLine, PositionEval } from '../types/chess';

function uciLineToSan(fen: string, uciMoves: string[]): string[] {
  const chess = new Chess(fen);
  const sans: string[] = [];
  for (const uci of uciMoves.slice(0, 8)) {
    if (uci.length < 4) break;
    try {
      const mv = chess.move({
        from: uci.slice(0, 2),
        to: uci.slice(2, 4),
        promotion: uci.length > 4 ? uci[4] : undefined,
      });
      if (!mv) break;
      sans.push(mv.san);
    } catch {
      break;
    }
  }
  return sans;
}

class PoolWorker {
  private worker: Worker;
  private readyPromise: Promise<void>;

  constructor() {
    const workerUrl = `${import.meta.env.BASE_URL}engine/stockfish-19-lite-single.js`;
    this.worker = new Worker(workerUrl);
    this.readyPromise = new Promise<void>((resolve, reject) => {
      const onInit = (e: MessageEvent) => {
        const text = typeof e.data === 'string' ? e.data : String(e.data);
        if (text.includes('uciok')) {
          this.worker.postMessage('setoption name Hash value 16');
          this.worker.postMessage('isready');
        } else if (text.includes('readyok')) {
          this.worker.removeEventListener('message', onInit);
          resolve();
        }
      };
      this.worker.addEventListener('message', onInit);
      this.worker.addEventListener('error', (err) => reject(new Error(err.message)));
      this.worker.postMessage('uci');
    });
  }

  public async evaluate(
    fen: string,
    depth: number,
    multiPv: number,
    signal?: AbortSignal
  ): Promise<PositionEval> {
    await this.readyPromise;
    if (signal?.aborted) throw new Error('Aborted');

    const chess = new Chess(fen);
    if (chess.isGameOver()) {
      const isMate = chess.isCheckmate();
      return {
        fen,
        depth: 0,
        cp: isMate ? (chess.turn() === 'w' ? -10000 : 10000) : 0,
        mate: isMate ? 0 : null,
        lines: [],
        source: 'stockfish',
        timeMs: 1,
      };
    }

    return new Promise<PositionEval>((resolve, reject) => {
      const lineMap = new Map<number, EngineLine>();
      const startTime = performance.now();
      let nodes = 0;
      let nps = 0;

      const cleanup = () => {
        this.worker.removeEventListener('message', onMsg);
        signal?.removeEventListener('abort', onAbort);
      };

      const onAbort = () => {
        cleanup();
        this.worker.postMessage('stop');
        reject(new Error('Aborted'));
      };

      const onMsg = (e: MessageEvent) => {
        const line = typeof e.data === 'string' ? e.data : String(e.data);
        if (line.startsWith('info ') && line.includes(' score ') && line.includes(' pv ')) {
          const depthMatch = line.match(/\bdepth (\d+)/);
          const multipvMatch = line.match(/\bmultipv (\d+)/);
          const scoreMatch = line.match(/\bscore (cp|mate) (-?\d+)/);
          const nodesMatch = line.match(/\bnodes (\d+)/);
          const npsMatch = line.match(/\bnps (\d+)/);
          const pvMatch = line.match(/\bpv (.+)$/);
          if (!depthMatch || !scoreMatch || !pvMatch) return;

          const d = parseInt(depthMatch[1], 10);
          const mpv = multipvMatch ? parseInt(multipvMatch[1], 10) : 1;
          const rawScore = parseInt(scoreMatch[2], 10);
          if (nodesMatch) nodes = parseInt(nodesMatch[1], 10);
          if (npsMatch) nps = parseInt(npsMatch[1], 10);

          const sideToMove = fen.split(' ')[1] === 'b' ? -1 : 1;
          let cp = 0;
          let mate: number | null = null;
          if (scoreMatch[1] === 'cp') {
            cp = rawScore * sideToMove;
          } else {
            mate = rawScore * sideToMove;
            cp = mate > 0 ? 10000 - Math.abs(mate) * 10 : -10000 + Math.abs(mate) * 10;
          }

          const pvUci = pvMatch[1].trim().split(/\s+/);
          const pvSan = uciLineToSan(fen, pvUci);
          if (pvSan.length === 0) return;

          lineMap.set(mpv, {
            multipv: mpv,
            depth: d,
            cp,
            mate,
            pvUci,
            pvSan,
            bestMoveUci: pvUci[0],
            bestMoveSan: pvSan[0],
          });
        } else if (line.startsWith('bestmove ')) {
          const bmUci = line.trim().split(/\s+/)[1];
          if (bmUci && bmUci !== '(none)' && bmUci.length >= 4) {
            const bmSan = uciLineToSan(fen, [bmUci]);
            if (bmSan.length === 0) return;
            if (lineMap.size === 0) {
              lineMap.set(1, {
                multipv: 1,
                depth: 1,
                cp: 0,
                mate: null,
                pvUci: [bmUci],
                pvSan: bmSan,
                bestMoveUci: bmUci,
                bestMoveSan: bmSan[0],
              });
            }
          }

          cleanup();
          const lines = Array.from(lineMap.values()).sort((a, b) => a.multipv - b.multipv);
          const top = lines[0];
          resolve({
            fen,
            depth: top?.depth ?? 0,
            nodes,
            nps,
            cp: top?.cp ?? 0,
            mate: top?.mate ?? null,
            lines,
            source: 'stockfish',
            timeMs: Math.max(1, Math.round(performance.now() - startTime)),
          });
        }
      };

      signal?.addEventListener('abort', onAbort, { once: true });
      this.worker.addEventListener('message', onMsg);
      this.worker.postMessage(`setoption name MultiPV value ${multiPv}`);
      this.worker.postMessage(`position fen ${fen}`);
      this.worker.postMessage(`go depth ${depth}`);
    });
  }

  public terminate() {
    this.worker.terminate();
  }
}

export function getRecommendedWorkerCount(): number {
  const cores = typeof navigator !== 'undefined' ? navigator.hardwareConcurrency || 4 : 4;
  return Math.max(2, Math.min(4, Math.floor(cores / 2) || 2));
}

// Evaluates a batch of FENs concurrently across multiple Stockfish 19 WASM workers (3-4x faster!)
export async function evaluateBatchParallel(
  tasks: Array<{ index: number; fen: string; multiPv: number; useCloud: boolean }>,
  depth: number,
  options: {
    signal?: AbortSignal;
    onItemComplete?: (index: number, ev: PositionEval) => void;
  } = {}
): Promise<PositionEval[]> {
  const results = new Array<PositionEval>(tasks.length);
  const workerCount = Math.min(getRecommendedWorkerCount(), Math.max(1, tasks.length));
  const workers: PoolWorker[] = [];

  for (let i = 0; i < workerCount; i++) {
    workers.push(new PoolWorker());
  }

  let cursor = 0;

  const runWorker = async (w: PoolWorker) => {
    while (cursor < tasks.length) {
      if (options.signal?.aborted) throw new Error('Aborted');
      const task = tasks[cursor++];

      // Check local cache first
      const cached = stockfishService.getCachedAny(task.fen);
      if (cached && cached.depth >= depth && cached.lines.length >= task.multiPv) {
        results[task.index] = cached;
        options.onItemComplete?.(task.index, cached);
        continue;
      }

      // Try Lichess Cloud Eval for opening positions
      if (task.useCloud) {
        const cloud = await stockfishService.fetchCloudEval(task.fen, task.multiPv);
        if (options.signal?.aborted) throw new Error('Aborted');
        if (cloud && cloud.depth >= depth) {
          results[task.index] = cloud;
          options.onItemComplete?.(task.index, cloud);
          continue;
        }
      }

      const ev = await w.evaluate(task.fen, depth, task.multiPv, options.signal);
      results[task.index] = ev;
      options.onItemComplete?.(task.index, ev);
    }
  };

  try {
    await Promise.all(workers.map((w) => runWorker(w)));
    return results;
  } finally {
    // Terminate pool workers immediately after batch so RAM returns to baseline
    for (const w of workers) {
      w.terminate();
    }
  }
}
