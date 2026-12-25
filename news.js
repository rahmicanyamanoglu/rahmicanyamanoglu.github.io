/* News. news.html holds every post as plain HTML and is the only source.
   There, this adds a tag filter built from the tags the posts carry. On
   the homepage it reads the same file and lists the three latest posts.
   Without JavaScript the posts and the link to them are still there. */
(function () {
    'use strict';

    var each = Function.prototype.call.bind(Array.prototype.forEach);

    /* ------------------------------------------------ the News page */
    var posts = document.querySelectorAll('.post');
    if (posts.length) {
        var count = {};
        each(document.querySelectorAll('.post .tag'), function (el) {
            var name = el.textContent;
            count[name] = (count[name] || 0) + 1;
            el.parentNode.replaceChild(button(name), el);
        });

        var bar = document.createElement('div');
        bar.className = 'news-filter';
        bar.setAttribute('role', 'group');
        bar.setAttribute('aria-label', 'Filter posts by tag');
        bar.appendChild(button('All', ''));
        Object.keys(count).sort(function (a, b) {
            return count[b] - count[a] || a.localeCompare(b);
        }).forEach(function (name) { bar.appendChild(button(name)); });
        posts[0].parentNode.insertBefore(bar, posts[0]);
        filter('');
        return;
    }

    function button(name, value) {
        var b = document.createElement('button');
        b.type = 'button';
        b.className = 'tag';
        b.textContent = name;
        b.dataset.tag = value === undefined ? name : value;
        b.addEventListener('click', function () {
            // a second press on the active tag lets go of it
            var on = b.getAttribute('aria-pressed') === 'true';
            filter(on ? '' : b.dataset.tag);
        });
        return b;
    }

    function filter(tag) {
        each(posts, function (post) {
            post.hidden = tag !== '' && !Array.prototype.some.call(
                post.querySelectorAll('.tag'),
                function (b) { return b.dataset.tag === tag; });
        });
        each(document.querySelectorAll('button.tag'), function (b) {
            b.setAttribute('aria-pressed', String(b.dataset.tag === tag));
        });
    }

    /* ------------------------------------------------- the homepage */
    var all = document.querySelector('.news-all');
    if (!all || !window.fetch) return;

    fetch('news.html').then(function (r) {
        if (!r.ok) throw new Error(r.status);
        return r.text();
    }).then(function (html) {
        var doc = new DOMParser().parseFromString(html, 'text/html');
        var list = document.createElement('ul');
        list.className = 'news-latest';
        each(Array.prototype.slice.call(doc.querySelectorAll('.post'), 0, 3), function (post) {
            var li = document.createElement('li');
            var a = document.createElement('a');
            var text = document.createElement('span');
            a.href = 'news.html#' + post.id;
            a.innerHTML = post.querySelector('.post-title').innerHTML;
            text.appendChild(a);
            li.appendChild(document.importNode(post.querySelector('.post-date'), true));
            li.appendChild(text);
            list.appendChild(li);
        });
        all.parentNode.insertBefore(list, all);
    }).catch(function () { /* the link alone will do */ });
})();
