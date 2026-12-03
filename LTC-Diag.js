(function () {
    'use strict';

    var FLAG = '__LTC_DIAG_REGISTERED__';

    if (window[FLAG]) return;

    function dump(tag, value) {
        try {
            var seen = [];

            var text = JSON.stringify(value, function (key, item) {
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
            });

            text = text || 'undefined';

            var chunkSize = 2000;
            var count = Math.ceil(text.length / chunkSize);

            for (var i = 0; i < count; i++) {
                console.log(
                    tag + ' [' + (i + 1) + '/' + count + '] ' +
                    text.substring(
                        i * chunkSize,
                        (i + 1) * chunkSize
                    )
                );
            }
        } catch (error) {
            console.log(tag + ' ERROR: ' + error.message);
        }
    }

    function inspect(event) {
        if (!event || event.type !== 'onlong') return;

        console.log('LTC_DIAG_BEGIN');

        dump('LTC_DIAG_ELEMENT', event.element);
        dump('LTC_DIAG_EVENT', event);
        dump('LTC_DIAG_MOVIE', event.movie);

        try {
            if (Lampa.Activity && Lampa.Activity.active) {
                var activity = Lampa.Activity.active();

                if (activity) {
                    dump('LTC_DIAG_ACTIVITY_KEYS', Object.keys(activity));
                    dump('LTC_DIAG_ACTIVITY_MOVIE', activity.movie);
                    dump('LTC_DIAG_ACTIVITY_CARD', activity.card);
                    dump('LTC_DIAG_ACTIVITY_PARAMS', activity.params);
                }
            }
        } catch (error) {
            console.log('LTC_DIAG_ACTIVITY_ERROR ' + error.message);
        }

        try {
            var nodes = document.querySelectorAll(
                '.torrent-item.focus, ' +
                '.torrent-item.hover, ' +
                '.torrent-item.selector.focus, ' +
                '.selector.focus, ' +
                '.selector.hover'
            );

            for (var i = 0; i < nodes.length; i++) {
                dump(
                    'LTC_DIAG_HTML',
                    nodes[i].outerHTML
                );
            }

            var active = document.activeElement;

            if (active) {
                dump(
                    'LTC_DIAG_ACTIVE_HTML',
                    active.outerHTML
                );
            }

            var cards = document.querySelectorAll('.torrent-item');

            for (var j = 0; j < Math.min(cards.length, 3); j++) {
                dump(
                    'LTC_DIAG_TORRENT_CARD_' + j,
                    cards[j].outerHTML
                );
            }
        } catch (error) {
            console.log('LTC_DIAG_HTML_ERROR ' + error.message);
        }

        console.log('LTC_DIAG_END');
    }

    function inspectResponse() {
        if (!window.fetch) return;

        var originalFetch = window.fetch;

        window.fetch = function () {
            var args = arguments;
            var url = String(args[0] || '');

            var result = originalFetch.apply(this, args);

            if (
                url.indexOf('127.0.0.1:17865/events') !== -1
            ) {
                result.then(function (response) {
                    return response.clone().json();
                }).then(function (data) {
                    if (
                        data &&
                        data.events &&
                        data.events.length
                    ) {
                        dump('LTC_DIAG_RESPONSE', data);
                    }
                }).catch(function () {});
            }

            return result;
        };
    }

    function start() {
        if (window[FLAG]) return;
        if (!window.Lampa || !Lampa.Listener) return;

        Lampa.Listener.follow('torrent', inspect);
        Lampa.Listener.follow('torrent_file', inspect);

        inspectResponse();

        window[FLAG] = true;

        console.log('LTC_DIAG_READY 1.0');

        if (Lampa.Noty) {
            Lampa.Noty.show('LTC-Diag 1.0 активирован');
        }
    }

    if (window.appready) {
        start();
    } else if (window.Lampa && Lampa.Listener) {
        Lampa.Listener.follow('app', function (event) {
            if (event && event.type === 'ready') {
                start();
            }
        });
    }
})();
