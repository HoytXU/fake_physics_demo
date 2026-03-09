import React, { useEffect, useMemo, useRef, useState } from 'react';

function createPlayer(spawn) {
  return {
    x: spawn.x,
    y: spawn.y,
    w: 26,
    h: 36,
    vx: 0,
    vy: 0,
    grounded: false,
    jumpsUsed: 0,
    wallTouch: false,
    wallDir: 0,
    alive: true,
  };
}

function rectsOverlap(a, b) {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function runSelfTests() {
  const tests = [
    {
      name: 'overlap: identical rectangles overlap',
      actual: rectsOverlap({ x: 0, y: 0, w: 10, h: 10 }, { x: 0, y: 0, w: 10, h: 10 }),
      expected: true,
    },
    {
      name: 'overlap: separated rectangles do not overlap',
      actual: rectsOverlap({ x: 0, y: 0, w: 10, h: 10 }, { x: 20, y: 20, w: 10, h: 10 }),
      expected: false,
    },
    {
      name: 'overlap: edge-touching rectangles do not count as overlap',
      actual: rectsOverlap({ x: 0, y: 0, w: 10, h: 10 }, { x: 10, y: 0, w: 10, h: 10 }),
      expected: false,
    },
    {
      name: 'clamp: limits values above max',
      actual: clamp(12, 0, 5) === 5,
      expected: true,
    },
    {
      name: 'clamp: keeps values inside range',
      actual: clamp(3, 0, 5) === 3,
      expected: true,
    },
  ];

  const failures = tests.filter((test) => test.actual !== test.expected);
  if (failures.length > 0) {
    throw new Error(`Self-tests failed: ${failures.map((test) => test.name).join(', ')}`);
  }
}

function RuleButton({ label, value, onClick, hint }) {
  return (
    <button
      onClick={onClick}
      className={`rounded-2xl px-4 py-3 text-left transition shadow-sm border ${
        value
          ? 'bg-green-500/20 border-green-400 text-green-100'
          : 'bg-white/5 border-white/10 text-slate-200 hover:bg-white/10'
      }`}
      title={hint}
    >
      <div className="text-sm font-semibold">{label}</div>
      <div className="text-xs opacity-75 mt-1">{value ? 'Enabled' : 'Disabled'}</div>
    </button>
  );
}

export default function PhysicsRuleIndieDemo() {
  const canvasRef = useRef(null);
  const keysRef = useRef({});
  const [tick, setTick] = useState(0);
  const [message, setMessage] = useState('Reach the green exit. Change the rules when stuck.');
  const [won, setWon] = useState(false);
  const [rules, setRules] = useState({
    doubleJump: false,
    airControl: false,
    lowGravity: false,
    noFallDamage: false,
    wallStick: false,
  });

  const world = useMemo(
    () => ({
      width: 960,
      height: 540,
      spawn: { x: 90, y: 440 },
      exit: { x: 860, y: 60, w: 42, h: 42 },
      platforms: [
        { x: 0, y: 500, w: 960, h: 40, type: 'ground' },
        { x: 0, y: 0, w: 20, h: 540, type: 'wall' },
        { x: 940, y: 0, w: 20, h: 540, type: 'wall' },
        { x: 130, y: 430, w: 120, h: 18, type: 'platform' },
        { x: 320, y: 365, w: 110, h: 18, type: 'platform' },
        { x: 480, y: 300, w: 90, h: 18, type: 'platform' },
        { x: 640, y: 245, w: 90, h: 18, type: 'platform' },
        { x: 780, y: 185, w: 90, h: 18, type: 'platform' },
        { x: 580, y: 340, w: 22, h: 160, type: 'wall' },
        { x: 720, y: 280, w: 22, h: 220, type: 'wall' },
        { x: 780, y: 110, w: 120, h: 18, type: 'platform' },
        { x: 420, y: 470, w: 90, h: 30, type: 'hazard' },
      ],
      hints: [
        { x: 48, y: 88, text: 'A / D move   Space jump   R reset' },
        { x: 110, y: 400, text: 'This jump feels almost fair.' },
        { x: 300, y: 335, text: 'Modern games forgive a lot.' },
        { x: 536, y: 270, text: 'Air steering is suspicious.' },
        { x: 735, y: 154, text: 'Double jump is openly impossible.' },
        { x: 575, y: 225, text: 'Wall stick is also a lie.' },
        { x: 800, y: 80, text: 'Exit' },
      ],
    }),
    [],
  );

  const playerRef = useRef(createPlayer(world.spawn));

  const resetPlayer = () => {
    playerRef.current = createPlayer(world.spawn);
    setWon(false);
    setMessage('Reach the green exit. Change the rules when stuck.');
    setTick((value) => value + 1);
  };

  useEffect(() => {
    runSelfTests();
  }, []);

  useEffect(() => {
    const down = (event) => {
      keysRef.current[event.key.toLowerCase()] = true;
      if (event.key === ' ') event.preventDefault();
      if (event.key.toLowerCase() === 'r') resetPlayer();
    };

    const up = (event) => {
      keysRef.current[event.key.toLowerCase()] = false;
    };

    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
    };
  }, []);

  useEffect(() => {
    let animation = 0;
    const ctx = canvasRef.current?.getContext('2d');
    if (!ctx) return;

    let last = performance.now();
    let jumpLatch = false;

    const step = (now) => {
      const dt = Math.min(0.022, (now - last) / 1000);
      last = now;
      const player = playerRef.current;
      const keys = keysRef.current;

      if (!won) {
        const gravity = rules.lowGravity ? 900 : 1600;
        const moveAccelGround = 1800;
        const moveAccelAir = rules.airControl ? 1100 : 180;
        const maxSpeed = 260;
        const friction = player.grounded ? 0.82 : 0.98;

        let move = 0;
        if (keys.a || keys.arrowleft) move -= 1;
        if (keys.d || keys.arrowright) move += 1;

        const accel = player.grounded ? moveAccelGround : moveAccelAir;
        player.vx += move * accel * dt;
        if (move === 0 && player.grounded) {
          player.vx *= Math.pow(friction, dt * 60);
        }
        player.vx = clamp(player.vx, -maxSpeed, maxSpeed);

        player.wallTouch = false;
        player.wallDir = 0;

        const jumpPressed = Boolean(keys[' ']);
        if (jumpPressed && !jumpLatch) {
          const canGroundJump = player.grounded;
          const canDoubleJump = rules.doubleJump && !player.grounded && player.jumpsUsed < 1;
          const canWallJump = rules.wallStick && player.wallTouch;

          if (canGroundJump) {
            player.vy = rules.lowGravity ? -500 : -620;
            player.grounded = false;
          } else if (canWallJump) {
            player.vy = -560;
            player.vx = -player.wallDir * 260;
          } else if (canDoubleJump) {
            player.vy = -520;
            player.jumpsUsed += 1;
          }
        }
        jumpLatch = jumpPressed;

        player.vy += gravity * dt;
        player.x += player.vx * dt;

        for (const platform of world.platforms) {
          if (platform.type === 'hazard') continue;
          if (!rectsOverlap(player, platform)) continue;

          if (player.vx > 0) {
            player.x = platform.x - player.w;
            player.vx = 0;
            player.wallTouch = true;
            player.wallDir = 1;
          } else if (player.vx < 0) {
            player.x = platform.x + platform.w;
            player.vx = 0;
            player.wallTouch = true;
            player.wallDir = -1;
          }
        }

        player.y += player.vy * dt;
        player.grounded = false;

        for (const platform of world.platforms) {
          if (!rectsOverlap(player, platform)) continue;

          if (platform.type === 'hazard') {
            if (!rules.noFallDamage && player.vy > 700) {
              setMessage('Too much fall damage. Try bending the rules.');
              resetPlayer();
              animation = requestAnimationFrame(step);
              return;
            }
            continue;
          }

          const prevBottom = player.y + player.h - player.vy * dt;
          const prevTop = player.y - player.vy * dt;
          const prevRight = player.x + player.w - player.vx * dt;
          const prevLeft = player.x - player.vx * dt;

          if (prevBottom <= platform.y + 2 && player.vy >= 0) {
            player.y = platform.y - player.h;
            player.vy = 0;
            player.grounded = true;
            player.jumpsUsed = 0;
          } else if (prevTop >= platform.y + platform.h - 2 && player.vy < 0) {
            player.y = platform.y + platform.h;
            player.vy = 0;
          } else if (prevRight <= platform.x + 2 && player.vx > 0) {
            player.x = platform.x - player.w;
            player.vx = 0;
            player.wallTouch = true;
            player.wallDir = 1;
          } else if (prevLeft >= platform.x + platform.w - 2 && player.vx < 0) {
            player.x = platform.x + platform.w;
            player.vx = 0;
            player.wallTouch = true;
            player.wallDir = -1;
          }
        }

        if (rules.wallStick && player.wallTouch && !player.grounded && player.vy > 90) {
          player.vy = 90;
        }

        if (player.y > world.height + 80) {
          setMessage('The world rejected you. Reset.');
          resetPlayer();
          animation = requestAnimationFrame(step);
          return;
        }

        if (rectsOverlap(player, world.exit)) {
          setWon(true);
          setMessage('You escaped by editing reality.');
        }
      }

      ctx.clearRect(0, 0, world.width, world.height);
      ctx.fillStyle = '#0b1020';
      ctx.fillRect(0, 0, world.width, world.height);

      ctx.strokeStyle = 'rgba(255,255,255,0.05)';
      for (let x = 0; x <= world.width; x += 40) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, world.height);
        ctx.stroke();
      }
      for (let y = 0; y <= world.height; y += 40) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(world.width, y);
        ctx.stroke();
      }

      for (const platform of world.platforms) {
        if (platform.type === 'hazard') {
          ctx.fillStyle = '#7f1d1d';
        } else if (platform.type === 'wall') {
          ctx.fillStyle = '#334155';
        } else {
          ctx.fillStyle = '#475569';
        }
        ctx.fillRect(platform.x, platform.y, platform.w, platform.h);
      }

      ctx.fillStyle = '#22c55e';
      ctx.fillRect(world.exit.x, world.exit.y, world.exit.w, world.exit.h);
      ctx.strokeStyle = 'rgba(255,255,255,0.65)';
      ctx.strokeRect(world.exit.x, world.exit.y, world.exit.w, world.exit.h);

      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.font = '14px sans-serif';
      for (const hint of world.hints) {
        ctx.fillText(hint.text, hint.x, hint.y);
      }

      const drawPlayer = playerRef.current;
      ctx.fillStyle = won ? '#22c55e' : '#f8fafc';
      ctx.fillRect(drawPlayer.x, drawPlayer.y, drawPlayer.w, drawPlayer.h);
      ctx.fillStyle = '#0b1020';
      ctx.fillRect(drawPlayer.x + 5, drawPlayer.y + 8, 4, 4);
      ctx.fillRect(drawPlayer.x + 17, drawPlayer.y + 8, 4, 4);

      animation = requestAnimationFrame(step);
    };

    animation = requestAnimationFrame(step);
    return () => cancelAnimationFrame(animation);
  }, [rules, world, won, tick]);

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 p-6">
      <div className="max-w-6xl mx-auto grid lg:grid-cols-[300px_1fr] gap-6">
        <div className="space-y-4">
          <div className="rounded-3xl bg-white/5 border border-white/10 p-5 shadow-2xl">
            <h1 className="text-2xl font-semibold">Physics Rule Demo</h1>
            <p className="mt-3 text-sm leading-6 text-slate-300">
              A small prototype for the idea: modern platformers quietly bend physics, and here the player is allowed to do it on purpose.
            </p>
            <div className="mt-4 rounded-2xl bg-black/20 p-3 text-sm text-slate-200">{message}</div>
          </div>

          <div className="rounded-3xl bg-white/5 border border-white/10 p-5 shadow-2xl">
            <div className="text-sm font-semibold mb-3">Reality controls</div>
            <div className="grid gap-3">
              <RuleButton
                label="Double Jump"
                value={rules.doubleJump}
                hint="Gain one extra jump in mid-air."
                onClick={() => setRules((current) => ({ ...current, doubleJump: !current.doubleJump }))}
              />
              <RuleButton
                label="Air Control"
                value={rules.airControl}
                hint="Steer much more strongly while airborne."
                onClick={() => setRules((current) => ({ ...current, airControl: !current.airControl }))}
              />
              <RuleButton
                label="Low Gravity"
                value={rules.lowGravity}
                hint="Reduce gravity and jump more softly."
                onClick={() => setRules((current) => ({ ...current, lowGravity: !current.lowGravity }))}
              />
              <RuleButton
                label="No Fall Damage"
                value={rules.noFallDamage}
                hint="Survive hard landings on the cracked floor."
                onClick={() => setRules((current) => ({ ...current, noFallDamage: !current.noFallDamage }))}
              />
              <RuleButton
                label="Wall Stick"
                value={rules.wallStick}
                hint="Slide slowly on walls and wall-jump."
                onClick={() => setRules((current) => ({ ...current, wallStick: !current.wallStick }))}
              />
            </div>
            <button
              onClick={resetPlayer}
              className="mt-4 w-full rounded-2xl bg-slate-200 text-slate-900 px-4 py-3 font-medium hover:bg-white transition"
            >
              Reset player
            </button>
          </div>

          <div className="rounded-3xl bg-white/5 border border-white/10 p-5 shadow-2xl text-sm leading-6 text-slate-300">
            <div className="font-semibold text-slate-100 mb-2">What this shows</div>
            <p>
              The point is not accurate simulation. The point is that many familiar game conveniences can become explicit tools. In a fuller game, each rule would make one route easier and another route stranger.
            </p>
          </div>
        </div>

        <div className="rounded-3xl bg-white/5 border border-white/10 p-4 shadow-2xl overflow-hidden">
          <canvas
            ref={canvasRef}
            width={world.width}
            height={world.height}
            className="w-full h-auto rounded-2xl bg-slate-900"
          />
        </div>
      </div>
    </div>
  );
}
