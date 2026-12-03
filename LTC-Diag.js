(function () {
    'use strict';

    var VERSION = '1.3';
    var FLAG = '__LTC_DIAG_13__';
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

        var heading = document.createElement('div');
        heading.textContent = 'LTC-Diag ' + VERSION;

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

            try {
                if (document.execCommand('copy')) {
                    copy.textContent = 'Скопировано!';
                } else {
                    copy.textContent = 'Скопируйте выделенный текст';
                }
            } catch (error) {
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

        panel.appendChild(heading);
        panel.appendChild(area);
        panel.appendChild(copy);
        panel.appendChild(close);

        document.body.appendChild(panel);
    }

    function inspect(channel, event) {
        if (!event) return;

        console.log(
            'LTC_DIAG_EVENT_TYPE: ' +
            channel + ' / ' + event.type
        );

        if (event.type !== 'onlong') return;

        report = {
            version: VERSION,
            channel: channel,
            eventType: event.type,
            eventKeys: Object.keys(event),
            element: event.element,
            movie: event.movie,
            event: event,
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

        try {
            var text = serialize(report);

            for (var k = 0; k < text.length; k += 1800) {
                console.log(
                    'LTC_DIAG_REPORT: ' +
                    text.substring(k, k + 1800)
                );
            }
        } catch (error) {}

        setTimeout(showReport, 500);
    }

    var timer = setInterval(function () {
        if (window[FLAG]) {
            clearInterval(timer);
            return;
        }

        if (!window.Lampa ||
            !Lampa.Listener ||
            !Lampa.Noty) return;

        clearInterval(timer);

        Lampa.Listener.follow('torrent', function (event) {
            inspect('torrent', event);
        });

        Lampa.Listener.follow('torrent_file', function (event) {
            inspect('torrent_file', event);
        });

        window[FLAG] = true;

        Lampa.Noty.show('LTC-Diag ' + VERSION + ' активирован!');

        console.log('LTC_DIAG_READY_' + VERSION);
    }, 500);
})();
