/* The entrance sculpture: thousands of points that gather out of scatter
   into the buildings he loves, hold, then drift into the next — Galata
   Bridge (gull, strollers, fishermen), the CN Tower over the lake with
   boats working below, Lund Cathedral with its cyclists
   and circling birds, Kärnan through the gateway, the Dom with its
   cyclists, Collemaggio with a frisbee arcing over the lawn, the Porte
   de Darwin with its skaters.

   Between buildings the points become a globe and travel to the next city,
   in the order the places were lived in.

   No library. Each particle spring-follows its target; shapes change by
   retargeting particles one by one over a staggered window, so the swarm
   streams between shapes instead of jumping. A light trigonometric wander
   keeps the cloud breathing while it holds.

   The section only appears once the data has loaded, so with JavaScript
   off (or a failed fetch) the page simply has no sculpture. */
(function () {
    'use strict';

    var host = document.querySelector('.sculpt-stage');
    if (!host || !window.requestAnimationFrame || !window.fetch) return;

    var reduced = window.matchMedia &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    var SPREAD = 1100;        // ms over which particles peel off, one by one
    /* the page's own inks: --ink majority, --accent saddle, --muted depth,
       a rare touch of --wine — so the sculpture prints in the site's palette.
       Read from CSS rather than fixed here, so the dark palette carries the
       sculpture with it; the literals are the light values, used only if the
       custom properties cannot be resolved. */
    var COLORS = readInks();

    /* CSS swaps the palette the instant the OS theme flips; re-read so the
       sculpture does not stay in the outgoing one */
    if (window.matchMedia) {
        var scheme = window.matchMedia('(prefers-color-scheme: dark)');
        var onScheme = function () { COLORS = readInks(); };
        if (scheme.addEventListener) scheme.addEventListener('change', onScheme);
        else if (scheme.addListener) scheme.addListener(onScheme);
    }

    function readInks() {
        var fallback = ['31,26,21', '139,69,19', '122,111,100', '107,34,51'];
        var css;
        try { css = getComputedStyle(document.documentElement); } catch (e) { css = null; }
        return fallback.map(function (lit, i) {
            var v = css && css.getPropertyValue('--sculpt-' + (i + 1)).trim();
            return 'rgba(' + (v || lit) + ',';
        });
    }
    /* a whisper of tinted air behind each scene, all in one warm family.
       A scene may carry its own as "t"; this table covers the first six,
       drawn before scenes carried one. */
    var TINTS = [[196,176,150], [190,178,158], [198,170,148],
                 [192,178,156], [200,184,158], [194,172,150]];

    function tintOf(si) {
        return data.shapes[si].t || TINTS[si] || TINTS[0];
    }

    var canvas = document.createElement('canvas');
    var ctx = canvas.getContext('2d');
    if (!ctx) return;

    var cap = document.createElement('p');
    cap.className = 'sculpt-cap';
    cap.innerHTML = '<b></b><i></i>';

    var data = null, K = 0;
    var px, py, tx, ty;                 // positions and targets
    var hue, size, alpha, kspr, wobA, wobB, switchAt;
    var seqPos = 0, shape = 0, phaseStart = 0, stepStart = 0, morphing = false;
    var tintFrom = null, tintTo = null, tintT0 = 0;
    var W = 0, H = 0, dpr = 1, sx = 1, sy = 1, ox = 0, oy = 0;
    var mouseX = -1e4, mouseY = -1e4;
    var running = true;

    var sizeScale = 1;

    /* ------------------------------------------------------ the journey
       Between two buildings the dust falls into a globe, flies to the next
       city along the great circle, and rises there as the next building.

       modes — hold: a building stands · fall: particles peel off onto the
       globe over the city just left · fly: the camera follows the route ·
       rise: particles peel off the globe into the new building.

       Each particle has a role on the globe: 0 land · 1 the route · 2 the
       cities · 3 the rim, which keeps the sphere readable over open water.
       CITY is keyed by scene index in sculpt.json: lon, lat, name, year.
       A new scene needs a line here. Land comes from images/globe.json,
       built by tools/globe_points.py. */
    var CITY = {0:[28.98,41.01,'Istanbul','2014'], 6:[-79.38,43.65,'Toronto','2019'],
                1:[13.19,55.70,'Lund','2021'], 2:[12.69,56.05,'Helsingborg',''],
                3:[5.12,52.09,'Utrecht','2022'], 4:[13.40,42.35,"L'Aquila",'2023'],
                5:[-0.58,44.84,'Bordeaux','2026']};
    var TILT = 0.80, DIST = 3.4, D2R = Math.PI / 180;
    var GLOBE = null;                               // land points, [lon, lat]
    var gv, role, grp, onG, vis, sceneTop = 0, sceneBot = 1e9;
    var mode = 'hold', from = 0, flyT0 = 0, flyD = 1, hopA = 0, yaw = 0;
    var cA, cB;                                     // unit vectors of the hop

    function vec(lon, lat) {
        lon *= D2R; lat *= D2R;
        return [Math.cos(lat) * Math.sin(lon), Math.sin(lat), Math.cos(lat) * Math.cos(lon)];
    }
    function slerp(a, b, u, w) {
        if (w < 1e-4) return a;
        var p = Math.sin((1 - u) * w) / Math.sin(w), q = Math.sin(u * w) / Math.sin(w);
        return [a[0]*p + b[0]*q, a[1]*p + b[1]*q, a[2]*p + b[2]*q];
    }
    function ease(u) { return u < .5 ? 4*u*u*u : 1 - Math.pow(-2*u + 2, 3) / 2; }

    function setupGlobe() {
        gv = new Float32Array(K * 3); role = new Uint8Array(K); grp = new Float32Array(K);
        onG = new Uint8Array(K); vis = new Float32Array(K).fill(1);
        var ids = Object.keys(CITY), r = 0, m = 0;
        for (var i = 0; i < K; i++) {
            if (hue[i] === 1 && r < 300) { role[i] = 1; grp[i] = r++ / 299; }
            else if (hue[i] === 2 && m < 190) { role[i] = 3; grp[i] = (4 + 172 * (m++) / 189) * D2R; }
            else if (hue[i] === 3 && Math.random() < .22) role[i] = 2;
        }
    }

    /* the dust that is not needed elsewhere draws the land this hop crosses:
       mostly Europe for a hop within it, both shores for the ocean */
    function dealLand() {
        var ids = Object.keys(CITY), n = [0, 0, 0], c2 = 0;
        var ocean = hopA > .6;
        for (var i = 0; i < K; i++) {
            var v;
            if (role[i] === 1 || role[i] === 3) continue;
            if (role[i] === 2) {
                var c = CITY[ids[c2++ % 7]], a = Math.random() * 6.28, q = Math.sqrt(Math.random()) * .4;
                v = vec(c[0] + Math.cos(a) * q * 1.4, c[1] + Math.sin(a) * q);
            } else {
                var h = ((i * 40503) >>> 3) % 100;
                var P = ocean ? (h < 48 ? 0 : h < 82 ? 2 : 1) : (h < 78 ? 0 : 1);
                var L = GLOBE[P][n[P]++ % GLOBE[P].length];
                v = vec(L[0], L[1]);
            }
            gv[i*3] = v[0]; gv[i*3+1] = v[1]; gv[i*3+2] = v[2];
        }
    }

    /* camera: over the traveller, looking north across the curve */
    var M = {};
    function camera(u) {
        var c = slerp(cA, cB, ease(u), hopA);
        var lon = Math.atan2(c[0], c[2]) + yaw, lat = Math.asin(c[1]);
        M.sl = Math.sin(lon); M.cl = Math.cos(lon); M.sp = Math.sin(lat); M.cp = Math.cos(lat);
        var sceneH = data.h * sy, base = Math.min(W * .62, sceneH * 1.9);
        var wide = Math.min(base, .40 * Math.min(W, sceneH * 2.6) / Math.max(.2, hopA));
        M.R = base + (wide - base) * Math.pow(Math.sin(Math.PI * Math.min(1, Math.max(0, ease(u)))), .8);
        M.cx = W / 2; M.cy = oy + sceneH * .60;
        M.st = Math.sin(TILT); M.ct = Math.cos(TILT);
        M.k0 = M.st * M.R * DIST / (DIST - M.ct);
    }
    var out = [0, 0, 0];
    function project(x, y, z) {
        var x1 = x * M.cl - z * M.sl, z1 = x * M.sl + z * M.cl;
        var y1 = y * M.cp - z1 * M.sp, z2 = y * M.sp + z1 * M.cp;
        var yy = y1 * M.ct + z2 * M.st, zz = z2 * M.ct - y1 * M.st;
        var s = M.R * DIST / (DIST - zz);
        out[0] = M.cx + x1 * s; out[1] = M.cy - (yy * s - M.k0);
        // the far side is hidden; the rim thins out, and so does anything
        // that would climb into the name above
        var v = Math.min(1, Math.max(0, (zz - .27) / .22));
        v *= Math.min(1, Math.max(0, (out[1] - sceneTop) / (H * .05)));
        // and around the caption
        if (out[0] > W * .7) v *= Math.min(1, Math.max(0, (sceneBot - out[1]) / (H * .04)));
        out[2] = v;
    }
    function globeTarget(i, u) {
        if (role[i] === 1) {
            var h = Math.min(grp[i], ease(u)), p = slerp(cA, cB, h, hopA);
            var lift = 1 + Math.sin(Math.PI * h) * Math.min(.16, hopA * .22);
            project(p[0] * lift, p[1] * lift, p[2] * lift);
            out[2] = Math.max(out[2], .01) * (grp[i] <= ease(u) + .02 || i % 9 === 0 ? 1 : 0);
        } else if (role[i] === 3) {
            // the rim of the sphere, so it stays a globe over open water
            var rr = Math.sqrt(1 - 1 / (DIST * DIST)), zz = 1 / DIST, s = M.R * DIST / (DIST - zz);
            out[0] = M.cx + Math.cos(grp[i]) * rr * s;
            out[1] = M.cy - (Math.sin(grp[i]) * rr * s - M.k0);
            out[2] = .55 * Math.min(1, Math.max(0, (out[1] - sceneTop) / (H * .05)));
        } else project(gv[i*3], gv[i*3+1], gv[i*3+2]);
    }

    function fit() {
        // measure with CSS back in charge, so a rotation can shrink the hero
        var header = host.closest('header');
        if (header) header.style.minHeight = '';
        var hc = document.querySelector('.header-content');
        var textBottom = 0;
        if (hc) {
            var hr = hc.getBoundingClientRect(), sr = host.getBoundingClientRect();
            textBottom = Math.max(0, hr.bottom - sr.top) + 16;
        }
        // on phones the stacked header can swallow the hero: grow the hero
        // until the scene keeps a real strip of its own below the text
        var minScene = Math.max(220, Math.min(400, window.innerHeight * 0.34));
        if (header && host.clientHeight - textBottom < minScene) {
            header.style.minHeight = Math.ceil(textBottom + minScene + 36) + 'px';
        }
        var w = host.clientWidth;
        var h = host.clientHeight || Math.round(w * 0.52);
        dpr = Math.min(window.devicePixelRatio || 1, 2);
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
        W = canvas.width; H = canvas.height;
        // the sculpture lives strictly below the name and nav: the measured
        // text bottom is the law, uncapped — the hero grew to honour it
        var topSafe = Math.max(H * 0.14, textBottom * dpr);
        // and strictly above the caption naming the place, same law
        var botSafe = H * 0.04;
        var cr = cap.getBoundingClientRect();
        if (cr.height) {
            botSafe = Math.max(botSafe,
                (host.getBoundingClientRect().bottom - cr.top + 12) * dpr);
        }
        var avail = Math.max(50, H - topSafe - botSafe);
        var s = Math.min(W * 0.97 / data.w, avail / data.h);
        sx = sy = s;
        ox = (W - data.w * s) / 2;
        oy = H - data.h * s - botSafe;
        sceneTop = topSafe; sceneBot = H - botSafe;
        sizeScale = Math.max(0.7, Math.min(2.2, s * 1.15));
    }

    function targetOf(i, si) {
        var p = data.shapes[si].p;
        return [p[i * 2] * sx + ox, p[i * 2 + 1] * sy + oy];
    }

    function setCaption(si) {
        cap.firstChild.textContent = data.shapes[si].n;
        cap.lastChild.textContent = data.shapes[si].c;
    }

    function begin() {
        K = data.k;
        px = new Float32Array(K); py = new Float32Array(K);
        tx = new Float32Array(K); ty = new Float32Array(K);
        hue = new Uint8Array(K); size = new Float32Array(K);
        alpha = new Float32Array(K); kspr = new Float32Array(K);
        wobA = new Float32Array(K); wobB = new Float32Array(K);
        switchAt = new Float32Array(K);

        shape = data.seq[0][0];
        setCaption(shape);          // fill the caption first: fit() measures it
        fit();
        for (var i = 0; i < K; i++) {
            // chaos: scattered over the whole stage, biased loosely centre
            px[i] = Math.random() * W;
            py[i] = Math.random() * H;
            var t = targetOf(i, shape);
            tx[i] = t[0]; ty[i] = t[1];
            var hr = ((i * 2654435761) >>> 16) % 100;
            hue[i] = hr < 56 ? 0 : (hr < 78 ? 1 : (hr < 90 ? 2 : 3));
            size[i] = (0.9 + Math.random() * 1.4) * dpr;
            alpha[i] = 0.55 + Math.random() * 0.35;
            kspr[i] = 0.045 + Math.random() * 0.05;
            wobA[i] = Math.random() * 6.28;
            wobB[i] = 0.4 + Math.random() * 0.8;
            switchAt[i] = 0;
        }
        setupGlobe();
        cap.classList.remove('off');
        phaseStart = stepStart = performance.now();
        tintFrom = tintTo = tintOf(shape);
        tintT0 = phaseStart;

        if (reduced) {                   // no motion: the first building, still
            for (var j = 0; j < K; j++) {
                px[j] = tx[j]; py[j] = ty[j];
            }
            draw(0);
            return;
        }
        requestAnimationFrame(tick);
    }

    function peel(now, span) {
        for (var i = 0; i < K; i++) switchAt[i] = now + ((i * 2654435761) >>> 8) % span;
        morphing = true;
        stepStart = now;
        cap.classList.add('off');
    }

    function scheduleMorph(now) {
        from = shape;
        seqPos = (seqPos + 1) % data.seq.length;
        shape = data.seq[seqPos][0];
        var a = CITY[from], b = CITY[shape];
        cA = vec(a[0], a[1]); cB = vec(b[0], b[1]);
        hopA = Math.acos(Math.min(1, cA[0]*cB[0] + cA[1]*cB[1] + cA[2]*cB[2]));
        // a neighbouring town is a walk, not a flight: morph straight across
        mode = GLOBE && hopA > .03 ? 'fall' : 'rise';
        if (mode === 'fall') dealLand();
        flyD = 1700 + 1500 * hopA;
        peel(now, mode === 'fall' ? 800 : SPREAD);
        tintFrom = tintTo || tintFrom;
        tintTo = tintOf(shape);
        tintT0 = now;
    }

    function tick(now) {
        if (!running) { requestAnimationFrame(tick); return; }
        var t = now / 1000;

        if (mode === 'hold' && now - phaseStart > Math.min(5200, data.seq[seqPos][1])) scheduleMorph(now);
        var u = 0;
        if (mode === 'fall' && now - stepStart > 1500) {
            mode = 'fly'; flyT0 = now;
            cap.firstChild.textContent = CITY[shape][2];
            // a second visit carries its own year in the loop
            cap.lastChild.textContent = data.seq[seqPos][2] || CITY[shape][3];
            cap.classList.remove('off');
        }
        if (mode === 'fly') {
            u = Math.min(1, (now - flyT0) / flyD);
            if (now - flyT0 > flyD + 450) { mode = 'rise'; peel(now, 900); }
        } else if (mode === 'rise') u = 1;
        if (mode !== 'hold' && cA) {
            var want = mouseX > 0 ? (mouseX / W - .5) * .16 : 0;
            yaw += (want - yaw) * .05;
            camera(u);
        }

        var done = true;
        /* actors: each group carries its own motion, computed once per frame.
           kinds — 0 the gull's loop · 1 sway on the wind · 2 stroll there
                   and back · 3 ride there and back · 4 the frisbee's arc.
           2 and 3 fold their path into a triangle wave: reaching the end,
           they turn and come back — no wrap, so nobody ever sprints. */
        var acts = (mode === 'fall' || mode === 'fly') ? [] : data.shapes[shape].a || [];
        var aox = [], aoy = [];
        for (var ai = 0; ai < acts.length; ai++) {
            var A = acts[ai], kind = A[2], sp = A[3], ph = A[4], rg = A[5];
            var ox_ = 0, oy_ = 0;
            if (kind === 0) {
                ox_ = Math.sin(t * 0.33 + ph) * W * 0.11;
                oy_ = Math.sin(t * 0.66 + ph * 2) * H * 0.09 - H * 0.02;
            } else if (kind === 1) {
                ox_ = Math.sin(t * 0.9 + ph) * W * 0.011;
                oy_ = Math.sin(t * 1.7 + ph) * H * 0.006
                    - Math.abs(Math.sin(t * 0.45 + ph)) * H * 0.005;
            } else if (kind === 4) {
                var u4 = Math.sin(t * sp + ph);
                ox_ = u4 * rg * W;
                oy_ = -(1 - u4 * u4) * H * 0.05;
            } else {
                var mult = kind === 3 ? 0.25 : 0.1;
                var span = rg * W;
                var u_ = (((t * sp * W * mult + ph * 113) % span) + span) % span;
                ox_ = (u_ < span / 2 ? u_ : span - u_) * 2 - span / 2;
                oy_ = kind === 2 ? Math.sin(t * 1.6 + ph) * H * 0.006 : 0;
            }
            aox.push(ox_); aoy.push(oy_);
        }
        for (var i = 0; i < K; i++) {
            if (morphing && switchAt[i] && now >= switchAt[i]) {
                if (mode === 'fall') onG[i] = 1;
                else {
                    var tt = targetOf(i, shape);
                    tx[i] = tt[0]; ty[i] = tt[1];
                    onG[i] = 0;
                }
                switchAt[i] = 0;
            }
            if (switchAt[i]) done = false;

            if (onG[i]) {
                globeTarget(i, u);
                var kk = mode === 'fly' ? .26 : kspr[i] * 1.5;
                px[i] += (out[0] - px[i]) * kk;
                py[i] += (out[1] - py[i]) * kk;
                vis[i] += (out[2] * (role[i] === 0 ? .8 : 1.15) - vis[i]) * .14;
                continue;
            }
            vis[i] += (1 - vis[i]) * .1;
            var gx = tx[i], gy = ty[i];
            for (var aj = 0; aj < acts.length; aj++) {
                if (i >= acts[aj][0] && i < acts[aj][1]) {
                    gx += aox[aj]; gy += aoy[aj];
                    var k_ = acts[aj][2];
                    if (k_ === 0) gy += Math.sin(t * 7 + i) * 0.6 * dpr;
                    else if (k_ === 1) {
                        gx += Math.sin(t * 2.3 + i * 1.3) * 1.2 * dpr;
                        gy += Math.cos(t * 2.9 + i) * 1.0 * dpr;
                    } else if (k_ === 3) gy += Math.sin(t * 10 + i) * 0.5 * dpr;
                    else if (k_ === 4) gy += Math.sin(t * 9 + i * 2) * 0.5 * dpr;
                    break;
                }
            }
            // the breathing wander, its amplitude itself breathing slowly
            var amp = (1 + 0.35 * Math.sin(t * 0.4 + wobA[i])) * 2.0 * dpr;
            gx += Math.sin(t * wobB[i] + wobA[i]) * amp;
            gy += Math.cos(t * wobB[i] * 0.83 + wobA[i] * 1.7) * amp;

            // pointer pushes the dust aside
            var dx = px[i] - mouseX, dy = py[i] - mouseY;
            var dd = dx * dx + dy * dy;
            var R = 70 * dpr;
            if (dd < R * R && dd > 1) {
                var f = (1 - Math.sqrt(dd) / R) * 6 * dpr;
                var inv = 1 / Math.sqrt(dd);
                gx += dx * inv * f * 12;
                gy += dy * inv * f * 12;
            }

            px[i] += (gx - px[i]) * kspr[i];
            py[i] += (gy - py[i]) * kspr[i];
        }

        if (morphing && done && mode !== 'rise') morphing = false;
        if (morphing && done) {
            morphing = false;
            mode = 'hold';
            phaseStart = now;
            setCaption(shape);
            cap.classList.remove('off');
        }

        draw(t);
        requestAnimationFrame(tick);
    }

    function draw(t) {
        ctx.clearRect(0, 0, W, H);
        var mixT = Math.min(1, (performance.now() - tintT0) / (SPREAD + 900));
        var a = tintFrom, b = tintTo;
        if (a || b) {
            var af = a ? 1 - mixT : 0, bf = b ? mixT : 0;
            var tot = af + bf;
            if (tot > 0.01) {
                var cr = ((a ? a[0] * af : 0) + (b ? b[0] * bf : 0)) / tot;
                var cg = ((a ? a[1] * af : 0) + (b ? b[1] * bf : 0)) / tot;
                var cb = ((a ? a[2] * af : 0) + (b ? b[2] * bf : 0)) / tot;
                var grad = ctx.createRadialGradient(W / 2, H * 0.78, H * 0.1,
                                                    W / 2, H * 0.78, H * 0.95);
                grad.addColorStop(0, 'rgba(' + (cr | 0) + ',' + (cg | 0) + ',' +
                                  (cb | 0) + ',' + (0.13 * tot).toFixed(3) + ')');
                grad.addColorStop(1, 'rgba(' + (cr | 0) + ',' + (cg | 0) + ',' +
                                  (cb | 0) + ',0)');
                ctx.fillStyle = grad;
                ctx.fillRect(0, 0, W, H);
            }
        }
        for (var c = 0; c < 4; c++) {
            ctx.fillStyle = COLORS[c] + '0.8)';
            ctx.beginPath();
            for (var i = c; i < K; i += 1) {
                if (hue[i] !== c) continue;
                if (vis[i] < .05) continue;
                var s = size[i] * sizeScale * vis[i];
                ctx.moveTo(px[i] + s, py[i]);
                ctx.arc(px[i], py[i], s, 0, 6.2832);
            }
            ctx.fill();
        }
    }

    // the land is a refinement: if it fails, buildings morph straight across
    if (!reduced) {
        fetch('images/globe.json?v=1')
            .then(function (r) { return r.json(); })
            .then(function (d) { GLOBE = d; })
            .catch(function () {});
    }

    fetch('images/sculpt.json?v=12')
        .then(function (r) { return r.json(); })
        .then(function (d) {
            data = d;
            host.appendChild(canvas);
            host.appendChild(cap);
            var header = host.closest('header');
            if (header) header.classList.add('sculpt-on');
            // measure only after the header has taken its hero height
            requestAnimationFrame(begin);

            if (reduced) {
                window.addEventListener('resize', function () {
                    fit();
                    for (var i = 0; i < K; i++) {
                        var at = targetOf(i, shape);
                        px[i] = at[0]; py[i] = at[1];
                    }
                    draw(0);
                });
                return;
            }
            window.addEventListener('resize', function () {
                var oldW = W, oldH = H;
                fit();
                var fx = W / oldW, fy = H / oldH;
                for (var i = 0; i < K; i++) {
                    px[i] *= fx; py[i] *= fy;
                    var tt = targetOf(i, shape);
                    tx[i] = tt[0]; ty[i] = tt[1];
                }
            });
            host.addEventListener('pointermove', function (e) {
                var r = canvas.getBoundingClientRect();
                mouseX = (e.clientX - r.left) * (W / r.width);
                mouseY = (e.clientY - r.top) * (H / r.height);
            });
            host.style.cursor = 'pointer';   // a click sets off early
            host.addEventListener('click', function () {
                if (mode === 'hold') scheduleMorph(performance.now());
            });
            host.addEventListener('pointerleave', function () {
                mouseX = mouseY = -1e4;
            });
            if ('IntersectionObserver' in window) {
                new IntersectionObserver(function (es) {
                    running = es[0].isIntersecting;
                }).observe(host);
            }
        })
        .catch(function () { /* no sculpture; the page stands on its own */ });
})();
