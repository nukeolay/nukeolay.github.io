// Distances are in texture pixels. Positive z points out from the wall.
function createCloth(width, height, fold, gravity) {
    const cols = 32, rows = 23, stride = cols + 1;
    const dx = width / cols, dy = height / rows;
    const points = [], links = [], triangles = [];
    function link(a, b, length, stiffness) {
        links.push({a, b, length, stiffness});
    }

    for (let j = 0; j <= rows; j++) {
        for (let i = 0; i <= cols; i++) {
            const u = i * dx, v = j * dy;
            // Keep the turned corner folded over the front when the grip releases.
            const flap = Math.max(0, u + v - (width + height - fold));
            const x = u - flap, y = v - flap, z = flap * 0.12;
            // The tug draws the loose side inward and out from the wall.
            const pull = (i / cols) ** 2 * (j / rows);
            const bulge = Math.sin(Math.PI * i / cols) ** 2;
            const hem = j / rows;
            const p = {
                u, v, x, y, z,
                lastX: x + pull * 13, lastY: y + pull * 13,
                lastZ: z - pull * 9 - bulge * hem * 8,
                drag: 0.997 - 0.085 * hem ** 2,
                peel: j === 0 ? 0.6 + 0.4 * i / cols : 0,
                release: j === 0 ? 0.44 * (1 - i / cols) : 0,
            };
            const k = points.length;
            points.push(p);
            if (i) link(p, points[k - 1], dx, 1);
            if (j) link(p, points[k - stride], dy, 1);
            if (i && j) {
                const left = points[k - 1], above = points[k - stride], diagonal = points[k - stride - 1];
                link(p, diagonal, Math.hypot(dx, dy), 0.65);
                link(left, above, Math.hypot(dx, dy), 0.65);
                triangles.push([diagonal, above, left], [p, left, above]);
            }
            // Weak two-step constraints resist tight creases like a thick wool pile.
            if (i > 1) link(p, points[k - 2], 2 * dx, 0.09);
            if (j > 1) link(p, points[k - 2 * stride], 2 * dy, 0.09);
        }
    }

    function step(time) {
        for (const p of points) {
            if (time >= p.release && !p.free) {
                // A ripple rolls down from the top as each attachment gives way.
                p.lastZ -= p.peel * 20;
                p.lastX += p.peel * 11;
            }
            p.free = time >= p.release;
            if (!p.free) continue;
            const {x, y, z} = p;
            p.x += (x - p.lastX) * 0.986;
            p.y += (y - p.lastY) * p.drag + gravity / 10000;
            p.z += (z - p.lastZ) * 0.985;
            p.lastX = x;
            p.lastY = y;
            p.lastZ = z;
        }
        // Relax stretch and shear after each fixed 10 ms gravity step.
        for (let pass = 0; pass < 6; pass++) {
            for (const {a, b, length, stiffness} of links) {
                const x = b.x - a.x, y = b.y - a.y, z = b.z - a.z;
                const distance = Math.sqrt(x*x + y*y + z*z);
                if (!distance || (!a.free && !b.free)) continue;
                const factor = stiffness * (1 - length / distance) / (a.free && b.free ? 2 : 1);
                if (a.free) { a.x += x * factor; a.y += y * factor; a.z += z * factor; }
                if (b.free) { b.x -= x * factor; b.y -= y * factor; b.z -= z * factor; }
            }
            for (const p of points) p.z = Math.max(0, p.z);
        }
    }
    return {points, triangles, step};
}

// Rasterize the folds with a depth buffer so the frontmost thread wins even
// when two parts of the rug cross. No WebGL context is required.
function clothRenderer(surface, texture, cloth, scale, offsetX) {
    const ctx = surface.getContext('2d');
    const {width: w, height: h} = surface;
    const {width, height} = texture;
    const source = texture.getContext('2d').getImageData(0, 0, width, height).data;
    const frame = ctx.createImageData(w, h);
    const pixels = frame.data;
    const depth = new Float32Array(w * h);

    function triangle([a, b, c]) {
        const bx = b.sx - a.sx, by = b.sy - a.sy;
        const cx = c.sx - a.sx, cy = c.sy - a.sy;
        const det = bx * cy - by * cx;
        if (Math.abs(det) < 0.001) return;
        const left = Math.max(0, Math.ceil(Math.min(a.sx, b.sx, c.sx)));
        const right = Math.min(w - 1, Math.floor(Math.max(a.sx, b.sx, c.sx)));
        const top = Math.max(0, Math.ceil(Math.min(a.sy, b.sy, c.sy)));
        const bottom = Math.min(h - 1, Math.floor(Math.max(a.sy, b.sy, c.sy)));
        const reversed = det < 0;
        for (let y = top; y <= bottom; y++) {
            for (let x = left; x <= right; x++) {
                const s = ((x - a.sx) * cy - (y - a.sy) * cx) / det;
                const t = ((y - a.sy) * bx - (x - a.sx) * by) / det;
                if (s < -1e-6 || t < -1e-6 || s + t > 1.000001) continue;
                const r = 1 - s - t, index = y * w + x;
                const z = a.z * r + b.z * s + c.z * t;
                if (z < depth[index]) continue;
                const u = Math.floor(a.u * r + b.u * s + c.u * t);
                const v = Math.floor(a.v * r + b.v * s + c.v * t);
                const src = (v * width + u) * 4;
                if (!source[src + 3]) continue;
                depth[index] = z;
                const dst = index * 4;
                const light = a.light * r + b.light * s + c.light * t;
                for (let channel = 0; channel < 3; channel++) {
                    const value = source[src + channel];
                    pixels[dst + channel] = light * (reversed ? value * 0.55 + 62 : value);
                }
                pixels[dst + 3] = source[src + 3];
            }
        }
    }

    return () => {
        for (const p of cloth.points) {
            const perspective = 1 + p.z / (width * 3);
            p.sx = offsetX + (width / 2 + (p.x - width / 2) * perspective) * scale;
            p.sy = (height / 2 + (p.y - height / 2) * perspective) * scale;
            p.light = p.faces = 0;
        }
        for (const face of cloth.triangles) {
            const [a, b, c] = face;
            const x = (b.y-a.y)*(c.z-a.z) - (b.z-a.z)*(c.y-a.y);
            const y = (b.z-a.z)*(c.x-a.x) - (b.x-a.x)*(c.z-a.z);
            const z = (b.x-a.x)*(c.y-a.y) - (b.y-a.y)*(c.x-a.x);
            const light = 0.48 + 0.52 * Math.abs(z + x * 0.36 + y * 0.55) / (Math.hypot(x,y,z) || 1);
            for (const p of face) { p.light += light; p.faces++; }
        }
        for (const p of cloth.points) p.light /= p.faces;
        pixels.fill(0);
        depth.fill(-Infinity);
        cloth.triangles.forEach(triangle);
        ctx.putImageData(frame, 0, 0);
    };
}

async function fallFromWall(weave, texture, fold) {
    const rect = weave.getBoundingClientRect();
    const surface = document.createElement('canvas');
    const scale = Math.min(1, rect.width * devicePixelRatio / texture.width);
    const unit = rect.width / texture.width;
    const margin = Math.min(rect.width * 0.35, rect.left);
    const distance = (innerHeight - rect.top) / unit;
    surface.width = Math.ceil((rect.width + 2 * margin) * scale / unit);
    surface.height = Math.ceil(distance * scale);
    surface.style.cssText = `position:fixed;pointer-events:none;left:${rect.left-margin}px;top:${rect.top}px;
        width:${rect.width+2*margin}px;height:${innerHeight-rect.top}px;filter:drop-shadow(3px 7px 5px #26150855)`;
    const cloth = createCloth(texture.width, texture.height, fold, 5.6 * distance);
    const draw = clothRenderer(surface, texture, cloth, scale, margin * scale / unit);
    weave.after(surface);
    weave.style.visibility = 'hidden';
    try {
        let tick = 0;
        const start = performance.now();
        while (tick < 160) {
            const now = await new Promise(requestAnimationFrame);
            const target = Math.min(160, Math.floor((now - start) / 10));
            while (tick < target) cloth.step(++tick / 100);
            if (cloth.points.every(p => p.y > distance)) break;
            draw();
        }
    } finally {
        surface.remove();
    }
}
