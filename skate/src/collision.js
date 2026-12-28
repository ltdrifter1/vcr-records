/* Static triangle soup in a flat XZ grid, packed into typed arrays so a whole coastline fits.
   One-sided rays only: enough for a skater, a camera and the light bake. A surface with `off` set is not there. */

export class CollisionWorld {
  constructor(minX, minZ, maxX, maxZ, cell = 2) {
    this.minX = minX;
    this.minZ = minZ;
    this.cell = cell;
    this.nx = Math.ceil((maxX - minX) / cell);
    this.nz = Math.ceil((maxZ - minZ) / cell);
    this.raw = [];
    this.surfs = [];
  }

  addTri(a, b, c, surf) {
    const e1x = b.x - a.x, e1y = b.y - a.y, e1z = b.z - a.z;
    const e2x = c.x - a.x, e2y = c.y - a.y, e2z = c.z - a.z;
    let nx = e1y * e2z - e1z * e2y;
    let ny = e1z * e2x - e1x * e2z;
    let nz = e1x * e2y - e1y * e2x;
    const l = Math.hypot(nx, ny, nz);
    if (l < 1e-9) return;
    nx /= l; ny /= l; nz /= l;
    this.raw.push(a.x, a.y, a.z, e1x, e1y, e1z, e2x, e2y, e2z, nx, ny, nz);
    this.surfs.push(surf);
  }

  build() {
    this.d = new Float32Array(this.raw);
    this.raw = null;
    const n = this.surfs.length, d = this.d, N = this.nx * this.nz;
    /* Two passes: count what each cell holds, then fill one flat list in triangle order. */
    const start = new Uint32Array(N + 1), box = new Int32Array(n * 4);
    for (let i = 0; i < n; i++) {
      const o = i * 12, x0 = d[o], x1 = x0 + d[o + 3], x2 = x0 + d[o + 6], z0 = d[o + 2], z1 = z0 + d[o + 5], z2 = z0 + d[o + 8];
      const ax = this.cx(Math.min(x0, x1, x2) - 0.01), bx = this.cx(Math.max(x0, x1, x2) + 0.01);
      const az = this.cz(Math.min(z0, z1, z2) - 0.01), bz = this.cz(Math.max(z0, z1, z2) + 0.01);
      box.set([ax, bx, az, bz], i * 4);
      for (let z = az; z <= bz; z++) for (let x = ax; x <= bx; x++) start[z * this.nx + x + 1]++;
    }
    for (let i = 0; i < N; i++) start[i + 1] += start[i];
    const at = start.slice(0, N), list = new Uint32Array(start[N]);
    for (let i = 0; i < n; i++) {
      const [ax, bx, az, bz] = box.subarray(i * 4, i * 4 + 4);
      for (let z = az; z <= bz; z++) for (let x = ax; x <= bx; x++) list[at[z * this.nx + x]++] = i;
    }
    this.start = start;
    this.list = list;
    this.hit = { t: 0, x: 0, y: 0, z: 0, nx: 0, ny: 0, nz: 0, surf: null };
    return this;
  }

  cx(x) { return Math.max(0, Math.min(this.nx - 1, Math.floor((x - this.minX) / this.cell))); }
  cz(z) { return Math.max(0, Math.min(this.nz - 1, Math.floor((z - this.minZ) / this.cell))); }

  /* Direction must be unit length. Returns the shared hit record or null: copy what you need before the next call. */
  ray(ox, oy, oz, dx, dy, dz, maxT, any = false) {
    const c = this.cell;
    let ix = this.cx(ox), iz = this.cz(oz);
    const sx = dx > 0 ? 1 : -1, sz = dz > 0 ? 1 : -1;
    const adx = Math.abs(dx), adz = Math.abs(dz);
    let tx = adx < 1e-9 ? Infinity : ((this.minX + (ix + (dx > 0 ? 1 : 0)) * c) - ox) / dx;
    let tz = adz < 1e-9 ? Infinity : ((this.minZ + (iz + (dz > 0 ? 1 : 0)) * c) - oz) / dz;
    const dtx = adx < 1e-9 ? Infinity : c / adx;
    const dtz = adz < 1e-9 ? Infinity : c / adz;
    const d = this.d, start = this.start, list = this.list, surfs = this.surfs;
    let best = maxT, bi = -1;
    for (;;) {
      const cell = iz * this.nx + ix;
      for (let k = start[cell], end = start[cell + 1]; k < end; k++) {
        const o = list[k] * 12;
        const nd = dx * d[o + 9] + dy * d[o + 10] + dz * d[o + 11];
        if (nd > -1e-6) continue;
        const e1x = d[o + 3], e1y = d[o + 4], e1z = d[o + 5];
        const e2x = d[o + 6], e2y = d[o + 7], e2z = d[o + 8];
        const px = dy * e2z - dz * e2y, py = dz * e2x - dx * e2z, pz = dx * e2y - dy * e2x;
        const det = e1x * px + e1y * py + e1z * pz;
        if (det < 1e-10) continue;
        const qx0 = ox - d[o], qy0 = oy - d[o + 1], qz0 = oz - d[o + 2];
        const u = qx0 * px + qy0 * py + qz0 * pz;
        if (u < -1e-5 * det || u > det * 1.00001) continue;
        const qx = qy0 * e1z - qz0 * e1y, qy = qz0 * e1x - qx0 * e1z, qz = qx0 * e1y - qy0 * e1x;
        const v = dx * qx + dy * qy + dz * qz;
        if (v < -1e-5 * det || u + v > det * 1.00001) continue;
        const t = (e2x * qx + e2y * qy + e2z * qz) / det;
        if (t >= 0 && t < best && !surfs[list[k]].off) {
          best = t;
          bi = o;
          if (any) return this.hit;
        }
      }
      const edge = Math.min(tx, tz);
      if (edge > best) break;
      if (tx < tz) { ix += sx; tx += dtx; if (ix < 0 || ix >= this.nx) break; }
      else { iz += sz; tz += dtz; if (iz < 0 || iz >= this.nz) break; }
    }
    if (bi < 0) return null;
    const h = this.hit;
    h.t = best;
    h.x = ox + dx * best; h.y = oy + dy * best; h.z = oz + dz * best;
    h.nx = d[bi + 9]; h.ny = d[bi + 10]; h.nz = d[bi + 11];
    h.surf = this.surfs[bi / 12];
    return h;
  }
}
