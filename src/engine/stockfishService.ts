import { Chess } from 'chess.js';
import type { EngineLine, PositionEval } from '../types/chess';

interface EngineJob {
  id: number;
  fen: string;
  depth: number;
  multiPv: number;
  onUpdate?: (ev: PositionEval) => void;
  resolve: (ev: PositionEval) => void;
  reject: (err: Error) => void;
}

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

class StockfishService {
  private worker: Worker | null = null;
  private ready = false;
  private initPromise: Promise<void> | null = null;

  // UCI synchronization barrier: never start a new search until previous stop is flushed by readyok
  private activeJob: EngineJob | null = null;
  private queuedJob: EngineJob | null = null;
  private awaitingReadyOk = false;
  private readyWatchdog: number | null = null;
  private nextJobId = 1;

  private lineMap = new Map<number, EngineLine>();
  private lastNodes = 0;
  private lastNps = 0;
  private jobStartTime = 0;
  private evalCache = new Map<string, PositionEval>();

  public async init(): Promise<void> {
    if (this.ready && this.worker) return;
    if (this.initPromise) return this.initPromise;

    this.initPromise = new Promise<void>((resolve, reject) => {
      try {
        const workerUrl = `${import.meta.env.BASE_URL}engine/stockfish-19-lite-single.js`;
        const worker = new Worker(workerUrl);
        this.worker = worker;

        const onInitMsg = (e: MessageEvent) => {
          const text = typeof e.data === 'string' ? e.data : String(e.data);
          if (text.includes('uciok')) {
            worker.postMessage('setoption name MultiPV value 3');
            worker.postMessage('setoption name Hash value 32');
            worker.postMessage('isready');
          } else if (text.includes('readyok')) {
            worker.removeEventListener('message', onInitMsg);
            worker.addEventListener('message', this.handleMessage);
            this.ready = true;
            resolve();
          }
        };

        worker.addEventListener('message', onInitMsg);
        worker.addEventListener('error', (err) => {
          this.initPromise = null;
          reject(new Error(`Stockfish worker error: ${err.message}`));
        });
        worker.postMessage('uci');
      } catch (err) {
        this.initPromise = null;
        reject(err instanceof Error ? err : new Error(String(err)));
      }
    });

    return this.initPromise;
  }

  private armReadyBarrier() {
    this.awaitingReadyOk = true;
    if (this.readyWatchdog !== null) window.clearTimeout(this.readyWatchdog);
    // Safety watchdog so rapid spam clicks can never stall the UCI readyok barrier
    this.readyWatchdog = window.setTimeout(() => {
      if (!this.awaitingReadyOk) return;
      this.awaitingReadyOk = false;
      this.readyWatchdog = null;
      if (this.queuedJob) {
        const next = this.queuedJob;
        this.queuedJob = null;
        this.startJobNow(next);
      }
    }, 1500);
  }

  private clearReadyBarrier() {
    this.awaitingReadyOk = false;
    if (this.readyWatchdog !== null) {
      window.clearTimeout(this.readyWatchdog);
      this.readyWatchdog = null;
    }
  }

  public getCachedAny(fen: string): PositionEval | null {
    let best: PositionEval | null = null;
    for (const ev of this.evalCache.values()) {
      if (ev.fen !== fen || ev.lines.length === 0) continue;
      if (
        !best ||
        ev.lines.length > best.lines.length ||
        (ev.lines.length === best.lines.length && ev.depth > best.depth)
      ) {
        best = ev;
      }
    }
    return best;
  }

  private startJobNow(job: EngineJob) {
    if (!this.worker) return;
    this.activeJob = job;
    this.lineMap.clear();
    this.lastNodes = 0;
    this.lastNps = 0;
    this.jobStartTime = performance.now();

    this.worker.postMessage(`setoption name MultiPV value ${job.multiPv}`);
    this.worker.postMessage(`position fen ${job.fen}`);
    this.worker.postMessage(`go depth ${job.depth}`);
  }

  private handleMessage = (e: MessageEvent) => {
    const line = typeof e.data === 'string' ? e.data : String(e.data);

    // Flush barrier: ignore stale info/bestmove from cancelled search until readyok arrives
    if (this.awaitingReadyOk) {
      if (line.includes('readyok')) {
        this.clearReadyBarrier();
        if (this.queuedJob) {
          const next = this.queuedJob;
          this.queuedJob = null;
          this.startJobNow(next);
        }
      }
      return;
    }

    const job = this.activeJob;
    if (!job) return;

    if (line.startsWith('info ') && line.includes(' score ') && line.includes(' pv ')) {
      const depthMatch = line.match(/\bdepth (\d+)/);
      const multipvMatch = line.match(/\bmultipv (\d+)/);
      const scoreMatch = line.match(/\bscore (cp|mate) (-?\d+)/);
      const nodesMatch = line.match(/\bnodes (\d+)/);
      const npsMatch = line.match(/\bnps (\d+)/);
      const pvMatch = line.match(/\bpv (.+)$/);

      if (!depthMatch || !scoreMatch || !pvMatch) return;

      const depth = parseInt(depthMatch[1], 10);
      const multipv = multipvMatch ? parseInt(multipvMatch[1], 10) : 1;
      const scoreType = scoreMatch[1];
      const rawScore = parseInt(scoreMatch[2], 10);
      if (nodesMatch) this.lastNodes = parseInt(nodesMatch[1], 10);
      if (npsMatch) this.lastNps = parseInt(npsMatch[1], 10);

      // Stockfish reports score from side-to-move perspective; normalize to White perspective
      const sideToMove = job.fen.split(' ')[1] === 'b' ? -1 : 1;
      let cp = 0;
      let mate: number | null = null;
      if (scoreType === 'cp') {
        cp = rawScore * sideToMove;
      } else {
        mate = rawScore * sideToMove;
        cp = mate > 0 ? 10000 - Math.abs(mate) * 10 : -10000 + Math.abs(mate) * 10;
      }

      const pvUci = pvMatch[1].trim().split(/\s+/);
      if (pvUci.length === 0) return;
      const pvSan = uciLineToSan(job.fen, pvUci);
      // Discard stale info lines from a previous FEN (illegal on job.fen)
      if (pvSan.length === 0) return;

      this.lineMap.set(multipv, {
        multipv,
        depth,
        cp,
        mate,
        pvUci,
        pvSan,
        bestMoveUci: pvUci[0],
        bestMoveSan: pvSan[0],
      });

      if (job.onUpdate && multipv <= 2 && depth >= 1) {
        job.onUpdate(this.buildSnapshot(job.fen));
      }
    } else if (line.startsWith('bestmove ')) {
      const bmParts = line.trim().split(/\s+/);
      const bmUci = bmParts[1];

      // Discard stale bestmove from a previous position if it is illegal on job.fen
      if (bmUci && bmUci !== '(none)' && bmUci.length >= 4) {
        const bmSan = uciLineToSan(job.fen, [bmUci]);
        if (bmSan.length === 0) {
          return;
        }
        if (this.lineMap.size === 0) {
          this.lineMap.set(1, {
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

      const snapshot = this.buildSnapshot(job.fen);
      const cacheKey = `${job.fen}|d${job.depth}|pv${job.multiPv}`;
      if (snapshot.lines.length > 0) {
        if (this.evalCache.size > 500) this.evalCache.clear();
        this.evalCache.set(cacheKey, snapshot);
      }

      const finished = this.activeJob;
      this.activeJob = null;
      finished?.resolve(snapshot);

      if (this.queuedJob) {
        const next = this.queuedJob;
        this.queuedJob = null;
        this.startJobNow(next);
      }
    }
  };

  private buildSnapshot(fen: string): PositionEval {
    const lines = Array.from(this.lineMap.values()).sort((a, b) => a.multipv - b.multipv);
    const top = lines[0];
    return {
      fen,
      depth: top?.depth ?? 0,
      nodes: this.lastNodes,
      nps: this.lastNps,
      cp: top?.cp ?? 0,
      mate: top?.mate ?? null,
      lines,
      source: 'stockfish',
      timeMs: Math.max(1, Math.round(performance.now() - this.jobStartTime)),
    };
  }

  public stop(): void {
    if (this.queuedJob) {
      this.queuedJob.reject(new Error('Cancelled'));
      this.queuedJob = null;
    }
    if (this.worker && this.activeJob) {
      const cancelled = this.activeJob;
      this.activeJob = null;
      this.armReadyBarrier();
      this.worker.postMessage('stop');
      this.worker.postMessage('isready');
      cancelled.reject(new Error('Cancelled'));
    }
  }

  public async fetchCloudEval(fen: string, multiPv = 3): Promise<PositionEval | null> {
    try {
      const url = `https://lichess.org/api/cloud-eval?fen=${encodeURIComponent(fen)}&multiPv=${multiPv}`;
      const res = await fetch(url);
      if (!res.ok) return null;
      const data = await res.json();
      if (!data?.pvs?.length) return null;

      const lines: EngineLine[] = [];
      for (let i = 0; i < data.pvs.length; i++) {
        const pv = data.pvs[i];
        const pvUci = String(pv.moves || '').trim().split(/\s+/).filter(Boolean);
        if (pvUci.length === 0) continue;
        const pvSan = uciLineToSan(fen, pvUci);
        let cp = 0;
        let mate: number | null = null;
        if (typeof pv.mate === 'number') {
          const m = pv.mate;
          mate = m;
          cp = m > 0 ? 10000 - Math.abs(m) * 10 : -10000 + Math.abs(m) * 10;
        } else if (typeof pv.cp === 'number') {
          cp = pv.cp;
        }
        lines.push({
          multipv: i + 1,
          depth: data.depth || 30,
          cp,
          mate,
          pvUci,
          pvSan,
          bestMoveUci: pvUci[0],
          bestMoveSan: pvSan[0] || pvUci[0],
        });
      }

      if (lines.length === 0) return null;
      return {
        fen,
        depth: data.depth || 30,
        nodes: data.knodes ? data.knodes * 1000 : undefined,
        cp: lines[0].cp,
        mate: lines[0].mate,
        lines,
        source: 'cloud',
        timeMs: 12,
      };
    } catch {
      return null;
    }
  }

  public async evaluate(
    fen: string,
    options: { depth?: number; multiPv?: number; useCloud?: boolean; onUpdate?: (ev: PositionEval) => void } = {}
  ): Promise<PositionEval> {
    const depth = options.depth ?? 16;
    const multiPv = options.multiPv ?? 3;
    const cacheKey = `${fen}|d${depth}|pv${multiPv}`;

    const cached = this.evalCache.get(cacheKey);
    if (cached) {
      options.onUpdate?.(cached);
      return cached;
    }

    const chess = new Chess(fen);
    if (chess.isGameOver()) {
      const isMate = chess.isCheckmate();
      const cp = isMate ? (chess.turn() === 'w' ? -10000 : 10000) : 0;
      const mate = isMate ? 0 : null;
      const terminal: PositionEval = {
        fen,
        depth: 0,
        cp,
        mate,
        lines: [],
        source: 'stockfish',
        timeMs: 1,
      };
      this.evalCache.set(cacheKey, terminal);
      options.onUpdate?.(terminal);
      return terminal;
    }

    if (options.useCloud) {
      const cloud = await this.fetchCloudEval(fen, multiPv);
      // Verify no newer job superseded while awaiting network
      if (cloud && cloud.depth >= depth) {
        this.evalCache.set(cacheKey, cloud);
        options.onUpdate?.(cloud);
        return cloud;
      }
    }

    await this.init();

    return new Promise<PositionEval>((resolve, reject) => {
      if (!this.worker) {
        reject(new Error('Stockfish worker not initialized'));
        return;
      }

      const job: EngineJob = {
        id: this.nextJobId++,
        fen,
        depth,
        multiPv,
        onUpdate: options.onUpdate,
        resolve,
        reject,
      };

      if (this.queuedJob) {
        this.queuedJob.reject(new Error('Superseded'));
        this.queuedJob = null;
      }

      if (this.activeJob) {
        const prev = this.activeJob;
        this.activeJob = null;
        this.queuedJob = job;
        this.armReadyBarrier();
        this.worker.postMessage('stop');
        this.worker.postMessage('isready');
        prev.reject(new Error('Superseded'));
      } else if (this.awaitingReadyOk) {
        this.queuedJob = job;
      } else {
        this.startJobNow(job);
      }
    });
  }
}

export const stockfishService = new StockfishService();
