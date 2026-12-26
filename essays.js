/* Essays: puts the cards on a shelf as booklets that open in 3D.

   The cards in essays.html are the only source. Each gives its booklet a
   cover (data-cover, the svg, the two colours), an imprint (publication and
   year) and the photograph for the page inside. Opening a booklet shows its
   card below the shelf as text. The movement is all CSS; this only builds
   the parts and keeps track of which booklet is open. */
(function () {
    'use strict';

    var grid = document.querySelector('.essay-grid');
    if (!grid) return;
    var cards = Array.prototype.slice.call(grid.querySelectorAll('.essay-card[data-cover]'));
    if (!cards.length) return;

    function part(cls, child) {
        var el = document.createElement('span');
        el.className = cls;
        if (child) el.appendChild(child);
        return el;
    }

    function text(tag, value) {
        var el = document.createElement(tag);
        el.textContent = value;
        return el;
    }

    var shelf = document.createElement('div');
    shelf.className = 'shelf';
    shelf.setAttribute('role', 'group');
    shelf.setAttribute('aria-label', 'Essays');

    var booklets = cards.map(function (card, i) {
        var b = document.createElement('button');
        b.type = 'button';
        b.className = 'booklet';
        b.style.cssText = card.style.cssText;
        b.setAttribute('aria-label', card.querySelector('.essay-title').textContent.trim());

        var picture = card.querySelector('picture').cloneNode(true);
        var img = picture.querySelector('img');
        img.alt = '';
        img.removeAttribute('width');
        img.removeAttribute('height');

        var cover = part('cover');
        var title = text('b', card.dataset.cover);
        title.lang = 'tr';
        cover.appendChild(part('lining'));
        cover.appendChild(card.querySelector('.essay-cover').cloneNode(true));
        cover.appendChild(title);
        cover.appendChild(text('i', card.querySelector('.pub-tag').textContent + ' · ' +
            card.querySelector('.pub-date').textContent.trim().slice(-4)));

        [part('back'), part('spine'), part('pages'), part('page', picture), cover]
            .forEach(function (el) { b.appendChild(el); });
        b.addEventListener('click', function () { open(i, true); });
        shelf.appendChild(b);
        return b;
    });

    function open(i, slide) {
        booklets.forEach(function (b, j) {
            b.setAttribute('aria-pressed', String(j === i));
            cards[j].classList.toggle('current', j === i);
        });
        // on a phone, bring the open booklet and its cover into view
        if (slide && shelf.scrollWidth > shelf.clientWidth && shelf.scrollTo) {
            var b = booklets[i];
            shelf.scrollTo({ left: b.offsetLeft - (shelf.clientWidth - b.offsetWidth) / 2 - 30,
                             behavior: 'smooth' });
        }
    }

    grid.insertBefore(shelf, grid.firstChild);
    grid.classList.add('shelved');
    open(0, false);
})();
