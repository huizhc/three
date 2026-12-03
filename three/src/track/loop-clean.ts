// 教学参考：LOOPTHELOOP 的「非忠实」清爽实现。
//
// 与 loop.ts 的区别：这里不做 32 位 float 舍入、不用查表三角函数、删掉了
// 宽度 4 才有的 wiggle，只为把几何本身讲清楚。数学更准、更好读，但不再与
// 2004 年原版逐位一致，所以不要接进游戏（游戏用的是 loop.ts）。
//
// 本文件不被任何模块 import，仅作对照学习。

import type { Vec3 } from '../data/types';
import type { LoopPiece, LoopSample } from './loop';

const TAU = Math.PI * 2;
const LOOP_BASE_Z = 7; // 环底在前进方向的位置

export function buildLoopPiece(curveSource: number, widthCells: number): LoopPiece {
  const curveCount = Math.floor(curveSource * TAU); // 6·2π → 37 段
  const radius = curveCount / TAU;                  // ≈ 5.889
  const segmentCount = curveCount + 14;             // 7 入 + 圈 + 7 出
  const halfWidth = widthCells / 2;

  // 让入场左边缘 / 出场右边缘落在 ±4
  const leadCenter = halfWidth - 4;    // 宽 3 → −2.5
  const departCenter = 4 - halfWidth;  // 宽 3 → +2.5

  const samples: LoopSample[] = new Array(segmentCount);

  // 入场直道（贴地，z 0..6）
  for (let i = 0; i < 7; i += 1) {
    samples[i] = {
      position: { x: 0, y: 0, z: i },
      driftX: leadCenter,
      up: { x: 0, y: 1, z: 0 },
      tangent: { x: 0, y: 0, z: 1 },
      distance: 0,
    };
  }

  // 出场直道（贴地，z 7..13）
  for (let i = 0; i < 7; i += 1) {
    samples[curveCount + 7 + i] = {
      position: { x: 0, y: 0, z: i + 7 },
      driftX: departCenter,
      up: { x: 0, y: 1, z: 0 },
      tangent: { x: 0, y: 0, z: 1 },
      distance: 0,
    };
  }

  // 竖直圆圈
  for (let i = 0; i < curveCount; i += 1) {
    const t = i / curveCount;          // 0..1 进度
    const angle = t * TAU;             // 0..2π
    const sin = Math.sin(angle);
    const cos = Math.cos(angle);
    samples[i + 7] = {
      position: {
        x: 0,
        y: radius * (1 - cos),         // 0 → 2R → 0（一眼看出是圆）
        z: radius * sin + LOOP_BASE_Z, // 绕一圈回到环底
      },
      driftX: leadCenter + (departCenter - leadCenter) * t, // 线性漂移
      up: { x: 0, y: cos, z: -sin },   // 环顶朝下 → 倒立
      tangent: { x: 0, y: sin, z: cos },
      distance: 0,
    };
  }

  // 里程（弦长累加）：每个点记下离起点走了多远
  let distance = 0;
  for (let i = 1; i < segmentCount; i += 1) {
    const a = samples[i - 1].position;
    const b = samples[i].position;
    distance += Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
    samples[i].distance = distance;
  }

  // 带状网格：(segmentCount+1) 行 × (width+1) 列
  const rows = segmentCount + 1;
  const cols = widthCells + 1;
  const positions = new Float32Array(rows * cols * 3);
  const uvs = new Float32Array(rows * cols * 2);

  for (let r = 0; r < rows; r += 1) {
    let base: Vec3;
    if (r !== segmentCount) {
      const s = samples[r];
      base = { x: s.driftX, y: s.position.y, z: s.position.z };
    } else {
      // 最后一行从最后一个采样点往前多推 1 格
      const s = samples[segmentCount - 1];
      base = { x: s.driftX, y: s.position.y, z: s.position.z + 1 };
    }
    for (let c = 0; c < cols; c += 1) {
      const lateral = c - halfWidth; // 以带子中心为 0，左右各 halfWidth
      const vertex = r * cols + c;
      positions[vertex * 3] = base.x + lateral;
      positions[vertex * 3 + 1] = base.y;
      positions[vertex * 3 + 2] = base.z;
      uvs[vertex * 2] = c;
      uvs[vertex * 2 + 1] = r;
    }
  }

  const indices: number[] = [];
  for (let r = 0; r < segmentCount; r += 1) {
    for (let c = 0; c < widthCells; c += 1) {
      const i0 = r * cols + c;
      const i1 = r * cols + c + 1;
      const i2 = (r + 1) * cols + c + 1;
      const i3 = (r + 1) * cols + c;
      indices.push(i0, i2, i1, i0, i3, i2);
    }
  }

  return {
    samples,
    strip: { positions, uvs, indices },
    curveCount,
    radius,
    length: distance,
    width: widthCells,
    loopStart: samples[7].distance,
    loopEnd: samples[curveCount + 7].distance,
    center: { x: (leadCenter + departCenter) / 2, y: radius, z: LOOP_BASE_Z },
  };
}
