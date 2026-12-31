"use client";

import { useEffect, useRef, useState } from "react";
import { KEYS, readString, writeString } from "@/lib/storage";

const W = 640;
const H = 360;
const TARGET_KILLS = 8;

const pad5 = (n: number) => String(Math.max(0, Math.floor(n))).padStart(5, "0");

interface TodayArcadeProps {
  onSkipToHub: () => void;
  hiScore: number;
  onHighScore: (next: number) => void;
  autoStart?: boolean;
}

interface GameState {
  px: number;
  py: number;
  cd: number;
  inv: number;
  score: number;
  kills: number;
  lives: number;
  spawnT: number;
  waveT: number;
  shake: number;
  bullets: { x: number; y: number; vy: number }[];
  ebullets: { x: number; y: number; vy: number }[];
  enemies: { x: number; y: number; vx: number; vy: number; sc: number }[];
  pickups: { x: number; y: number; vy: number; kind: string }[];
  parts: { x: number; y: number; vx: number; vy: number; life: number; c: string; sz: number }[];
  ended: boolean;
}

export function TodayArcade({ onSkipToHub, hiScore, onHighScore, autoStart = false }: TodayArcadeProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stRef = useRef<GameState | null>(null);
  const keysRef = useRef({ left: false, right: false, fire: false });
  const runningRef = useRef(false);
  const rafRef = useRef(0);
  const audioRef = useRef<AudioContext | null>(null);
  const sfxRef = useRef(true);
  const hiRef = useRef(hiScore);

  const [sfxOn, setSfxOn] = useState(true);
  const [phase, setPhase] = useState<"start" | "playing" | "end">("start");
  const [score, setScore] = useState(0);
  const [kills, setKills] = useState(0);
  const [lives, setLives] = useState(3);
  const [endInfo, setEndInfo] = useState({ won: true, msg: "" });

  hiRef.current = hiScore;
  sfxRef.current = sfxOn;

  const ensureAudio = () => {
    if (!sfxRef.current) return null;
    if (!audioRef.current) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AC) audioRef.current = new AC();
    }
    if (audioRef.current && audioRef.current.state === "suspended") {
      audioRef.current.resume().catch(() => {});
    }
    return audioRef.current;
  };

  const beep = (f: number, d: number, t: OscillatorType = "square", v = 0.05, end: number | null = null) => {
    const c = ensureAudio();
    if (!c) return;
    const o = c.createOscillator();
    const g = c.createGain();
    const now = c.currentTime;
    o.type = t;
    o.frequency.setValueAtTime(f, now);
    if (end !== null) o.frequency.exponentialRampToValueAtTime(Math.max(40, end), now + d);
    g.gain.setValueAtTime(v, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + d);
    o.connect(g);
    g.connect(c.destination);
    o.start(now);
    o.stop(now + d);
  };

  const fanfare = (won: boolean) => {
    if (won) [523, 659, 784, 1046].forEach((f, i) => window.setTimeout(() => beep(f, 0.14, "square", 0.06), i * 90));
    else [300, 220, 140].forEach((f, i) => window.setTimeout(() => beep(f, 0.18, "sawtooth", 0.05), i * 110));
  };

  const syncHud = (s: GameState) => {
    setScore(s.score);
    setKills(s.kills);
    setLives(s.lives);
    if (s.score > hiRef.current) {
      hiRef.current = s.score;
      onHighScore(s.score);
      writeString(KEYS.ARCADE_HI, String(s.score));
    }
  };

  const drawBackdrop = (ctx: CanvasRenderingContext2D, t: number, stars: { x: number; y: number; s: number; c: string; sp: number }[]) => {
    ctx.fillStyle = "#060618";
    ctx.fillRect(0, 0, W, H);
    ctx.save();
    for (let i = 0; i < 2; i++) {
      const bx = i === 0 ? 80 : W - 80;
      const ang = Math.sin(t * 0.018 + i * 2.2) * 0.52;
      ctx.beginPath();
      ctx.moveTo(bx, H - 30);
      ctx.lineTo(bx + Math.sin(ang - 0.14) * 380, 0);
      ctx.lineTo(bx + Math.sin(ang + 0.14) * 380, 0);
      ctx.closePath();
      ctx.fillStyle = i === 0 ? "rgba(56,217,232,0.06)" : "rgba(249,248,113,0.05)";
      ctx.fill();
    }
    ctx.restore();
    stars.forEach((s) => {
      ctx.fillStyle = s.c;
      ctx.fillRect(s.x, (s.y + t * s.sp) % (H - 70), s.s, s.s);
    });
    ctx.fillStyle = "#101032";
    [
      [0, 290, 72, 70],
      [18, 266, 36, 24],
      [110, 308, 90, 52],
      [225, 296, 60, 64],
      [340, 304, 110, 56],
      [470, 294, 70, 66],
      [565, 270, 38, 90],
      [550, 292, 90, 68]
    ].forEach(([x, y, w, h]) => ctx.fillRect(x, y, w, h));
    ctx.fillStyle = "#f9f871";
    [30, 42, 578, 590].forEach((wx) => ctx.fillRect(wx, 276, 4, 8));
    ctx.fillStyle = "#38d9e8";
    ctx.fillRect(0, H - 26, W, 3);
    ctx.fillStyle = "#14143e";
    ctx.fillRect(0, H - 23, W, 23);
    ctx.fillStyle = "rgba(108,255,108,0.28)";
    ctx.font = '12px "Press Start 2P", monospace';
    ctx.textAlign = "center";
    ctx.fillText("SECTOR · SERVER 248", W / 2, H - 7);
  };

  const drawPlayer = (ctx: CanvasRenderingContext2D, x: number, y: number, blink: boolean) => {
    if (blink) return;
    ctx.fillStyle = "#38d9e8";
    ctx.fillRect(x - 18, y - 6, 36, 12);
    ctx.fillRect(x - 10, y - 14, 20, 8);
    ctx.fillStyle = "#f9f871";
    ctx.fillRect(x - 4, y - 20, 8, 8);
    ctx.fillStyle = "#ff4da6";
    ctx.fillRect(x - 16, y + 6, 8, 4);
    ctx.fillRect(x + 8, y + 6, 8, 4);
  };

  const drawDrone = (ctx: CanvasRenderingContext2D, e: { x: number; y: number }) => {
    const x = Math.round(e.x);
    const y = Math.round(e.y);
    ctx.fillStyle = "#ff4da6";
    ctx.fillRect(x - 16, y - 10, 32, 16);
    ctx.fillRect(x - 20, y - 4, 4, 10);
    ctx.fillRect(x + 16, y - 4, 4, 10);
    ctx.fillStyle = "#f9f871";
    ctx.fillRect(x - 9, y - 5, 6, 5);
    ctx.fillRect(x + 3, y - 5, 6, 5);
    ctx.fillStyle = "#38d9e8";
    ctx.fillRect(x - 6, y + 6, 4, 5);
    ctx.fillRect(x + 2, y + 6, 4, 5);
  };

  const drawPickup = (ctx: CanvasRenderingContext2D, p: { x: number; y: number; kind: string }) => {
    const x = Math.round(p.x);
    const y = Math.round(p.y);
    if (p.kind === "dia") {
      ctx.fillStyle = "#38d9e8";
      ctx.beginPath();
      ctx.moveTo(x, y - 9);
      ctx.lineTo(x + 9, y);
      ctx.lineTo(x, y + 9);
      ctx.lineTo(x - 9, y);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = "#fff";
      ctx.fillRect(x - 2, y - 4, 3, 3);
    } else if (p.kind === "core") {
      ctx.fillStyle = "#f9f871";
      ctx.fillRect(x - 8, y - 8, 16, 16);
      ctx.fillStyle = "#ff7a29";
      ctx.fillRect(x - 4, y - 4, 8, 8);
    } else {
      ctx.fillStyle = "#51cf66";
      ctx.fillRect(x - 7, y - 7, 14, 14);
      ctx.fillStyle = "#09091c";
      ctx.fillRect(x - 2, y - 2, 4, 4);
    }
  };

  const starsRef = useRef(
    Array.from({ length: 48 }, (_, i) => ({
      x: (i * 137) % W,
      y: (i * 73) % (H - 90),
      s: i % 3 === 0 ? 2 : 1,
      c: ["#fff", "#38d9e8", "#f9f871"][i % 3],
      sp: 0.15 + (i % 4) * 0.08
    }))
  );

  const boom = (s: GameState, x: number, y: number, col: string, n = 12) => {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 1 + Math.random() * 3.4;
      s.parts.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 18 + Math.random() * 14, c: col, sz: 3 + Math.random() * 3 });
    }
  };

  const finishGame = (won: boolean, s: GameState) => {
    s.ended = true;
    runningRef.current = false;
    window.cancelAnimationFrame(rafRef.current);
    fanfare(won);
    setEndInfo({
      won,
      msg: won
        ? `Score ${s.score} · ${TARGET_KILLS} drones cleared. Server 248 Dashboard unlocked!`
        : `Score ${s.score} · ${s.kills}/${TARGET_KILLS} drones cleared. Enter the Server 248 Hub anytime!`
    });
    setPhase("end");
    syncHud(s);
  };

  const startGame = () => {
    ensureAudio();
    const s: GameState = {
      px: W / 2,
      py: H - 44,
      cd: 0,
      inv: 0,
      score: 0,
      kills: 0,
      lives: 3,
      spawnT: 24,
      waveT: 0,
      shake: 0,
      bullets: [],
      ebullets: [],
      enemies: [],
      pickups: [],
      parts: [],
      ended: false
    };
    stRef.current = s;
    syncHud(s);
    setPhase("playing");
    runningRef.current = true;
    window.cancelAnimationFrame(rafRef.current);

    const tick = () => {
      const cv = canvasRef.current;
      const ctx = cv?.getContext("2d");
      const cur = stRef.current;
      if (!runningRef.current || !cur || !ctx) return;

      cur.waveT++;
      if (keysRef.current.left) cur.px -= 5.4;
      if (keysRef.current.right) cur.px += 5.4;
      cur.px = Math.max(26, Math.min(W - 26, cur.px));
      if (cur.cd > 0) cur.cd--;
      if (cur.inv > 0) cur.inv--;
      if (keysRef.current.fire && cur.cd <= 0) {
        cur.bullets.push({ x: cur.px, y: cur.py - 22, vy: -8.6 });
        cur.cd = 11;
        beep(740, 0.065, "square", 0.04, 260);
      }
      if (cur.kills + cur.enemies.length < TARGET_KILLS) {
        cur.spawnT--;
        if (cur.spawnT <= 0) {
          cur.enemies.push({
            x: 56 + Math.random() * (W - 112),
            y: -18,
            vx: (Math.random() < 0.5 ? -1 : 1) * (1.4 + Math.random() * 1.2),
            vy: 0.62 + Math.random() * 0.38,
            sc: 45 + Math.floor(Math.random() * 55)
          });
          cur.spawnT = 42 + Math.floor(Math.random() * 28);
        }
      }
      const hitPlayer = () => {
        if (cur.inv > 0) return;
        cur.lives--;
        cur.inv = 65;
        cur.shake = 9;
        boom(cur, cur.px, cur.py, "#38d9e8", 14);
        beep(160, 0.2, "sawtooth", 0.07, 50);
        syncHud(cur);
        if (cur.lives <= 0) finishGame(false, cur);
      };
      for (let i = cur.bullets.length - 1; i >= 0; i--) {
        cur.bullets[i].y += cur.bullets[i].vy;
        if (cur.bullets[i].y < -10) cur.bullets.splice(i, 1);
      }
      for (let i = cur.ebullets.length - 1; i >= 0; i--) {
        const b = cur.ebullets[i];
        b.y += b.vy;
        if (b.y > H + 10) {
          cur.ebullets.splice(i, 1);
          continue;
        }
        if (cur.inv <= 0 && Math.abs(b.x - cur.px) < 18 && Math.abs(b.y - cur.py) < 14) {
          cur.ebullets.splice(i, 1);
          hitPlayer();
        }
      }
      for (let i = cur.enemies.length - 1; i >= 0; i--) {
        const e = cur.enemies[i];
        e.x += e.vx;
        e.y += e.vy;
        if (e.x < 28 || e.x > W - 28) e.vx *= -1;
        e.sc--;
        if (e.sc <= 0 && e.y > 30 && e.y < H - 100) {
          cur.ebullets.push({ x: e.x, y: e.y + 12, vy: 3.2 });
          e.sc = 85 + Math.floor(Math.random() * 65);
        }
        let dead = false;
        for (let j = cur.bullets.length - 1; j >= 0; j--) {
          if (Math.abs(cur.bullets[j].x - e.x) < 21 && Math.abs(cur.bullets[j].y - e.y) < 15) {
            cur.bullets.splice(j, 1);
            dead = true;
            break;
          }
        }
        if (dead) {
          cur.kills++;
          cur.score += 100;
          cur.shake = 5;
          boom(cur, e.x, e.y, "#ff4da6", 14);
          boom(cur, e.x, e.y, "#f9f871", 6);
          beep(240, 0.12, "sawtooth", 0.05, 65);
          if (Math.random() < 0.65) {
            cur.pickups.push({ x: e.x, y: e.y, vy: 2.2, kind: ["dia", "core", "shard"][Math.floor(Math.random() * 3)] });
          }
          cur.enemies.splice(i, 1);
          syncHud(cur);
          if (cur.kills >= TARGET_KILLS) {
            finishGame(true, cur);
            return;
          }
          continue;
        }
        if (e.y > H - 38) {
          cur.enemies.splice(i, 1);
          boom(cur, e.x, H - 36, "#ff6b6b", 12);
          hitPlayer();
          if (cur.ended) return;
        }
      }
      for (let i = cur.pickups.length - 1; i >= 0; i--) {
        const p = cur.pickups[i];
        p.y += p.vy;
        if (Math.abs(p.x - cur.px) < 26 && Math.abs(p.y - cur.py) < 20) {
          cur.score += p.kind === "dia" ? 75 : 50;
          boom(cur, p.x, p.y, "#51cf66", 8);
          beep(880, 0.09, "triangle", 0.06, 1220);
          cur.pickups.splice(i, 1);
          syncHud(cur);
          continue;
        }
        if (p.y > H + 12) cur.pickups.splice(i, 1);
      }
      for (let i = cur.parts.length - 1; i >= 0; i--) {
        const p = cur.parts[i];
        p.x += p.vx;
        p.y += p.vy;
        p.life--;
        if (p.life <= 0) cur.parts.splice(i, 1);
      }
      ctx.save();
      if (cur.shake > 0) {
        ctx.translate((Math.random() - 0.5) * cur.shake, (Math.random() - 0.5) * cur.shake);
        cur.shake = Math.max(0, cur.shake - 0.6);
      }
      drawBackdrop(ctx, cur.waveT, starsRef.current);
      cur.pickups.forEach((p) => drawPickup(ctx, p));
      cur.enemies.forEach((e) => drawDrone(ctx, e));
      ctx.fillStyle = "#f9f871";
      cur.bullets.forEach((b) => ctx.fillRect(b.x - 2, b.y - 8, 4, 14));
      ctx.fillStyle = "#ff6b6b";
      cur.ebullets.forEach((b) => ctx.fillRect(b.x - 3, b.y - 3, 6, 10));
      drawPlayer(ctx, cur.px, cur.py, cur.inv > 0 && Math.floor(cur.inv / 4) % 2 === 0);
      cur.parts.forEach((p) => {
        ctx.fillStyle = p.c;
        ctx.globalAlpha = Math.max(0, p.life / 28);
        ctx.fillRect(p.x, p.y, p.sz, p.sz);
      });
      ctx.globalAlpha = 1;
      ctx.restore();
      rafRef.current = window.requestAnimationFrame(tick);
    };
    rafRef.current = window.requestAnimationFrame(tick);
  };

  useEffect(() => {
    document.body.classList.add("mode-arcade");
    const cv = canvasRef.current;
    const ctx = cv?.getContext("2d");
    if (ctx) {
      drawBackdrop(ctx, 20, starsRef.current);
      drawPlayer(ctx, W / 2, H - 44, false);
      drawDrone(ctx, { x: 180, y: 95 });
      drawDrone(ctx, { x: 320, y: 76 });
      drawDrone(ctx, { x: 460, y: 95 });
      drawPickup(ctx, { x: 250, y: 160, kind: "dia" });
      drawPickup(ctx, { x: 390, y: 178, kind: "core" });
    }
    const savedHi = parseInt(readString(KEYS.ARCADE_HI, "0"), 10) || 0;
    if (savedHi > hiRef.current) onHighScore(savedHi);
    if (autoStart) startGame();

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onSkipToHub();
        return;
      }
      if (e.key === "Enter" && !runningRef.current) {
        if (phase === "start") startGame();
        else onSkipToHub();
        return;
      }
      if (["ArrowLeft", "ArrowRight", "ArrowUp", " ", "a", "A", "d", "D", "w", "W"].includes(e.key) && runningRef.current) {
        e.preventDefault();
      }
      if (e.key === "ArrowLeft" || e.key === "a" || e.key === "A") keysRef.current.left = true;
      if (e.key === "ArrowRight" || e.key === "d" || e.key === "D") keysRef.current.right = true;
      if (e.key === " " || e.key === "ArrowUp" || e.key === "w" || e.key === "W") keysRef.current.fire = true;
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === "ArrowLeft" || e.key === "a" || e.key === "A") keysRef.current.left = false;
      if (e.key === "ArrowRight" || e.key === "d" || e.key === "D") keysRef.current.right = false;
      if (e.key === " " || e.key === "ArrowUp" || e.key === "w" || e.key === "W") keysRef.current.fire = false;
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    return () => {
      document.body.classList.remove("mode-arcade");
      runningRef.current = false;
      window.cancelAnimationFrame(rafRef.current);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const draggingRef = useRef(false);
  const movePointer = (clientX: number) => {
    const cv = canvasRef.current;
    const s = stRef.current;
    if (!cv || !s || !runningRef.current) return;
    const r = cv.getBoundingClientRect();
    s.px = Math.max(26, Math.min(W - 26, ((clientX - r.left) / r.width) * W));
  };

  return (
    <main className="arc-wrap">
      <div className="arc-hud px">
        <span>
          1UP <span className="s248">SERVER 248</span>
        </span>
        <span className="hi">HI {pad5(hiScore)}</span>
        <div className="hud-right">
          <button
            className="mini-btn"
            type="button"
            aria-pressed={sfxOn}
            onClick={() => {
              const next = !sfxOn;
              setSfxOn(next);
              sfxRef.current = next;
              if (next) beep(660, 0.07, "square", 0.04);
            }}
          >
            {sfxOn ? "SFX ON" : "SFX OFF"}
          </button>
          <button className="mini-btn skip" type="button" onClick={onSkipToHub}>
            SKIP ▶
          </button>
        </div>
      </div>

      <div className="cabinet">
        <div className="cab-top">
          <span className="cab-title px">WARDEN DEFENDER · S248</span>
          <span className="cab-sub px">CLEAR {TARGET_KILLS} DRONES TO ENTER DASHBOARD</span>
        </div>
        <div className="screen-box">
          <canvas
            ref={canvasRef}
            id="game"
            width={W}
            height={H}
            onPointerDown={(e) => {
              if (!runningRef.current) return;
              draggingRef.current = true;
              keysRef.current.fire = true;
              movePointer(e.clientX);
            }}
            onPointerMove={(e) => {
              if (draggingRef.current) movePointer(e.clientX);
            }}
            onPointerUp={() => {
              draggingRef.current = false;
              keysRef.current.fire = false;
            }}
            onPointerCancel={() => {
              draggingRef.current = false;
              keysRef.current.fire = false;
            }}
          />
          {phase === "start" && (
            <div className="overlay">
              <h2 className="px">
                LANDS OF JAIL
                <br />
                SERVER 248
              </h2>
              <p>
                Defend the wall! Blast {TARGET_KILLS} rogue drones &amp; grab bonus Cores/Diamonds before entering your
                Server 248 Command Dashboard.
              </p>
              <div style={{ display: "flex", gap: 12, flexWrap: "wrap", justifyContent: "center" }}>
                <button className="coin-btn px" type="button" onClick={startGame}>
                  PRESS START
                </button>
                <button className="mini-btn skip" type="button" style={{ padding: "12px 14px", fontSize: ".6rem" }} onClick={onSkipToHub}>
                  SKIP TO HUB ▶
                </button>
              </div>
              <p style={{ fontSize: "1.02rem", color: "var(--cyan)" }}>← → / A D move · SPACE fire · Or drag / tap below</p>
            </div>
          )}
          {phase === "end" && (
            <div className="overlay">
              <h2 className="px" style={{ color: endInfo.won ? "#f9f871" : "#ff6b6b" }}>
                {endInfo.won ? "STAGE CLEAR!" : "WALL BREACHED!"}
              </h2>
              <p>{endInfo.msg}</p>
              <div style={{ display: "flex", gap: 12, flexWrap: "wrap", justifyContent: "center" }}>
                <button className="coin-btn px" type="button" onClick={onSkipToHub}>
                  ENTER S248 HUB
                </button>
                <button className="coin-btn alt px" type="button" onClick={startGame}>
                  PLAY AGAIN
                </button>
              </div>
            </div>
          )}
        </div>
        <div className="stat-strip px">
          <span>
            SCORE <b>{pad5(score)}</b>
          </span>
          <span>
            DRONES <b>{kills}/{TARGET_KILLS}</b>
          </span>
          <span>
            LIVES <b>{lives > 0 ? "♥".repeat(lives) : "✕"}</b>
          </span>
          <span>
            BEST <b>{pad5(hiScore)}</b>
          </span>
        </div>
        <div className="touch-pad">
          <button
            className="tbtn"
            type="button"
            onPointerDown={(e) => {
              e.preventDefault();
              keysRef.current.left = true;
            }}
            onPointerUp={() => (keysRef.current.left = false)}
            onPointerLeave={() => (keysRef.current.left = false)}
          >
            ◄ LEFT
          </button>
          <button
            className="tbtn fire"
            type="button"
            onPointerDown={(e) => {
              e.preventDefault();
              ensureAudio();
              keysRef.current.fire = true;
            }}
            onPointerUp={() => (keysRef.current.fire = false)}
            onPointerLeave={() => (keysRef.current.fire = false)}
          >
            ● FIRE
          </button>
          <button
            className="tbtn"
            type="button"
            onPointerDown={(e) => {
              e.preventDefault();
              keysRef.current.right = true;
            }}
            onPointerUp={() => (keysRef.current.right = false)}
            onPointerLeave={() => (keysRef.current.right = false)}
          >
            RIGHT ►
          </button>
        </div>
        <div className="game-foot">
          <span>Keyboard: ← → / A D move · SPACE shoot · ESC skip</span>
          <button className="mini-btn skip" type="button" onClick={onSkipToHub}>
            Skip intro ▶
          </button>
        </div>
      </div>
    </main>
  );
}
