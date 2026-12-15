import type { WeatherSettings } from './atmosphere';

export interface BallMotion {
  x: number;
  y: number;
  z: number;

  vx: number;
  vy: number;
  vz: number;

  spin: number;
}

export function integrateBallMotion(
  ball: BallMotion,
  dt: number,
  simTime: number,
  weather: WeatherSettings
): void {
  const speed = Math.hypot(ball.vx, ball.vy);

  const airborne = ball.z > 0.012 || ball.vz > 0;

  const drag = airborne
    ? 0.009 * speed
    : (0.014 * speed + 2.4 / (speed + 0.01))
      * weather.groundDrag;

  const curve = ball.spin * 0.036;

  const wind = airborne
    ? weather.wind * Math.sin(simTime * 0.23)
    : 0;

  const ax =
    -ball.vx * drag
    - ball.vy * curve
    + wind;

  const ay =
    -ball.vy * drag
    + ball.vx * curve
    + wind * 0.45;

  ball.vx += ax * dt;
  ball.vy += ay * dt;

  ball.spin *= Math.exp(
    -dt * (airborne ? 0.42 : 1.8)
  );

  if (speed < 0.12 && !airborne) {
    ball.vx = 0;
    ball.vy = 0;
  }

  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;

  ball.vz -= 9.81 * dt;
  ball.z += ball.vz * dt;

  if (ball.z < 0) {
    ball.z = 0;

    if (ball.vz < -0.85) {
      ball.vz *= -0.49;
      ball.vx *= 0.92;
      ball.vy *= 0.92;
    } else {
      ball.vz = 0;
    }
  }
}

export function copyMotion(
  ball: BallMotion
): BallMotion {
  return {
    x: ball.x,
    y: ball.y,
    z: ball.z,
    vx: ball.vx,
    vy: ball.vy,
    vz: ball.vz,
    spin: ball.spin,
  };
}
