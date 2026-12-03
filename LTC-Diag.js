(function () {
    'use strict';

    var VERSION = '1.2';
    var FLAG = '__LTC_DIAG_REGISTERED__';
    var report = {};

    function serialize(value) {
        var seen = [];

        try {
            return JSON.stringify(value, function (key, item) {
                if (typeof item === 'function') {
                    return '[Function]';
                }

                if (item && typeof item === 'object') {
                    if (item.nodeType) {
                        return item.outerHTML || '[DOM]';
                    }

                    if (seen.indexOf(item) !== -1) {
                        return '[Circular]';
                    }

                    seen.push(item);
                }

                return item;
            }, 2);
        } catch (error) {
            return String(error);
        }
    }

    function log(tag, value) {
        var text = serialize(value) || 'undefined';

        for (var i = 0; i < text.length; i += 1800) {
            console.log(
                'LTC_DIAG_' + tag + ' ' +
                text.substring(i, i + 1800)
            );
        }
    }

    function showReport() {
        var old = document.getElementById('ltc-diag-panel');

        if (old) old.remove();

        var panel = document.createElement('div');

        panel.id = 'ltc-diag-panel';

        panel.style.cssText =
            'position:fixed;inset:5%;z-index:2147483647;' +
            'background:#202020;color:white;padding:15px;' +
            'border:2px solid #888;border-radius:12px;' +
            'display:flex;flex-direction:column;gap:12px;';

        var area = document.createElement('textarea');

        area.value = serialize(report);

        area.style.cssText =
            'flex:1;width:100%;background:#111;color:#fff;' +
            'font-size:14px;resize:none;';

        var copy = document.createElement('button');

        copy.textContent = 'Копировать отчёт';

        copy.style.cssText =
            'padding:15px;background:#2e7d32;color:white;' +
            'font-size:18px;border:0;border-radius:8px;';

        copy.onclick = function () {
            area.focus();
            area.select();
            area.setSelectionRange(0, area.value.length);

            if (document.execCommand('copy')) {
                copy.textContent = 'Скопировано!';
            } else {
                copy.textContent = 'Скопируйте выделенный текст';
            }
        };

        var close = document.createElement('button');

        close.textContent = 'Закрыть';

        close.style.cssText =
            'padding:15px;background:#555;color:white;' +
            'font-size:18px;border:0;border-radius:8px;';

        close.onclick = function () {
            panel.remove();
        };

        panel.appendChild(area);
        panel.appendChild(copy);
        panel.appendChild(close);

        document.body.appendChild(panel);
    }

    function inspect(event) {
        if (!event || event.type !== 'onlong') return;
        if (!event.element || !event.menu) return;

        report = {
            version: VERSION,
            element: event.element,
            eventMovie: event.movie,
            eventKeys: Object.keys(event),
            activity: {},
            html: []
        };

        try {
            var activity = Lampa.Activity.active();

            if (activity) {
                report.activity = {
                    keys: Object.keys(activity),
                    movie: activity.movie,
                    card: activity.card,
                    params: activity.params
                };
            }
        } catch (error) {
            report.activityError = String(error);
        }

        try {
            var nodes = document.querySelectorAll(
                '.torrent-item.focus,' +
                '.torrent-item.hover,' +
                '.selector.focus,' +
                '.selector.hover'
            );

            for (var i = 0; i < nodes.length; i++) {
                report.html.push({
                    text: nodes[i].innerText,
                    html: nodes[i].outerHTML
                });
            }

            var cards = document.querySelectorAll('.torrent-item');

            report.torrentCards = [];

            for (var j = 0; j < Math.min(cards.length, 5); j++) {
                report.torrentCards.push({
                    text: cards[j].innerText,
                    html: cards[j].outerHTML
                });
            }
        } catch (error) {
            report.htmlError = String(error);
        }

        log('REPORT', report);

        if (!event.__ltcDiagAdded) {
            event.__ltcDiagAdded = true;

            event.menu.push({
                title: 'LTC: Диагностика раздачи',
                onSelect: function () {
                    setTimeout(showReport, 300);
                }
            });
        }
    }

    var timer = setInterval(function () {
        if (window[FLAG]) {
            clearInterval(timer);
            return;
        }

        if (!window.Lampa ||
            !Lampa.Listener ||
            !Lampa.Noty ||
            !window.appready) return;

        clearInterval(timer);

        Lampa.Listener.follow('torrent', inspect);
        Lampa.Listener.follow('torrent_file', inspect);

        window[FLAG] = true;

        Lampa.Noty.show('LTC-Diag ' + VERSION + ' активирован!');

        console.log('LTC_DIAG_READY_' + VERSION);
    }, 500);
})();
