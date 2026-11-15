// 画面に出す文面の整形。@minecraft/server に依存しないので Node でも試せる。

const TICKS_PER_HOUR = 1000;
// 時刻 0 tick は朝 6:00 にあたる。
const HOUR_AT_TICK_ZERO = 6;

/**
 * @param {number} timeOfDay world.getTimeOfDay() の値（0 以上 24000 未満の tick）
 * @returns {string} 例: "06:00"
 */
export function formatTime(timeOfDay) {
  const hour = (Math.floor(timeOfDay / TICKS_PER_HOUR) + HOUR_AT_TICK_ZERO) % 24;
  const minute = Math.floor(((timeOfDay % TICKS_PER_HOUR) * 60) / TICKS_PER_HOUR);
  return `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
}

/**
 * @param {number} timeOfDay world.getTimeOfDay() の値
 * @param {{x: number, y: number, z: number}} location プレイヤーの位置（足元）
 * @param {number} yaw player.getRotation().y（度）
 * @returns {string} 例: "06:00  123, 64, -45  Facing E (+X)"（時刻、X, Y, Z、向いている方角）
 */
export function formatHud(timeOfDay, location, yaw) {
  // ゲームの座標表示と同じく、小数は切り捨てる（負の値は小さいほうへ）。
  const x = Math.floor(location.x);
  const y = Math.floor(location.y);
  const z = Math.floor(location.z);
  return `${formatTime(timeOfDay)}  ${x}, ${y}, ${z}  Facing ${formatFacing(yaw)}`;
}

// 統合版のヨー（度）: 0 = 南（+Z）、90 = 西（-X）、180 = 北（-Z）、-90 = 東（+X）。
// 0 度から 90 度ずつ回った順に並べる。
const FACINGS = ["S (+Z)", "W (-X)", "N (-Z)", "E (+X)"];

/**
 * @param {number} yaw player.getRotation().y（度。-180 から 180）
 * @returns {string} 例: "E (+X)"
 */
export function formatFacing(yaw) {
  const index = ((Math.round(yaw / 90) % 4) + 4) % 4;
  return FACINGS[index];
}

/**
 * 鉱石が、プレイヤーの向きから見てどちら側にあるか。
 *
 * @param {number} dx 鉱石の X - プレイヤーの X
 * @param {number} dy 鉱石の Y - プレイヤーの Y
 * @param {number} dz 鉱石の Z - プレイヤーの Z
 * @param {number} yaw player.getRotation().y（度）
 * @returns {string} 例: "front 8  left 5  down 3"。0 の向きは出さない
 */
export function formatRelative(dx, dy, dz, yaw) {
  const rad = (yaw * Math.PI) / 180;
  // 前の向き。ヨー 0 で (0, +1)（南）、90 で (-1, 0)（西）。
  const fx = -Math.sin(rad);
  const fz = Math.cos(rad);
  // 右の向き。南を向くと右手は西、東を向くと右手は南。
  const rx = -fz;
  const rz = fx;
  const forward = Math.round(dx * fx + dz * fz);
  const right = Math.round(dx * rx + dz * rz);
  const parts = [];
  if (forward > 0) parts.push(`front ${forward}`);
  if (forward < 0) parts.push(`back ${-forward}`);
  if (right > 0) parts.push(`right ${right}`);
  if (right < 0) parts.push(`left ${-right}`);
  if (dy > 0) parts.push(`up ${dy}`);
  if (dy < 0) parts.push(`down ${-dy}`);
  return parts.length > 0 ? parts.join("  ") : "here";
}

/**
 * 鉱石 1 種類ぶんの行を作る。
 *
 * @param {string} label 鉱石の名前（例: "Diamond"）
 * @param {{x: number, y: number, z: number} | undefined} orePosition 鉱石のブロックの座標。無ければ undefined
 * @param {{x: number, y: number, z: number}} location プレイヤーの位置（足元）
 * @param {number} yaw player.getRotation().y（度）
 * @returns {string} 例: "Diamond  -18, -60, 39  14m  front 8  left 5  down 3"。無いときは "Diamond  --"
 */
export function formatOreLine(label, orePosition, location, yaw) {
  if (!orePosition) return `${label}  --`;
  const dx = orePosition.x - Math.floor(location.x);
  const dy = orePosition.y - Math.floor(location.y);
  const dz = orePosition.z - Math.floor(location.z);
  const distance = Math.round(Math.sqrt(dx * dx + dy * dy + dz * dz));
  const relative = formatRelative(dx, dy, dz, yaw);
  return `${label}  ${orePosition.x}, ${orePosition.y}, ${orePosition.z}  ${distance}m  ${relative}`;
}
