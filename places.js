/* Places: puts the cities listed in the page on a dot map.

   The .place blocks in the HTML are the only source: each carries its
   position (data-x, data-y, in percent of the map) and the side its label
   sits on. tools/places_map.py draws the land and prints those positions.
   Toronto lies far west of the frame, so it is pinned to the edge and its
   label carries an arrow (data-off).

   The blocks run in the order of a first stay or talk, and the two arrows
   walk through them in that order. They also reach every city on a small
   screen, where neighbouring pins are too close to tap apart. */
(function () {
    'use strict';

    var root = document.querySelector('.places');
    if (!root) return;

    var list = root.querySelector('.places-list');
    var places = Array.prototype.slice.call(list.querySelectorAll('.place'));
    if (!places.length) return;

    function make(tag, cls, text) {
        var el = document.createElement(tag);
        if (cls) el.className = cls;
        if (text) el.textContent = text;
        return el;
    }

    var wrap = make('div');
    var map = make('div', 'places-map');
    map.appendChild(make('div', 'places-land'));

    var pins = places.map(function (place, i) {
        var pin = make('button', 'places-pin' + (place.hasAttribute('data-base') ? ' base' : ''));
        var name = place.querySelector('h3').firstChild.textContent.trim();
        pin.type = 'button';
        pin.style.left = place.dataset.x + '%';
        pin.style.top = place.dataset.y + '%';
        pin.dataset.label = place.dataset.label;
        if (place.hasAttribute('data-off')) pin.setAttribute('data-off', '');
        pin.setAttribute('aria-label', name);
        pin.appendChild(make('span', '', name));
        // a click from the keyboard has no position, so it names its own pin
        pin.addEventListener('click', function (e) {
            if (e.detail === 0) { e.stopPropagation(); show(i); }
        });
        map.appendChild(pin);
        return pin;
    });

    // a pointer picks the nearest pin, so close neighbours stay reachable
    map.addEventListener('click', function (e) {
        var label = e.target.closest('.places-pin span');
        if (label) { show(pins.indexOf(label.parentNode)); return; }
        var best = -1, reach = 40 * 40;
        pins.forEach(function (pin, i) {
            var r = pin.getBoundingClientRect();
            var dx = r.left + r.width / 2 - e.clientX;
            var dy = r.top + r.height / 2 - e.clientY;
            var d = dx * dx + dy * dy;
            if (d < reach) { reach = d; best = i; }
        });
        if (best > -1) show(best);
    });

    var key = make('div', 'places-key');
    key.appendChild(make('span', 'base', 'Studied or worked'));
    key.appendChild(make('span', '', 'Presented'));

    var side = make('div', 'places-side');
    var step = make('div', 'places-step');
    var count = make('span');
    step.appendChild(arrow('←', 'Previous place', -1));
    step.appendChild(count);
    step.appendChild(arrow('→', 'Next place', 1));

    function arrow(sign, label, by) {
        var b = make('button', '', sign);
        b.type = 'button';
        b.setAttribute('aria-label', label);
        b.addEventListener('click', function () {
            show((current + by + places.length) % places.length);
        });
        return b;
    }

    var current = 0;
    function show(i) {
        current = i;
        places.forEach(function (place, j) {
            place.classList.toggle('current', j === i);
            pins[j].setAttribute('aria-pressed', String(j === i));
        });
        count.textContent = (i + 1) + ' / ' + places.length;
    }

    // open on L'Aquila, the current base
    var home = places.indexOf(document.getElementById('place-laquila'));
    show(home > -1 ? home : 0);

    wrap.appendChild(map);
    wrap.appendChild(key);
    side.appendChild(list);
    side.appendChild(step);
    list.setAttribute('aria-live', 'polite');
    root.appendChild(wrap);
    root.appendChild(side);
    root.classList.add('on');
})();
